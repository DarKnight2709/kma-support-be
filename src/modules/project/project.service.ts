import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AcademicYearEntity } from 'src/database/entities/academic-years.entity';
import { FacultyDepartmentEntity } from 'src/database/entities/faculty-department.entity';
import { ProjectEntity } from 'src/database/entities/project.entity';
import { TeachingAssignmentsEntity } from 'src/database/entities/teaching-assignments.entity';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { BatchApprovalTransitionDto } from 'src/shared/dto/approval-workflow-transition.dto';
import { TeachingAssignmentType, TeachingRole } from 'src/shared/enums/teaching-assignment.enum';
import { VisitingLecturerQueryService } from 'src/shared/queries/visiting-lecturer-query';
import { DataSource, FindOptionsWhere, ILike, In, Repository } from 'typeorm';
import {
  BatchUpdateProjectNotesDto,
  ProjectInfoLecturersQueryDto,
  ProjectQueryDto,
  ProjectUploadDto,
  PublishProjectsDto,
  QueryProjectStatsWithPaginationDto,
  UpdateProjectsDto,
} from './project.dto';
import { paginate } from 'src/shared/utils/paginate';
import { buildSearchWhere } from 'src/shared/utils/build-search-where';
import { AssignLecturerService } from 'src/shared/services/assign-lecturer.service';
import { ApprovalWorkflowService } from 'src/shared/services/approval-workflow.service';
import { ApprovalResourceType, ApprovalStepCode } from 'src/shared/approval/approval-workflow.types';
import { EntityStatus } from 'src/shared/enums/entity-status';

@Injectable()
export class ProjectService {
  private readonly logger = new Logger(ProjectService.name);
  private VALIDATION_RULES: Array<{
    check: (s: ProjectEntity) => boolean;
    reason: string;
  }> = [
    {
      check: (s) => !s.projectBatch || !s.projectBatch.academicYear,
      reason: 'Đồ án thiếu thông tin kì học hoặc năm học',
    },
    {
      check: (s) =>
        s.projectBatch.status === EntityStatus.LOCKED || s.projectBatch.academicYear.status === EntityStatus.LOCKED,
      reason: 'Đồ án thuộc kì học hoặc năm học đã bị khóa',
    },
    { check: (s) => !s.facultyDepartmentId, reason: 'Đồ án thiếu thông tin khoa/phòng ban' },
    { check: (s) => !s.educationalSystemId, reason: 'Đồ án thiếu thông tin hệ đào tạo' },
    { check: (s) => !s.startDate || !s.endDate, reason: 'Đồ án thiếu thông tin ngày bắt đầu hoặc ngày kết thúc' },
  ];

  constructor(
    @InjectRepository(ProjectEntity)
    private readonly projectRepository: Repository<ProjectEntity>,
    @InjectRepository(TeachingAssignmentsEntity)
    private readonly teachingAssignmentsRepository: Repository<TeachingAssignmentsEntity>,
    private readonly dataSource: DataSource,
    private readonly assignLecturerService: AssignLecturerService,
    private readonly approvalWorkflowService: ApprovalWorkflowService,
  ) {}

  async findAll(query: ProjectQueryDto, whereConditionsProps?: FindOptionsWhere<ProjectEntity>) {
    const { page, limit, search, ...filters } = query;

    const whereConditions: FindOptionsWhere<ProjectEntity> = whereConditionsProps
      ? whereConditionsProps
      : {
          educationalSystemId: filters.educationalSystemId || undefined,
          projectBatchId: filters.projectBatchId || undefined,
          facultyDepartmentId: filters.facultyDepartmentId || undefined,
          isPublished: filters.isPublished !== undefined ? filters.isPublished : false,
        };

    return paginate(this.projectRepository, query, {
      where: buildSearchWhere(
        whereConditions,
        search
          ? [
              { field: 'studentName', condition: ILike(`%${search}%`) },
              { field: 'studentCode', condition: ILike(`%${search}%`) },
              { field: 'topicName', condition: ILike(`%${search}%`) },
              { field: 'lecturerName', condition: ILike(`%${search}%`) },
            ]
          : [],
      ),
      relations: {
        projectBatch: {
          academicYear: true,
        },
        facultyDepartment: true,
        educationalSystem: true,
        ...(filters.isPublished
          ? {
              teachingAssignments: {
                lecturer: true,
                visitingLecturer: true,
              },
            }
          : {}),
      },
      select: {
        id: true,
        studentName: true,
        studentCode: true,
        educationalSystemId: true,
        educationalSystem: {
          id: true,
          educationLevels: true,
          tuitions: true,
          countLecturer: true,
        },
        topicName: true,
        lecturerName: true,
        workUnit: true,
        projectBatchId: true,
        projectBatch: {
          id: true,
          name: true,
          status: true,
          academicYear: {
            id: true,
            yearCode: true,
            status: true,
          },
        },
        decisionNumber: true,
        startDate: true,
        endDate: true,
        notes: true,
        isPublished: true,
        facultyDepartmentId: true,
        facultyDepartment: {
          id: true,
          name: true,
          code: true,
        },
        ...(filters.isPublished
          ? {
              teachingAssignments: {
                id: true,
                role: true,
                lecturerId: true,
                visitingLecturerId: true,
                lecturer: {
                  id: true,
                  fullName: true,
                  code: true,
                },
                visitingLecturer: {
                  id: true,
                  fullName: true,
                  code: true,
                },
              },
            }
          : {}),
      },
      order: {
        lecturerName: 'ASC',
        studentCode: 'ASC',
      },
    });
  }

