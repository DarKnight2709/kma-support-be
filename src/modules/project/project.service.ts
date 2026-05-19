import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AcademicYearEntity } from 'src/database/entities/academic-years.entity';
import { FacultyDepartmentEntity } from 'src/database/entities/faculty-department.entity';
import { ProjectEntity } from 'src/database/entities/project.entity';
import { TeachingAssignmentsEntity } from 'src/database/entities/teaching-assignments.entity';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { BatchApprovalTransitionDto } from 'src/shared/dto/approval-workflow-transition.dto';
import { ApprovalStatus } from 'src/shared/enums/approval-status';
import { TeachingAssignmentType, TeachingRole } from 'src/shared/enums/teaching-assignment.enum';
import { VisitingLecturerQueryService } from 'src/shared/queries/visiting-lecturer-query';
import { DataSource, Equal, FindOptionsWhere, ILike, In, IsNull, LessThanOrEqual, Repository } from 'typeorm';
import {
  ProjectInfoLecturersQueryDto,
  ProjectQueryDto,
  ProjectUploadDto,
  PublishProjectsDto,
  QueryProjectStatsWithPaginationDto,
  BatchUpdateProjectNotesDto,
  UpdateProjectDto,
  UpdateProjectsByFilterDto,
} from './project.dto';
import { paginate } from 'src/shared/utils/paginate';
import { buildSearchWhere } from 'src/shared/utils/build-search-where';
import { AssignLecturerService } from 'src/shared/services/assign-lecturer.service';
import { ApprovalWorkflowService } from 'src/shared/services/approval-workflow.service';
import { ApprovalResourceType, ApprovalStepCode } from 'src/shared/approval/approval-workflow.types';

@Injectable()
export class ProjectService {
  private readonly logger = new Logger(ProjectService.name);

  constructor(
    @InjectRepository(ProjectEntity)
    private readonly projectRepository: Repository<ProjectEntity>,
    @InjectRepository(TeachingAssignmentsEntity)
    private readonly teachingAssignmentsRepository: Repository<TeachingAssignmentsEntity>,
    private readonly dataSource: DataSource,
    private readonly assignLecturerService: AssignLecturerService,
    private readonly approvalWorkflowService: ApprovalWorkflowService,
  ) {}

  private buildTeachingAssignmentsFromDto(updateProjectDto: UpdateProjectDto): TeachingAssignmentsEntity[] {
    return (updateProjectDto.teachingAssignments ?? [])
      .filter((assignment) => assignment.lecturerId || assignment.visitingLecturerId)
      .map((assignment) =>
        this.teachingAssignmentsRepository.create({
          type: TeachingAssignmentType.PROJECT,
          role: assignment.role,
          lecturerId: assignment.visitingLecturerId ? null : (assignment.lecturerId ?? null),
          visitingLecturerId: assignment.visitingLecturerId ?? null,
        }),
      );
  }

  async findAll(query: ProjectQueryDto, whereConditionsProps?: FindOptionsWhere<ProjectEntity>) {
    const { page, limit, search, ...filters } = query;

    const whereConditions: FindOptionsWhere<ProjectEntity> = whereConditionsProps
      ? whereConditionsProps
      : {
          educationalSystemId: filters.educationalSystemId || undefined,
          projectBatchId: filters.projectBatchId || undefined,
          academicYearId: filters.academicYearId || undefined,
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
              { field: 'instructorName', condition: ILike(`%${search}%`) },
            ]
          : [],
      ),
      relations: {
        projectBatch: true,
        academicYear: true,
        facultyDepartment: true,
        teachingAssignments: {
          lecturer: true,
          visitingLecturer: true,
        },
        educationalSystem: true,
      },
      select: {
        id: true,
        studentName: true,
        studentCode: true,
        educationalSystem: {
          id: true,
          educationLevels: true,
          tuitions: true,
        },
        topicName: true,
        instructorName: true,
        workUnit: true,
        projectBatch: {
          id: true,
          name: true,
        },
        decisionNumber: true,
        startDate: true,
        endDate: true,
        notes: true,
        isPublished: true,
        academicYear: {
          id: true,
          yearCode: true,
        },
        facultyDepartment: {
          id: true,
          name: true,
          code: true,
        },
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
      },
      order: {
        instructorName: 'ASC',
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
      academicYearId: query.academicYearId || undefined,
      facultyDepartmentId: !isAdmin ? In(permission.scope) : undefined,
      isPublished: true,
    };

