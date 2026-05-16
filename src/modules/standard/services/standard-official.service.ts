import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { StandardEntity } from 'src/database/entities/standard.entity';
import { TeachingAssignmentsEntity } from 'src/database/entities/teaching-assignments.entity';
import { EntityStatus } from 'src/shared/enums/entity-status';
import { StandardType } from 'src/shared/enums/standard-type';
import { TeachingAssignmentType, TeachingRole } from 'src/shared/enums/teaching-assignment.enum';
import { AssignLecturerService } from 'src/shared/services/assign-lecturer.service';
import { DataSource, In, Repository } from 'typeorm';
import { PublishOfficialStandardsDto, UpdateOfficialStandardDto } from '../standard.dto';

@Injectable()
export class StandardOfficialService {
  constructor(
    @InjectRepository(StandardEntity)
    private readonly standardRepository: Repository<StandardEntity>,
    @InjectRepository(EducationalSystemEntity)
    private readonly educationalSystemRepository: Repository<EducationalSystemEntity>,
    @InjectRepository(TeachingAssignmentsEntity)
    private readonly teachingAssignmentsRepository: Repository<TeachingAssignmentsEntity>,
    private readonly dataSource: DataSource,
    private readonly assignLecturerService: AssignLecturerService,
  ) {}

  async updateOfficialStandard(
    id: string,
    updateDto: UpdateOfficialStandardDto,
    type: StandardType,
  ): Promise<StandardEntity> {
    const standard = await this.standardRepository.findOne({
      where: { id, type, isOfficial: true },
      relations: {
        teachingAssignments: true,
      },
    });

    if (!standard) throw new NotFoundException('Không tìm thấy quy chuẩn');

    if ((standard.approvalWorkflowInstance?.currentLevel ?? 0) >= 3) {
      throw new BadRequestException('Không thể cập nhật quy chuẩn đã được duyệt');
    }

    // Resolve educationalSystem sau update để check allowTwoLecturers
    const educationalSystem = await this.educationalSystemRepository.findOne({
      where: { id: updateDto.educationalSystemId },
      select: { id: true, countLecturer: true },
    });

    if (!educationalSystem) {
      throw new BadRequestException('Hệ đào tạo không tồn tại');
    }

    const allowTwoLecturers = educationalSystem.countLecturer === 2;

    // Xử lý teaching assignments
    // Xử lý giảng viên chính
    const oldTeachingAssignments = standard.teachingAssignments ?? [];

    let mainTeachingAssignment = oldTeachingAssignments.find((ta) => ta.role === TeachingRole.MAIN);

    if (!mainTeachingAssignment) {
      mainTeachingAssignment = this.teachingAssignmentsRepository.create({
        type: TeachingAssignmentType.STANDARD,
        role: TeachingRole.MAIN,
      });
    }

    mainTeachingAssignment = this.teachingAssignmentsRepository.merge(mainTeachingAssignment, {
      lecturerId: updateDto.isFirstVisitingLecturer ? null : updateDto.firstLecturerId,
      visitingLecturerId: updateDto.isFirstVisitingLecturer ? updateDto.firstLecturerId : null,
    });

    standard.teachingAssignments = [mainTeachingAssignment];

    // Xử lý giảng viên phụ (nếu có và nếu hệ đào tạo cho phép)
    if (allowTwoLecturers && updateDto.secondLecturerId) {
      let assistantTeachingAssignment = oldTeachingAssignments.find((ta) => ta.role === TeachingRole.ASSISTANT);

      if (!assistantTeachingAssignment) {
        assistantTeachingAssignment = this.teachingAssignmentsRepository.create({
          type: TeachingAssignmentType.STANDARD,
          role: TeachingRole.ASSISTANT,
        });
      }

      assistantTeachingAssignment = this.teachingAssignmentsRepository.merge(assistantTeachingAssignment, {
        lecturerId: updateDto.isSecondVisitingLecturer ? null : updateDto.secondLecturerId,
        visitingLecturerId: updateDto.isSecondVisitingLecturer ? updateDto.secondLecturerId : null,
      });

      standard.teachingAssignments.push(assistantTeachingAssignment);
    }

    standard.facultyDepartmentId = updateDto.facultyDepartmentId;
    standard.educationalSystemId = updateDto.educationalSystemId;
    standard.startDate = new Date(updateDto.startDate);
    standard.endDate = new Date(updateDto.endDate);

    return this.standardRepository.save(standard);
  }