  async findAllWithPermission(
    query: ProjectInfoLecturersQueryDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ) {
    if (query.facultyDepartmentId && !isAdmin && !permission.scope.includes(query.facultyDepartmentId)) {
      throw new ForbiddenException('Bạn không có quyền thực hiện hành động này');
    }

    const whereConditions: FindOptionsWhere<ProjectEntity> = {
      educationalSystemId: query.educationalSystemId || undefined,
      projectBatchId: query.projectBatchId || undefined,
      facultyDepartmentId: !isAdmin ? In(permission.scope) : undefined,
      isPublished: true,
    };

    if (query.facultyDepartmentId) {
      whereConditions.facultyDepartmentId = query.facultyDepartmentId;
    }

    return await this.findAll({ ...query, isPublished: true }, whereConditions);
  }

  // Khoa chỉ có thể duyệt khi đồ án chưa được duyệt
  async batchFacultyApprove(dto: BatchApprovalTransitionDto, permission: CurrentPermissionType, isAdmin: boolean) {
    return await this.dataSource.transaction(async (manager) => {
      await this.approvalWorkflowService.batchTransition(manager, {
        resourceType: ApprovalResourceType.Project,
        stepCode: ApprovalStepCode.Faculty,
        items: dto.items,
        entityTarget: ProjectEntity,
        where: {
          isPublished: true,
          ...(isAdmin ? {} : { facultyDepartmentId: In(permission.scope) }),
        },
        select: {
          id: true,
          isPublished: true,
          facultyDepartmentId: true,
          studentName: true,
          notes: true,
          teachingAssignments: {
            id: true,
            lecturerId: true,
            visitingLecturerId: true,
          },
        },
        relations: { teachingAssignments: true },
        emptyMessage: 'Không tìm thấy đồ án nào hợp lệ',
        invalidMessage: 'Các đồ án không tồn tại, không hợp lệ hoặc không có quyền duyệt.',
        validateEntities: (projects) => {
          const incompleteProjects = projects.filter(
            (p) => !p.teachingAssignments?.some((assignment) => assignment.lecturerId || assignment.visitingLecturerId),
          );

          if (incompleteProjects.length > 0) {
            throw new BadRequestException(
              'Các đồ án chưa có đầy đủ thông tin của giảng viên giảng dạy. Vui lòng kiểm tra lại danh sách đồ án',
            );
          }
        },
      });
    });
  }

  // Đào tạo có thể duyệt đồ án khi khoa đã duyệt trước đó, và có thể bỏ duyệt của khoa
  async batchTrainingApprove(
    dto: BatchApprovalTransitionDto,
    query: ProjectInfoLecturersQueryDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ) {
    return await this.dataSource.transaction(async (manager) => {
      await this.approvalWorkflowService.batchTransition(manager, {
        resourceType: ApprovalResourceType.Project,
        stepCode: ApprovalStepCode.Training,
        items: dto.items,
        entityTarget: ProjectEntity,
        where: {
          isPublished: true,
          projectBatchId: query.projectBatchId,
          ...(isAdmin ? {} : { facultyDepartmentId: In(permission.scope) }),
        },
        select: {
          id: true,
          isPublished: true,
          facultyDepartmentId: true,
          studentName: true,
          notes: true,
          projectBatchId: true,
        },
        emptyMessage: 'Không tìm thấy đồ án nào hợp lệ hoặc khoa chưa duyệt trước đó',
        invalidMessage: 'Các đồ án không tồn tại, chưa được khoa duyệt hoặc không có quyền thao tác',
      });
    });
  }