    if (query.facultyDepartmentId) {
      whereConditions.facultyDepartmentId = query.facultyDepartmentId;
    }

    return await this.findAll(query, whereConditions);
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
          academicYearId: query.academicYearId,
          projectBatchId: query.projectBatchId,
          ...(isAdmin ? {} : { facultyDepartmentId: In(permission.scope) }),
        },
        select: {
          id: true,
          isPublished: true,
          facultyDepartmentId: true,
          studentName: true,
          notes: true,
          academicYearId: true,
          projectBatchId: true,
        },
        emptyMessage: 'Không tìm thấy đồ án nào hợp lệ hoặc khoa chưa duyệt trước đó',
        invalidMessage: 'Các đồ án không tồn tại, chưa được khoa duyệt hoặc không có quyền thao tác',
      });
    });
  }

  async update(id: string, updateProjectDto: UpdateProjectDto): Promise<ProjectEntity> {
    const project = await this.projectRepository.findOne({
      where: { id },
      relations: { approvalWorkflowInstance: true, teachingAssignments: true },
    });

    if (!project) {
      throw new NotFoundException('Không tìm thấy đồ án hoặc đồ án đã được ban hành');
    }

    if ((project.approvalWorkflowInstance?.currentLevel ?? 0) >= 3) {
      throw new BadRequestException('Không thể cập nhật đồ án đã được duyệt');
    }

    const { teachingAssignments: _teachingAssignments, ...projectData } = updateProjectDto as UpdateProjectDto & {
      teachingAssignments?: TeachingAssignmentsEntity[];
    };
    Object.assign(project, projectData);
    project.teachingAssignments = this.buildTeachingAssignmentsFromDto(updateProjectDto);

    return await this.projectRepository.save(project);
  }

  async updateNotes(id: string, updateNotesDto: { notes?: string }): Promise<ProjectEntity> {
    const project = await this.projectRepository.findOne({
      where: { id },
      select: {
        id: true,
        notes: true,
      },
    });

    if (!project) {
      throw new NotFoundException('Không tìm thấy đồ án');
    }

    project.notes = updateNotesDto.notes;

    return await this.projectRepository.save(project);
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
  async publishProjects(dto: PublishProjectsDto) {
    const results = {
      success: 0,
      failed: 0,
      errors: [] as Array<{
        projectId: string;
        studentName: string;
        error: string;
      }>,
    };

    // Lấy tất cả đồ án dự kiến theo filter
    const whereConditions: FindOptionsWhere<ProjectEntity> = {
      isPublished: false,
    };

    if (dto.academicYearId) {
      whereConditions.academicYearId = dto.academicYearId;
    }

    if (dto.projectBatchId) {
      whereConditions.projectBatchId = dto.projectBatchId;
    }

    if (dto.educationalSystemId) {
      whereConditions.educationalSystemId = dto.educationalSystemId;
    }

    // Kiểm tra xem đã đầy đủ thông tin về khoa, ngày bắt đầu, ngày kết thúc chưa
    const projectsWithMissingInfo = await this.projectRepository.exists({
      where: [
        { facultyDepartmentId: IsNull(), ...whereConditions },
        { startDate: IsNull(), ...whereConditions },
        { endDate: IsNull(), ...whereConditions },
      ],
    });
    if (projectsWithMissingInfo) {
      throw new BadRequestException(
        'Các đồ án chưa đầy đủ thông tin về khoa, ngày bắt đầu, ngày kết thúc. Vui lòng kiểm tra lại danh sách đồ án',
      );
    }

    if (dto.facultyDepartmentId) {
      whereConditions.facultyDepartmentId = dto.facultyDepartmentId;
    }

    return await this.dataSource.transaction(async (manager) => {
      const projects = await manager.find(ProjectEntity, {
        where: whereConditions,
      });

      if (projects.length === 0) {
        return results;
      }

      // Xoá các đồ án đã được ban hành trước đó
      await manager.delete(ProjectEntity, {
        ...whereConditions,
        isPublished: true,
      });

      await manager.update(ProjectEntity, whereConditions, { isPublished: true });

      return results;
    });
  }

  /**
   * Cập nhật hàng loạt đồ án theo filter
   */
  async updateByFilter(dto: UpdateProjectsByFilterDto): Promise<void> {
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

  // ============ STATISTICS METHODS ============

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
