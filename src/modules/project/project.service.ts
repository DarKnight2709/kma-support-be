import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AcademicYearEntity } from 'src/database/entities/academic-years.entity';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { FacultyDepartmentEntity } from 'src/database/entities/faculty-department.entity';
import { ProjectEntity } from 'src/database/entities/project.entity';
import { UserEntity } from 'src/database/entities/user.entity';
import { VisitingLecturerEntity } from 'src/database/entities/visiting-lecturer.entity';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { BatchApprovalActionDto } from 'src/shared/dto/ApprovalActionDto.dto';
import { ApprovalStatus } from 'src/shared/enums/approval-status';
import { VisitingLecturerQueryService } from 'src/shared/queries/visiting-lecturer-query';
import { DataSource, Equal, FindOptionsWhere, ILike, In, IsNull, LessThanOrEqual, Repository } from 'typeorm';
import {
  ProjectInfoLecturersQueryDto,
  ProjectQueryDto,
  ProjectUploadDto,
  PublishProjectsDto,
  QueryProjectStatsWithPaginationDto,
  UpdateProjectDto,
  UpdateProjectsByFilterDto,
} from './project.dto';
import { paginate } from 'src/shared/utils/paginate';
import { buildSearchWhere } from 'src/shared/utils/build-search-where';
import { AssignLecturerService } from 'src/shared/services/assign-lecturer.service';

@Injectable()
export class ProjectService {
  private readonly logger = new Logger(ProjectService.name);