  async batchUpdateNotes(dto: BatchUpdateProjectNotesDto): Promise<ProjectEntity[]> {
    const ids = dto.data.map((item) => item.id);
    const projects = await this.projectRepository.find({
      where: { id: In(ids) },
      select: {
        id: true,
        notes: true,
      },
    });

    if (projects.length !== ids.length) {
      throw new NotFoundException('Không tìm thấy một hoặc nhiều đồ án');
    }

    const notesById = new Map(dto.data.map((item) => [item.id, item.notes ?? '']));
    for (const project of projects) {
      project.notes = notesById.get(project.id) ?? '';
    }

    return await this.projectRepository.save(projects);
  }

  async uploadFromWord(uploadDto: ProjectUploadDto) {
    const inserted = 0;
    const updated = 0;

    await this.dataSource.transaction(async (manager) => {
      const academicYear = await manager.findOne(AcademicYearEntity, {
        where: { id: uploadDto.academicYearId },
      });
      if (!academicYear) {
        throw new NotFoundException('Năm học không tồn tại');
      }

      // Check facultyDepartmentId từ uploadDto một lần nếu có
      const facultyDepartment = await manager.findOne(FacultyDepartmentEntity, {
        where: { id: uploadDto.facultyDepartmentId },
      });
      if (!facultyDepartment) {
        throw new NotFoundException('Khoa/phòng ban không tồn tại');
      }

      const lecturerData = await this.assignLecturerService.assign(
        uploadDto.data.map((item) => ({ lecturerName: item.instructorName, allowTwoLecturersOverride: true })),
      );

      const projectsToUpsert: ProjectEntity[] = [];

      for (const item of uploadDto.data) {
        const instructorInfo = lecturerData.get(item.instructorName)!;

        projectsToUpsert.push(
          manager.create(ProjectEntity, {
            studentName: item.studentName,
            studentCode: item.studentCode,
            educationalSystemId: uploadDto.educationalSystemId,
            topicName: item.topicName,
            instructorName: item.instructorName,
            workUnit: item.workUnit,
            projectBatchId: uploadDto.projectBatchId,
            academicYearId: uploadDto.academicYearId,
            decisionNumber: uploadDto.decisionNumber,
            startDate: uploadDto.startDate,
            endDate: uploadDto.endDate,
            notes: uploadDto.notes,
            teachingAssignments: [
              instructorInfo.firstLecturer || instructorInfo.firstVisitingLecturer
                ? manager.create(TeachingAssignmentsEntity, {
                    type: TeachingAssignmentType.PROJECT,
                    role: TeachingRole.MAIN,
                    lecturerId: instructorInfo.isFirstVisitingLecturer
                      ? null
                      : (instructorInfo.firstLecturer?.id ?? null),
                    visitingLecturerId: instructorInfo.isFirstVisitingLecturer
                      ? (instructorInfo.firstVisitingLecturer?.id ?? null)
                      : null,
                  })
                : null,
              instructorInfo.secondLecturer || instructorInfo.secondVisitingLecturer
                ? manager.create(TeachingAssignmentsEntity, {
                    type: TeachingAssignmentType.PROJECT,
                    role: TeachingRole.ASSISTANT,
                    lecturerId: instructorInfo.isSecondVisitingLecturer
                      ? null
                      : (instructorInfo.secondLecturer?.id ?? null),
                    visitingLecturerId: instructorInfo.isSecondVisitingLecturer
                      ? (instructorInfo.secondVisitingLecturer?.id ?? null)
                      : null,
                  })
                : null,
            ].filter((assignment): assignment is TeachingAssignmentsEntity => !!assignment),
            facultyDepartmentId: uploadDto.facultyDepartmentId,
            isPublished: false,
          }),
        );
      }

      await manager.delete(ProjectEntity, {
        studentCode: In(uploadDto.data.map((item) => item.studentCode)),
        academicYearId: uploadDto.academicYearId,
        projectBatchId: uploadDto.projectBatchId,
        isPublished: false,
      });
      await manager.save(ProjectEntity, projectsToUpsert);
    });

    return { inserted, updated };
  }

