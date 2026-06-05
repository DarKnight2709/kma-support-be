import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { FacultyDepartmentEntity } from 'src/database/entities/faculty-department.entity';
import { ProjectBatchEntity } from 'src/database/entities/project-batch.entity';
import { ProjectEntity } from 'src/database/entities/project.entity';
import { TeachingAssignmentsEntity } from 'src/database/entities/teaching-assignments.entity';
import { ApprovalResourceType, ApprovalStepCode } from 'src/shared/approval/approval-workflow.types';
import {
  approvalWorkflowInstanceSelection,
  educationalSystemSelection,
  facultyDepartmentSelection,
  projectBatchSelection,
  teachingAssignmentSelection,
} from 'src/shared/constants/relation-selection';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { BatchApprovalTransitionDto } from 'src/shared/dto/approval-workflow-transition.dto';
import { EntityStatus } from 'src/shared/enums/entity-status';
import { TeachingAssignmentType, TeachingRole } from 'src/shared/enums/teaching-assignment.enum';
import { VisitingLecturerQueryService } from 'src/shared/queries/visiting-lecturer-query';
import { ApprovalWorkflowService } from 'src/shared/services/approval-workflow.service';
import { AssignLecturerService } from 'src/shared/services/assign-lecturer.service';
import { buildSearchWhere } from 'src/shared/utils/build-search-where';
import { paginate } from 'src/shared/utils/paginate';
import { DataSource, FindOptionsWhere, ILike, In, Repository } from 'typeorm';
import {
  BatchUpdateProjectNotesDto,
  DeleteProjectsDto,
  ProjectInfoLecturersQueryDto,
  ProjectQueryDto,
  ProjectUploadDto,
  PublishProjectsDto,
  QueryProjectStatsWithPaginationDto,
  UpdateProjectsDto,
  UpdateProjectsInfoLecturersDto,
} from './project.dto';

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
        approvalWorkflowInstance: true,
        ...(filters.isPublished
          ? {
              teachingAssignments: {
                lecturer: true,
                visitingLecturer: {
                  approvalWorkflowInstance: true,
                },
              },
            }
          : {}),
      },
      select: {
        id: true,
        studentName: true,
        studentCode: true,
        topicName: true,
        lecturerName: true,
        workUnit: true,
        decisionNumber: true,
        startDate: true,
        endDate: true,
        notes: true,
        isPublished: true,
        educationalSystemId: true,
        approvalWorkflowInstance: approvalWorkflowInstanceSelection,
        educationalSystem: educationalSystemSelection,
        projectBatchId: true,
        projectBatch: projectBatchSelection,
        facultyDepartmentId: true,
        facultyDepartment: facultyDepartmentSelection,
        ...(filters.isPublished
          ? {
              teachingAssignments: teachingAssignmentSelection,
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
      whereConditions.facultyDepartmentId = query.facultyDepartmentId
        ? query.facultyDepartmentId
        : isAdmin
          ? undefined
          : In(permission.scope);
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
            lecturerName: item.instructorName,
            workUnit: item.workUnit,
            projectBatchId: uploadDto.projectBatchId,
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
   * Cập nhật hàng loạt đồ án
   */
  async update(dto: UpdateProjectsDto) {
    return await this.dataSource.transaction(async (manager) => {
      const accepted: ProjectEntity[] = [];
      const rejected: { id: string; reason: string }[] = [];

      const projectBatchIds = new Set(dto.data.map((item) => item.projectBatchId));
      const educationalSystemIds = new Set(dto.data.map((item) => item.educationalSystemId));
      const ids = new Set(dto.data.map((item) => item.id));

      const [projectBatches, educationalSystems, projects] = await Promise.all([
        manager.find(ProjectBatchEntity, {
          where: { id: In(Array.from(projectBatchIds)) },
          relations: { academicYear: true },
        }),
        manager.find(EducationalSystemEntity, {
          where: { id: In(Array.from(educationalSystemIds)) },
        }),
        manager.find(ProjectEntity, {
          where: { id: In(Array.from(ids)), isPublished: false },
          relations: {
            projectBatch: {
              academicYear: true,
            },
          },
        }),
      ]);

      const projectBatchMap = new Map(projectBatches.map((batch) => [batch.id, batch]));
      const educationalSystemMap = new Map(educationalSystems.map((system) => [system.id, system]));
      const projectMap = new Map(projects.map((project) => [project.id, project]));

      for (const item of dto.data) {
        const project = projectMap.get(item.id);
        if (!project) {
          rejected.push({ id: item.id, reason: 'Không tìm thấy đồ án' });
          continue;
        }

        const nextProjectBatch = projectBatchMap.get(item.projectBatchId);
        if (!nextProjectBatch) {
          rejected.push({ id: item.id, reason: 'Không tìm thấy đợt đồ án' });
          continue;
        }

        if (
          project.projectBatch.status === EntityStatus.LOCKED ||
          project.projectBatch.academicYear.status === EntityStatus.LOCKED ||
          nextProjectBatch.status === EntityStatus.LOCKED ||
          nextProjectBatch.academicYear.status === EntityStatus.LOCKED
        ) {
          rejected.push({ id: item.id, reason: 'Đợt đồ án hoặc năm học đã bị khóa' });
          continue;
        }

        const educationalSystem = educationalSystemMap.get(item.educationalSystemId);
        if (!educationalSystem) {
          rejected.push({ id: item.id, reason: 'Không tìm thấy hệ đào tạo' });
          continue;
        }

        manager.merge(ProjectEntity, project, {
          ...item,
          projectBatch: nextProjectBatch,
          projectBatchId: nextProjectBatch.id,
        });
        accepted.push(project);
      }

      if (accepted.length > 0) {
        await manager.save(ProjectEntity, accepted);
      }

      return {
        accepted: accepted.map((project) => ({ id: project.id, topicName: project.topicName })),
        rejected,
      };
    });
  }

  async updateOfficial(dto: UpdateProjectsInfoLecturersDto) {
    return await this.dataSource.transaction(async (manager) => {
      const accepted: ProjectEntity[] = [];
      const rejected: { id: string; reason: string }[] = [];

      const ids = dto.data.map((item) => item.id);
      const projectBatchIds = [...new Set(dto.data.map((item) => item.projectBatchId))];
      const educationalSystemIds = [...new Set(dto.data.map((item) => item.educationalSystemId))];

      const [projects, projectBatches, educationalSystems] = await Promise.all([
        manager.find(ProjectEntity, {
          where: { id: In(ids), isPublished: true },
          relations: {
            projectBatch: {
              academicYear: true,
            },
            teachingAssignments: true,
          },
        }),
        manager.find(ProjectBatchEntity, {
          where: { id: In(projectBatchIds) },
          relations: { academicYear: true },
        }),
        manager.find(EducationalSystemEntity, {
          where: { id: In(educationalSystemIds) },
        }),
      ]);

      const projectMap = new Map(projects.map((project) => [project.id, project]));
      const projectBatchMap = new Map(projectBatches.map((batch) => [batch.id, batch]));
      const educationalSystemMap = new Map(educationalSystems.map((system) => [system.id, system]));

      for (const item of dto.data) {
        const { id, teachingAssignments, ...updateDto } = item;
        const project = projectMap.get(id);
        if (!project) {
          rejected.push({ id, reason: 'Không tìm thấy đồ án' });
          continue;
        }

        const nextProjectBatch = projectBatchMap.get(updateDto.projectBatchId);
        if (!nextProjectBatch) {
          rejected.push({ id, reason: 'Không tìm thấy đợt đồ án' });
          continue;
        }

        if (
          project.projectBatch.status === EntityStatus.LOCKED ||
          project.projectBatch.academicYear.status === EntityStatus.LOCKED ||
          nextProjectBatch.status === EntityStatus.LOCKED ||
          nextProjectBatch.academicYear.status === EntityStatus.LOCKED
        ) {
          rejected.push({ id, reason: 'Đợt đồ án hoặc năm học đã bị khóa' });
          continue;
        }

        const educationalSystem = educationalSystemMap.get(updateDto.educationalSystemId);
        if (!educationalSystem) {
          rejected.push({ id, reason: 'Không tìm thấy hệ đào tạo' });
          continue;
        }

        let nextTeachingAssignments = project.teachingAssignments ?? [];

        if (teachingAssignments) {
          const allowTwoLecturers = educationalSystem.countLecturer === 2;
          const oldTeachingAssignments = project.teachingAssignments ?? [];
          nextTeachingAssignments = [];
          const mainDto = teachingAssignments.find((assignment) => assignment.role === TeachingRole.MAIN);
          const assistantDto = teachingAssignments.find((assignment) => assignment.role === TeachingRole.ASSISTANT);

          if (!mainDto || (!mainDto.lecturerId && !mainDto.visitingLecturerId)) {
            rejected.push({ id, reason: 'Phải có giảng viên chính' });
            continue;
          }

          const mainTeachingAssignment = manager.merge(
            TeachingAssignmentsEntity,
            oldTeachingAssignments.find((assignment) => assignment.role === TeachingRole.MAIN) ??
              manager.create(TeachingAssignmentsEntity, {
                type: TeachingAssignmentType.PROJECT,
                role: TeachingRole.MAIN,
              }),
            {
              type: TeachingAssignmentType.PROJECT,
              role: TeachingRole.MAIN,
              lecturerId: mainDto.visitingLecturerId ? null : (mainDto.lecturerId ?? null),
              visitingLecturerId: mainDto.visitingLecturerId ?? null,
            },
          );

          nextTeachingAssignments.push(mainTeachingAssignment);

          if (allowTwoLecturers && assistantDto && (assistantDto.lecturerId || assistantDto.visitingLecturerId)) {
            const assistantTeachingAssignment = manager.merge(
              TeachingAssignmentsEntity,
              oldTeachingAssignments.find((assignment) => assignment.role === TeachingRole.ASSISTANT) ??
                manager.create(TeachingAssignmentsEntity, {
                  type: TeachingAssignmentType.PROJECT,
                  role: TeachingRole.ASSISTANT,
                }),
              {
                type: TeachingAssignmentType.PROJECT,
                role: TeachingRole.ASSISTANT,
                lecturerId: assistantDto.visitingLecturerId ? null : (assistantDto.lecturerId ?? null),
                visitingLecturerId: assistantDto.visitingLecturerId ?? null,
              },
            );
            nextTeachingAssignments.push(assistantTeachingAssignment);
          }
        }

        manager.merge(ProjectEntity, project, {
          ...updateDto,
          projectBatch: nextProjectBatch,
          projectBatchId: nextProjectBatch.id,
        });

        project.teachingAssignments = nextTeachingAssignments;

        accepted.push(project);
      }

      if (accepted.length > 0) {
        await manager.save(ProjectEntity, accepted);
      }

      return {
        accepted: accepted.map((project) => ({ id: project.id, topicName: project.topicName })),
        rejected,
      };
    });
  }

  async delete({ ids }: DeleteProjectsDto): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const projects = await manager.find(ProjectEntity, {
        where: { id: In(Array.from(new Set(ids))), isPublished: false },
      });

      if (projects.length === 0) {
        throw new NotFoundException('Không tìm thấy đồ án nào');
      }

      await manager.remove(ProjectEntity, projects);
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