  constructor(
    @InjectRepository(ProjectEntity)
    private readonly projectRepository: Repository<ProjectEntity>,
    @InjectRepository(AcademicYearEntity)
    private readonly academicYearRepository: Repository<AcademicYearEntity>,
    @InjectRepository(FacultyDepartmentEntity)
    private readonly facultyDepartmentRepository: Repository<FacultyDepartmentEntity>,
    @InjectRepository(UserEntity)
    private readonly userRepository: Repository<UserEntity>,
    @InjectRepository(VisitingLecturerEntity)
    private readonly visitingLecturerRepository: Repository<VisitingLecturerEntity>,
    @InjectRepository(EducationalSystemEntity)
    private readonly educationalSystemRepository: Repository<EducationalSystemEntity>,
    private readonly dataSource: DataSource,
    private readonly assignLecturerService: AssignLecturerService,
  ) {}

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
              { field: 'firstLecturer.fullName', condition: ILike(`%${search}%`) },
              { field: 'secondLecturer.fullName', condition: ILike(`%${search}%`) },
              { field: 'firstVisitingLecturer.fullName', condition: ILike(`%${search}%`) },
              { field: 'secondVisitingLecturer.fullName', condition: ILike(`%${search}%`) },
            ]
          : [],
      ),
      relations: {
        projectBatch: true,
        academicYear: true,
        facultyDepartment: true,
        firstLecturer: true,
        secondLecturer: true,
        firstVisitingLecturer: true,
        secondVisitingLecturer: true,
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
        approval: true,
        approvalStatus: true,
        facultyApproved: true,
        trainingApproved: true,
        officeApproved: true,
        isFirstVisitingLecturer: true,
        isSecondVisitingLecturer: true,
        academicYear: {
          id: true,
          yearCode: true,
        },
        facultyDepartment: {
          id: true,
          name: true,
          code: true,
        },
        firstLecturer: {
          id: true,
          fullName: true,
          code: true,
        },
        secondLecturer: {
          id: true,
          fullName: true,
          code: true,
        },
        firstVisitingLecturer: {
          id: true,
          fullName: true,
          code: true,
        },
        secondVisitingLecturer: {
          id: true,
          fullName: true,
          code: true,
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
  async batchFacultyApprove(dto: BatchApprovalActionDto, permission: CurrentPermissionType, isAdmin: boolean) {
    if (!dto.data?.length) {
      throw new BadRequestException('Danh sách đồ án không được để trống');
    }

    const ids = [...new Set(dto.data.map((s) => s.id))];

    if (ids.length !== dto.data.length) {
      throw new BadRequestException('Danh sách ID đồ án bị trùng lặp');
    }

    return await this.dataSource.transaction(async (manager) => {
      // 1. Lấy danh sách đồ án cần duyệt
      const projects = await manager.find(ProjectEntity, {
        where: {
          id: In(ids),
          isPublished: true,
          approval: LessThanOrEqual(0),
          ...(isAdmin ? {} : { facultyDepartmentId: In(permission.scope) }),
        },
        select: {
          id: true,
          isPublished: true,
          approval: true,
          approvalStatus: true,
          facultyDepartmentId: true,
          studentName: true,
          notes: true,
          firstLecturerId: true,
          firstVisitingLecturerId: true,
        },
      });

      if (projects.length === 0) {
        throw new NotFoundException('Không tìm thấy đồ án nào hợp lệ');
      }

      // 2. Kiểm tra các ID không tồn tại hoặc không có quyền
      const foundIds = new Set(projects.map((p) => p.id));
      const notFoundIds = ids.filter((id) => !foundIds.has(id));
      if (notFoundIds.length > 0) {
        throw new BadRequestException('Các đồ án không tồn tại, không hợp lệ hoặc không có quyền duyệt.');
      }

      // 3. Kiểm tra đầy đủ thông tin giảng viên (firstLecturer HOẶC firstVisitingLecturer)
      const incompleteProjects = projects.filter((p) => !p.firstLecturerId && !p.firstVisitingLecturerId);

      if (incompleteProjects.length > 0) {
        throw new BadRequestException(
          'Các đồ án chưa có đầy đủ thông tin của giảng viên giảng dạy. Vui lòng kiểm tra lại danh sách đồ án',
        );
      }

      // 4. Build lookup map để tránh O(n²)
      const dtoMap = new Map(dto.data.map((s) => [s.id, s]));

      // 5. Cập nhật từng đồ án
      const projectsToUpdate: ProjectEntity[] = [];

      for (const project of projects) {
        const projectDto = dtoMap.get(project.id)!;

        // Chỉ cho phép cập nhật trạng thái duyệt của khoa khi đồ án chưa được đào tạo / văn phòng duyệt
        project.approvalStatus = ApprovalStatus.APPROVED;
        project.approval = 1;
        project.notes = projectDto.isApprove ? project.notes : projectDto.notes || project.notes;

        projectsToUpdate.push(project);
      }

      if (projectsToUpdate.length > 0) {
        await manager.save(ProjectEntity, projectsToUpdate);
      }
    });
  }

  // Đào tạo có thể duyệt đồ án khi khoa đã duyệt trước đó, và có thể bỏ duyệt của khoa
  async batchTrainingApprove(
    dto: BatchApprovalActionDto,
    query: ProjectInfoLecturersQueryDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ) {
    if (!dto.data?.length) {
      throw new BadRequestException('Danh sách đồ án không được để trống');
    }

    const ids = [...new Set(dto.data.map((s) => s.id))];

    if (ids.length !== dto.data.length) {
      throw new BadRequestException('Danh sách ID đồ án bị trùng lặp');
    }

    return await this.dataSource.transaction(async (manager) => {
      const projects = await manager.find(ProjectEntity, {
        where: {
          id: In(ids),
          isPublished: true,
          approval: Equal(1),
          academicYearId: query.academicYearId,
          projectBatchId: query.projectBatchId,
          ...(isAdmin ? {} : { facultyDepartmentId: In(permission.scope) }),
        },
        select: {
          id: true,
          isPublished: true,
          approval: true,
          approvalStatus: true,
          facultyDepartmentId: true,
          studentName: true,
          notes: true,
          academicYearId: true,
          projectBatchId: true,
        },
      });

      if (projects.length === 0) {
        throw new NotFoundException('Không tìm thấy đồ án nào hợp lệ hoặc khoa chưa duyệt trước đó');
      }

      // Phát hiện các ID không tìm thấy (không tồn tại / sai trạng thái / không có quyền)
      const foundIds = new Set(projects.map((p) => p.id));
      const notFoundIds = ids.filter((id) => !foundIds.has(id));
      if (notFoundIds.length > 0) {
        throw new BadRequestException('Các đồ án không tồn tại, chưa được khoa duyệt hoặc không có quyền thao tác');
      }

      // Build lookup Map tránh O(n²)
      const dtoMap = new Map(dto.data.map((s) => [s.id, s]));

      const projectsToUpdate: ProjectEntity[] = [];

      for (const project of projects) {
        const projectDto = dtoMap.get(project.id)!;

        if (projectDto.isApprove === undefined) {
          throw new BadRequestException('Trạng thái duyệt không được để trống');
        }

        project.approval = projectDto.isApprove ? 2 : 0;
        project.approvalStatus = projectDto.isApprove ? ApprovalStatus.APPROVED : ApprovalStatus.REJECTED;
        project.notes = projectDto.isApprove ? project.notes : projectDto.notes || project.notes;

        projectsToUpdate.push(project);
      }

      if (projectsToUpdate.length > 0) {
        await manager.save(ProjectEntity, projectsToUpdate);
      }
    });
  }

  async update(id: string, updateProjectDto: UpdateProjectDto): Promise<ProjectEntity> {
    const project = await this.projectRepository.findOne({ where: { id } });

    if (!project) {
      throw new NotFoundException('Không tìm thấy đồ án hoặc đồ án đã được ban hành');
    }

    if (project.approval >= 3) {
      throw new BadRequestException('Không thể cập nhật đồ án đã được duyệt');
    }

    // Validate relationships song song, loại bỏ duplicate facultyDepartmentId check
    await Promise.all(
      [
        updateProjectDto.academicYearId &&
          updateProjectDto.academicYearId !== project.academicYearId &&
          this.academicYearRepository.findOne({ where: { id: updateProjectDto.academicYearId } }).then((r) => {
            if (!r) throw new NotFoundException('Năm học không tồn tại');
          }),

        updateProjectDto.facultyDepartmentId &&
          updateProjectDto.facultyDepartmentId !== project.facultyDepartmentId &&
          this.facultyDepartmentRepository
            .findOne({ where: { id: updateProjectDto.facultyDepartmentId } })
            .then((r) => {
              if (!r) throw new NotFoundException('Khoa/phòng ban không tồn tại');
            }),

        updateProjectDto.educationalSystemId &&
          updateProjectDto.educationalSystemId !== project.educationalSystemId &&
          this.educationalSystemRepository
            .findOne({ where: { id: updateProjectDto.educationalSystemId } })
            .then((r) => {
              if (!r) throw new NotFoundException('Hệ đào tạo không tồn tại');
            }),
      ].filter(Boolean),
    );

    Object.assign(project, updateProjectDto);

    // Fetch cả 2 giảng viên song song nếu cần
    const [firstLecturer, firstVisitingLecturer, secondLecturer, secondVisitingLecturer] = await Promise.all([
      !updateProjectDto.isFirstVisitingLecturer && updateProjectDto.firstLecturerId
        ? this.userRepository.findOne({ where: { id: updateProjectDto.firstLecturerId } })
        : null,
      updateProjectDto.isFirstVisitingLecturer && updateProjectDto.firstVisitingLecturerId
        ? this.visitingLecturerRepository.findOne({ where: { id: updateProjectDto.firstVisitingLecturerId } })
        : null,
      !updateProjectDto.isSecondVisitingLecturer && updateProjectDto.secondLecturerId
        ? this.userRepository.findOne({ where: { id: updateProjectDto.secondLecturerId } })
        : null,
      updateProjectDto.isSecondVisitingLecturer && updateProjectDto.secondVisitingLecturerId
        ? this.visitingLecturerRepository.findOne({ where: { id: updateProjectDto.secondVisitingLecturerId } })
        : null,
    ]);

    // Validate kết quả fetch
    if (!updateProjectDto.isFirstVisitingLecturer && updateProjectDto.firstLecturerId && !firstLecturer) {
      throw new NotFoundException('Giảng viên chính không tồn tại');
    }
    if (
      updateProjectDto.isFirstVisitingLecturer &&
      updateProjectDto.firstVisitingLecturerId &&
      !firstVisitingLecturer
    ) {
      throw new NotFoundException('Giảng viên mời chính không tồn tại');
    }
    if (!updateProjectDto.isSecondVisitingLecturer && updateProjectDto.secondLecturerId && !secondLecturer) {
      throw new NotFoundException('Giảng viên phụ không tồn tại');
    }
    if (
      updateProjectDto.isSecondVisitingLecturer &&
      updateProjectDto.secondVisitingLecturerId &&
      !secondVisitingLecturer
    ) {
      throw new NotFoundException('Giảng viên mời phụ không tồn tại');
    }

    // Gán giảng viên chính
    if (updateProjectDto.isFirstVisitingLecturer) {
      project.firstLecturerId = null;
      project.firstLecturer = null;
      project.isFirstVisitingLecturer = true;
      project.firstVisitingLecturerId = firstVisitingLecturer?.id ?? null;
      project.firstVisitingLecturer = firstVisitingLecturer ?? null;
    } else {
      project.firstVisitingLecturerId = null;
      project.firstVisitingLecturer = null;
      project.isFirstVisitingLecturer = false;
      project.firstLecturerId = firstLecturer?.id ?? null;
      project.firstLecturer = firstLecturer ?? null;
    }

    // Gán giảng viên phụ
    if (updateProjectDto.isSecondVisitingLecturer) {
      project.secondLecturerId = null;
      project.secondLecturer = null;
      project.isSecondVisitingLecturer = true;
      project.secondVisitingLecturerId = secondVisitingLecturer?.id ?? null;
      project.secondVisitingLecturer = secondVisitingLecturer ?? null;
    } else {
      project.secondVisitingLecturerId = null;
      project.secondVisitingLecturer = null;
      project.isSecondVisitingLecturer = false;
      project.secondLecturerId = secondLecturer?.id ?? null;
      project.secondLecturer = secondLecturer ?? null;
    }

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
            firstLecturerId: instructorInfo.firstLecturer?.id,
            firstVisitingLecturerId: instructorInfo.firstVisitingLecturer?.id,
            isFirstVisitingLecturer: instructorInfo.isFirstVisitingLecturer,
            secondLecturerId: instructorInfo.secondLecturer?.id,
            secondVisitingLecturerId: instructorInfo.secondVisitingLecturer?.id,
            isSecondVisitingLecturer: instructorInfo.isSecondVisitingLecturer,
            facultyDepartmentId: uploadDto.facultyDepartmentId,
            isPublished: false,
          }),
        );
      }

      await manager.upsert(ProjectEntity, projectsToUpsert, {
        skipUpdateIfNoValuesChanged: true,
        conflictPaths: ['studentCode', 'academicYearId', 'projectBatchId', 'isPublished'],
      });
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