  /**
   * Ban hành đồ án dự kiến thành chính thức
   * Tự động map giảng viên từ instructorName cho những đồ án chưa có giảng viên
   */
  async publishProjects({ ids }: PublishProjectsDto) {
    return this.dataSource.transaction(async (manager) => {
      const acceptedProjects: ProjectEntity[] = [];
      const rejectedProjects: Array<{ id: string; reason: string }> = [];

      const idSet = new Set(ids);

      const projects = await manager.find(ProjectEntity, {
        where: { id: In(Array.from(idSet)), isPublished: false },
        relations: { projectBatch: { academicYear: true }, educationalSystem: true, teachingAssignments: true },
      });

      const projectsMap = new Map(projects.map((p) => [p.id, p]));

      const lecturerData = await this.assignLecturerService.assign(
        projects.map((p) => ({
          lecturerName: p.lecturerName,
          educationalSystem: p.educationalSystem || undefined,
        })),
      );

      for (const id of idSet) {
        const project = projectsMap.get(id);

        if (!project) {
          rejectedProjects.push({ id, reason: 'Không tìm thấy đồ án' });
          continue;
        }

        const failedRule = this.VALIDATION_RULES.find(({ check }) => check(project));
        if (failedRule) {
          rejectedProjects.push({ id, reason: failedRule.reason });
          continue;
        }

        const lecturerInfo = lecturerData.get(project.lecturerName || '')!;

        if (lecturerInfo.firstLecturer || lecturerInfo.firstVisitingLecturer) {
          const mainTeachingAssignment = manager.merge(
            TeachingAssignmentsEntity,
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
          project.teachingAssignments = [mainTeachingAssignment];
        }

        if (lecturerInfo.secondLecturer || lecturerInfo.secondVisitingLecturer) {
          const assistantTeachingAssignment = manager.merge(
            TeachingAssignmentsEntity,
            manager.create(TeachingAssignmentsEntity, {
              type: TeachingAssignmentType.STANDARD,
              role: TeachingRole.ASSISTANT,
            }),
            {
              lecturerId: lecturerInfo.isSecondVisitingLecturer ? null : (lecturerInfo.secondLecturer?.id ?? null),
              visitingLecturerId: lecturerInfo.isSecondVisitingLecturer
                ? (lecturerInfo.secondVisitingLecturer?.id ?? null)
                : null,
            },
          );
          project.teachingAssignments.push(assistantTeachingAssignment);
        }
        project.isPublished = true;
        acceptedProjects.push(project);
      }

      await manager.save(ProjectEntity, acceptedProjects);

      return {
        accepted: acceptedProjects.map((p) => ({ id: p.id, topicName: p.topicName })),
        rejected: rejectedProjects,
      };
    });
  }

  /**
   * Cập nhật hàng loạt đồ án theo filter
   */
  async update(dto: UpdateProjectsDto): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const whereConditions: FindOptionsWhere<ProjectEntity> = {
        isPublished: false,
        ...(dto.academicYearId && { academicYearId: dto.academicYearId }),
        ...(dto.projectBatchId && { projectBatchId: dto.projectBatchId }),
        ...(dto.facultyDepartmentId && { facultyDepartmentId: dto.facultyDepartmentId }),
        ...(dto.educationalSystemId && { educationalSystemId: dto.educationalSystemId }),
      };

      const updateData: Partial<ProjectEntity> = {};
      const { startDate, endDate, notes, decisionNumber } = dto.updateData;

      if (startDate !== undefined) updateData.startDate = startDate;
      if (endDate !== undefined) updateData.endDate = endDate;
      if (notes !== undefined) updateData.notes = notes;
      if (decisionNumber !== undefined) updateData.decisionNumber = decisionNumber;

      if (Object.keys(updateData).length === 0) return;

      await manager.update(ProjectEntity, whereConditions, updateData);
    });
  }

  /**
   * Thống kê đồ án theo giảng viên mời (có phân trang)
   * CHỈ thống kê giảng viên mời
   */
  async getProjectStatsByInstructor(queryDto: QueryProjectStatsWithPaginationDto) {
    try {
      const { page, limit, search, ...filters } = queryDto;

      const service = new VisitingLecturerQueryService(this.dataSource);
      const { data: paginatedResults, total: totalLecturers } = await service.queryWithProjects(
        {
          ...filters,
          visitingLecturerId: filters.instructorId,
          isProjectPublished: true,
        },
        {
          includeDetail: true,
          includeTotalHoursInYear: true,
        },
      );

      return {
        data: paginatedResults,
        meta: {
          total: totalLecturers,
          page,
          limit,
          totalPages: 1,
        },
      };
    } catch (error) {
      this.logger.error('Lỗi khi lấy thống kê đồ án theo giảng viên', error);
      throw new BadRequestException('Lỗi không xác định khi lấy thống kê đồ án theo giảng viên');
    }
  }
}