  private VALIDATION_RULES: Array<{
    check: (s: StandardEntity) => boolean;
    reason: string;
  }> = [
    {
      check: (s) => !s.semester || !s.semester.academicYear,
      reason: 'Quy chuẩn thiếu thông tin kì học hoặc năm học',
    },
    {
      check: (s) => s.semester.status === EntityStatus.LOCKED || s.semester.academicYear.status === EntityStatus.LOCKED,
      reason: 'Quy chuẩn thuộc kì học hoặc năm học đã bị khóa',
    },
    { check: (s) => !s.facultyDepartmentId, reason: 'Quy chuẩn thiếu thông tin khoa/phòng ban' },
    { check: (s) => !s.educationalSystemId, reason: 'Quy chuẩn thiếu thông tin hệ đào tạo' },
    { check: (s) => !s.courseId, reason: 'Quy chuẩn thiếu thông tin học phần' },
    { check: (s) => !s.startDate || !s.endDate, reason: 'Quy chuẩn thiếu thông tin ngày bắt đầu hoặc ngày kết thúc' },
    { check: (s) => !s.actualHours || s.actualHours <= 0, reason: 'Quy chuẩn có số tiết thực không hợp lệ' },
    { check: (s) => !s.studentCount || s.studentCount <= 0, reason: 'Quy chuẩn có số lượng sinh viên không hợp lệ' },
  ];

  async publishOfficialStandards({ ids }: PublishOfficialStandardsDto, type: StandardType) {
    return await this.dataSource.transaction(async (manager) => {
      const acceptedStandards: StandardEntity[] = [];
      const rejectedStandards: Array<{ id: string; reason: string }> = [];

      const standards = await manager.find(StandardEntity, {
        where: { id: In(ids), type, isOfficial: false },
        relations: { semester: { academicYear: true }, educationalSystem: true },
      });

      const standardMap = new Map(standards.map((s) => [s.id, s]));

      const lecturerData = await this.assignLecturerService.assign(
        standards.map((s) => ({
          lecturerName: s.lecturerName,
          educationalSystem: s.educationalSystem || undefined,
        })),
      );

      for (const id of new Set(ids)) {
        const standard = standardMap.get(id);

        if (!standard) {
          rejectedStandards.push({ id, reason: 'Không tìm thấy quy chuẩn' });
          continue;
        }

        const failedRule = this.VALIDATION_RULES.find(({ check }) => check(standard));
        if (failedRule) {
          rejectedStandards.push({ id, reason: failedRule.reason });
          continue;
        }

        const lecturerInfo = lecturerData.get(standard.lecturerName || '')!;
        const oldTeachingAssignments = standard.teachingAssignments ?? [];

        if (lecturerInfo.firstLecturer || lecturerInfo.firstVisitingLecturer) {
          const mainTeachingAssignment = manager.merge(
            TeachingAssignmentsEntity,
            oldTeachingAssignments.find((ta) => ta.role === TeachingRole.MAIN) ??
              manager.create(TeachingAssignmentsEntity, {
                type: TeachingAssignmentType.STANDARD,
                role: TeachingRole.MAIN,
              }),
            {
              lecturerId: lecturerInfo.isFirstVisitingLecturer ? null : (lecturerInfo.firstLecturer?.id ?? null),
              visitingLecturerId: lecturerInfo.isFirstVisitingLecturer
                ? (lecturerInfo.firstVisitingLecturer?.id ?? null)
                : null,
            },
          );
          standard.teachingAssignments = [mainTeachingAssignment];
        }

        if (lecturerInfo.secondLecturer || lecturerInfo.secondVisitingLecturer) {
          const assistantTeachingAssignment = manager.merge(
            TeachingAssignmentsEntity,
            oldTeachingAssignments.find((ta) => ta.role === TeachingRole.ASSISTANT) ??
              manager.create(TeachingAssignmentsEntity, {
                type: TeachingAssignmentType.STANDARD,
                role: TeachingRole.ASSISTANT,
              }),
            {
              type: TeachingAssignmentType.STANDARD,
              role: TeachingRole.ASSISTANT,
              lecturerId: lecturerInfo.isSecondVisitingLecturer ? null : (lecturerInfo.secondLecturer?.id ?? null),
              visitingLecturerId: lecturerInfo.isSecondVisitingLecturer
                ? (lecturerInfo.secondVisitingLecturer?.id ?? null)
                : null,
            },
          );
          standard.teachingAssignments.push(assistantTeachingAssignment);
        }
        standard.isOfficial = true;
        acceptedStandards.push(standard);
      }

      await manager.save(StandardEntity, acceptedStandards);

      return {
        accepted: acceptedStandards.map((s) => ({ id: s.id, className: s.className })),
        rejected: rejectedStandards,
      };
    });
  }
}
