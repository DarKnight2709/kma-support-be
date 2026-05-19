import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { StandardEntity } from 'src/database/entities/standard.entity';
import { TeachingAssignmentsEntity } from 'src/database/entities/teaching-assignments.entity';
import { EntityStatus } from 'src/shared/enums/entity-status';
import { StandardType } from 'src/shared/enums/standard-type';
import { TeachingAssignmentType, TeachingRole } from 'src/shared/enums/teaching-assignment.enum';
import { AssignLecturerService } from 'src/shared/services/assign-lecturer.service';
import { DataSource, In, Repository } from 'typeorm';
import { BatchUpdateOfficialStandardsDto, PublishOfficialStandardsDto } from '../standard.dto';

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

  async batchUpdateOfficialStandards(dto: BatchUpdateOfficialStandardsDto, type: StandardType) {
    const ids = dto.data.map((item) => item.id);
    const educationalSystemIds = [...new Set(dto.data.map((item) => item.educationalSystemId))];

    const [standards, educationalSystems] = await Promise.all([
      this.standardRepository.find({
        where: { id: In(ids), type, isOfficial: true },
        relations: { approvalWorkflowInstance: true, teachingAssignments: true },
      }),
      this.educationalSystemRepository.findBy({ id: In(educationalSystemIds) }),
    ]);

    const standardMap = new Map(standards.map((s) => [s.id, s]));
    const educationalSystemMap = new Map(educationalSystems.map((es) => [es.id, es]));

    const accepted: StandardEntity[] = [];
    const rejected: { id: string; reason: string }[] = [];

    for (const { id, ...updateDto } of dto.data) {
      const standard = standardMap.get(id);
      if (!standard) {
        rejected.push({ id, reason: 'Không tìm thấy quy chuẩn' });
        continue;
      }

      if ((standard.approvalWorkflowInstance?.currentLevel ?? 0) >= 3) {
        rejected.push({ id, reason: 'Quy chuẩn đã ở trạng thái không thể chỉnh sửa' });
        continue;
      }

      const educationalSystem = educationalSystemMap.get(updateDto.educationalSystemId);
      if (!educationalSystem) {
        rejected.push({ id, reason: 'Hệ đào tạo không tồn tại' });
        continue;
      }

      const allowTwoLecturers = educationalSystem.countLecturer === 2;
      const oldTeachingAssignments = standard.teachingAssignments ?? [];
      const newTeachingAssignments: TeachingAssignmentsEntity[] = [];

      const mainDto = updateDto.teachingAssignments.find((a) => a.role === TeachingRole.MAIN);
      const assistantDto = updateDto.teachingAssignments.find((a) => a.role === TeachingRole.ASSISTANT);

      // --- Main lecturer (bắt buộc) ---
      if (!mainDto || (!mainDto.lecturerId && !mainDto.visitingLecturerId)) {
        rejected.push({ id, reason: 'Phải có giảng viên chính' });
        continue;
      }

      const mainTeachingAssignment = this.teachingAssignmentsRepository.merge(
        oldTeachingAssignments.find((ta) => ta.role === TeachingRole.MAIN) ??
          this.teachingAssignmentsRepository.create({
            type: TeachingAssignmentType.STANDARD,
            role: TeachingRole.MAIN,
          }),
        {
          type: TeachingAssignmentType.STANDARD,
          role: TeachingRole.MAIN,
          lecturerId: mainDto.visitingLecturerId ? null : (mainDto.lecturerId ?? null),
          visitingLecturerId: mainDto.visitingLecturerId ?? null,
        },
      );
      newTeachingAssignments.push(mainTeachingAssignment);

      // --- Assistant lecturer (tuỳ chọn, chỉ khi hệ cho phép 2 GV) ---
      if (allowTwoLecturers && assistantDto && (assistantDto.lecturerId || assistantDto.visitingLecturerId)) {
        const assistantTeachingAssignment = this.teachingAssignmentsRepository.merge(
          oldTeachingAssignments.find((ta) => ta.role === TeachingRole.ASSISTANT) ??
            this.teachingAssignmentsRepository.create({
              type: TeachingAssignmentType.STANDARD,
              role: TeachingRole.ASSISTANT,
            }),
          {
            type: TeachingAssignmentType.STANDARD,
            role: TeachingRole.ASSISTANT,
            lecturerId: assistantDto.visitingLecturerId ? null : (assistantDto.lecturerId ?? null),
            visitingLecturerId: assistantDto.visitingLecturerId ?? null,
          },
        );
        newTeachingAssignments.push(assistantTeachingAssignment);
      }

      // standard.teachingAssignments = newTeachingAssignments;
      standard.facultyDepartmentId = updateDto.facultyDepartmentId;
      standard.educationalSystemId = updateDto.educationalSystemId;
      standard.startDate = new Date(updateDto.startDate);
      standard.endDate = new Date(updateDto.endDate);
      if (updateDto.notes !== undefined) standard.notes = updateDto.notes;

      accepted.push(standard);
    }
    await this.standardRepository.save(accepted);

    return {
      accepted: accepted.map((s) => ({ id: s.id, className: s.className })),
      rejected,
    };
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
        relations: { semester: { academicYear: true }, educationalSystem: true, teachingAssignments: true },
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
