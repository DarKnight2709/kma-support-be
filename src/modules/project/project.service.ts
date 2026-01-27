import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AcademicYearEntity } from 'src/database/entities/academic-years.entity';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { FacultyDepartmentEntity } from 'src/database/entities/faculty-department.entity';
import { ProjectEntity } from 'src/database/entities/project.entity';
import { UserEntity } from 'src/database/entities/user.entity';
import { VisitingLecturerEntity } from 'src/database/entities/visiting-lecturer.entity';
import { VisitingLecturerQueryBuilder } from 'src/shared/builder-pattern/VisitingLecturerQueryBuilder';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { BatchApprovalActionDto } from 'src/shared/dto/ApprovalActionDto.dto';
import { assignLecturers, normalizeLecturerName } from 'src/shared/utils/utils';
import { DataSource, FindOptionsWhere, ILike, In, IsNull, Repository } from 'typeorm';
import {
  ProjectInfoLecturersQueryDto,
  ProjectQueryDto,
  ProjectUploadDataDto,
  ProjectUploadDto,
  PublishProjectsDto,
  QueryProjectStatsWithPaginationDto,
  UpdateProjectDto,
  UpdateProjectsByFilterDto,
} from './project.dto';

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
  ) {}

  async findAll(query: ProjectQueryDto) {
    const { page = 1, limit = 20, ...filters } = query;
    const skip = (page - 1) * limit;
    const [data, total] = await this.projectRepository.findAndCount({
      where: [
        {
          studentName: filters.search ? ILike(`%${filters.search}%`) : undefined,
          educationalSystemId: filters.educationalSystemId || undefined,
          projectBatch: filters.projectBatch || undefined,
          academicYearId: filters.academicYearId || undefined,
          facultyDepartmentId: filters.facultyDepartmentId || undefined,
          isPublished: filters.isPublished !== undefined ? filters.isPublished : false,
        },
        {
          studentCode: filters.search ? ILike(`%${filters.search}%`) : undefined,
          educationalSystemId: filters.educationalSystemId || undefined,
          projectBatch: filters.projectBatch || undefined,
          academicYearId: filters.academicYearId || undefined,
          facultyDepartmentId: filters.facultyDepartmentId || undefined,
          isPublished: filters.isPublished !== undefined ? filters.isPublished : false,
        },
        {
          topicName: filters.search ? ILike(`%${filters.search}%`) : undefined,
          educationalSystemId: filters.educationalSystemId || undefined,
          projectBatch: filters.projectBatch || undefined,
          academicYearId: filters.academicYearId || undefined,
          facultyDepartmentId: filters.facultyDepartmentId || undefined,
          isPublished: filters.isPublished !== undefined ? filters.isPublished : false,
        },
        {
          educationalSystemId: filters.educationalSystemId || undefined,
          projectBatch: filters.projectBatch || undefined,
          academicYearId: filters.academicYearId || undefined,
          facultyDepartmentId: filters.facultyDepartmentId || undefined,
          isPublished: filters.isPublished !== undefined ? filters.isPublished : false,
          firstLecturer: {
            fullName: filters.search ? ILike(`%${filters.search}%`) : undefined,
          },
        },
        {
          educationalSystemId: filters.educationalSystemId || undefined,
          projectBatch: filters.projectBatch || undefined,
          academicYearId: filters.academicYearId || undefined,
          facultyDepartmentId: filters.facultyDepartmentId || undefined,
          isPublished: filters.isPublished !== undefined ? filters.isPublished : false,
          secondLecturer: {
            fullName: filters.search ? ILike(`%${filters.search}%`) : undefined,
          },
        },
        {
          educationalSystemId: filters.educationalSystemId || undefined,
          projectBatch: filters.projectBatch || undefined,
          academicYearId: filters.academicYearId || undefined,
          facultyDepartmentId: filters.facultyDepartmentId || undefined,
          isPublished: filters.isPublished !== undefined ? filters.isPublished : false,
          firstVisitingLecturer: {
            fullName: filters.search ? ILike(`%${filters.search}%`) : undefined,
          },
        },
        {
          educationalSystemId: filters.educationalSystemId || undefined,
          projectBatch: filters.projectBatch || undefined,
          academicYearId: filters.academicYearId || undefined,
          facultyDepartmentId: filters.facultyDepartmentId || undefined,
          isPublished: filters.isPublished !== undefined ? filters.isPublished : false,
          secondVisitingLecturer: {
            fullName: filters.search ? ILike(`%${filters.search}%`) : undefined,
          },
        },
      ].filter((condition) => {
        if (!filters.search) {
          const { studentName, studentCode, topicName, ...rest } = condition;
          return Object.keys(rest).length > 0 ? rest : {};
        }
        return condition;
      }),
      relations: {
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
        projectBatch: true,
        decisionNumber: true,
        startDate: true,
        endDate: true,
        notes: true,
        isPublished: true,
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
      skip,
      take: limit,
      order: {
        firstLecturer: {
          fullName: 'ASC',
        },
        secondLecturer: {
          fullName: 'ASC',
        },
        firstVisitingLecturer: {
          fullName: 'ASC',
        },
        secondVisitingLecturer: {
          fullName: 'ASC',
        },
      },
    });

    return {
      data,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findAllWithPermission(
    query: ProjectInfoLecturersQueryDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ) {
    const { page = 1, limit = 20, ...filters } = query;
    const skip = (page - 1) * limit;

    if (filters.facultyDepartmentId && !isAdmin && !permission.scope.includes(filters.facultyDepartmentId)) {
      throw new ForbiddenException('Bạn không có quyền thực hiện hành động này');
    }

    const whereConditions: FindOptionsWhere<ProjectEntity> = {
      educationalSystemId: filters.educationalSystemId || undefined,
      projectBatch: filters.projectBatch || undefined,
      academicYearId: filters.academicYearId || undefined,
      facultyDepartmentId: !isAdmin ? In(permission.scope) : undefined,
      isPublished: true,
    };

    if (filters.facultyDepartmentId) {
      whereConditions.facultyDepartmentId = filters.facultyDepartmentId;
    }

    const [data, total] = await this.projectRepository.findAndCount({
      where: [
        {
          ...whereConditions,
          studentName: filters.search ? ILike(`%${filters.search}%`) : undefined,
        },
        {
          ...whereConditions,
          studentCode: filters.search ? ILike(`%${filters.search}%`) : undefined,
        },
        {
          ...whereConditions,
          topicName: filters.search ? ILike(`%${filters.search}%`) : undefined,
        },
        {
          ...whereConditions,
          firstLecturer: {
            fullName: filters.search ? ILike(`%${filters.search}%`) : undefined,
          },
        },
        {
          ...whereConditions,
          secondLecturer: {
            fullName: filters.search ? ILike(`%${filters.search}%`) : undefined,
          },
        },
        {
          ...whereConditions,
          firstVisitingLecturer: {
            fullName: filters.search ? ILike(`%${filters.search}%`) : undefined,
          },
        },
        {
          ...whereConditions,
          secondVisitingLecturer: {
            fullName: filters.search ? ILike(`%${filters.search}%`) : undefined,
          },
        },
      ].filter((condition) => {
        if (!filters.search) {
          const { studentName, studentCode, topicName, ...rest } = condition;
          return Object.keys(rest).length > 0 ? rest : {};
        }
        return condition;
      }),
      relations: {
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
        projectBatch: true,
        decisionNumber: true,
        startDate: true,
        endDate: true,
        notes: true,
        isPublished: true,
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
      skip,
      take: limit,
      order: {
        firstLecturer: {
          fullName: 'ASC',
        },
        secondLecturer: {
          fullName: 'ASC',
        },
        firstVisitingLecturer: {
          fullName: 'ASC',
        },
        secondVisitingLecturer: {
          fullName: 'ASC',
        },
      },
    });

    return {
      data,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  // Khoa chỉ có thể duyệt khi đồ án chưa được duyệt
  async batchFacultyApprove(
    dto: BatchApprovalActionDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ): Promise<{
    success: number;
    failed: number;
    errors: Array<{ projectId: string; studentName: string; error: string }>;
  }> {
    const results = {
      success: 0,
      failed: 0,
      errors: [] as Array<{
        projectId: string;
        studentName: string;
        error: string;
      }>,
    };
    const ids = new Set(dto.data.map((s) => s.id));

    // Kiểm tra xem các đồ án đã có đầy đủ thông tin của giảng viên giảng dạy chưa
    const projectsWithLecturerInfo = await this.projectRepository.exists({
      where: {
        id: In(Array.from(ids)),
        firstVisitingLecturerId: IsNull(),
        firstLecturerId: IsNull(),
        isPublished: true,
        facultyDepartmentId: isAdmin ? undefined : In(permission.scope),
      },
    });

    if (projectsWithLecturerInfo) {
      throw new BadRequestException(
        'Các đồ án chưa có đầy đủ thông tin của giảng viên giảng dạy. Vui lòng kiểm tra lại danh sách đồ án',
      );
    }

    return await this.dataSource.transaction(async (manager) => {
      const projects = await manager.find(ProjectEntity, {
        where: {
          id: In(Array.from(ids)),
          isPublished: true,
          facultyApproved: false,
          trainingApproved: false,
          officeApproved: false,
        },
        select: {
          id: true,
          isPublished: true,
          facultyApproved: true,
          trainingApproved: true,
          officeApproved: true,
          studentName: true,
          facultyDepartmentId: true,
          notes: true,
        },
      });

      if (projects.length === 0) {
        throw new NotFoundException('Không tìm thấy đồ án nào');
      }

      if (projects.length !== ids.size) {
        throw new BadRequestException('Danh sách ID đồ án không hợp lệ');
      }

      const projectsToUpdate: ProjectEntity[] = [];
      for (const project of projects) {
        const projectDto = dto.data.find((s) => s.id === project.id);
        if (!isAdmin && project.facultyDepartmentId && !permission.scope.includes(project.facultyDepartmentId)) {
          results.failed++;
          results.errors.push({
            projectId: project.id,
            studentName: project.studentName,
            error: 'Không có quyền truy cập đồ án này',
          });
          continue;
        }
        try {
          project.facultyApproved = projectDto?.facultyApproved === true;
          project.notes = projectDto?.notes || project.notes;
          projectsToUpdate.push(project);
          results.success++;
        } catch (error: any) {
          results.failed++;
          results.errors.push({
            projectId: project.id,
            studentName: project.studentName,
            error: error.message,
          });
        }
      }

      if (projectsToUpdate.length > 0) {
        await manager.save(ProjectEntity, projectsToUpdate);
      }

      return results;
    });
  }

  // Đào tạo có thể duyệt đồ án khi khoa đã duyệt trước đó, và có thể bỏ duyệt của khoa
  async batchTrainingApprove(
    dto: BatchApprovalActionDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ): Promise<{
    success: number;
    failed: number;
    errors: Array<{ projectId: string; studentName: string; error: string }>;
  }> {
    const results = {
      success: 0,
      failed: 0,
      errors: [] as Array<{
        projectId: string;
        studentName: string;
        error: string;
      }>,
    };

    const ids = new Set(dto.data.map((s) => s.id));

    // Kiểm tra xem khoa đã duyệt toàn bộ chưa
    const facultyApprovedAll = await this.projectRepository.exists({
      where: {
        facultyApproved: false,
        isPublished: true,
      },
    });

    if (facultyApprovedAll) {
      throw new BadRequestException('Khoa chưa duyệt toàn bộ đồ án. Vui lòng kiểm tra lại danh sách đồ án');
    }

    return await this.dataSource.transaction(async (manager) => {
      const projects = await manager.find(ProjectEntity, {
        where: {
          id: In(Array.from(ids)),
          isPublished: true,
          facultyApproved: true,
          trainingApproved: false,
          officeApproved: false,
        },
        select: {
          id: true,
          isPublished: true,
          facultyApproved: true,
          trainingApproved: true,
          officeApproved: true,
          studentName: true,
          facultyDepartmentId: true,
          notes: true,
        },
      });

      if (projects.length === 0) {
        throw new NotFoundException('Không tìm thấy đồ án nào hoặc đồ án chưa được khoa duyệt trước đó');
      }

      if (projects.length !== ids.size) {
        throw new BadRequestException(
          'Danh sách đồ án không hợp lệ. Đào tạo chỉ có thể duyệt khi khoa đã duyệt trước đó. Vui lòng kiểm tra lại danh sách đồ án',
        );
      }

      const projectsToUpdate: ProjectEntity[] = [];
      for (const project of projects) {
        const projectDto = dto.data.find((s) => s.id === project.id);
        if (projectDto?.facultyApproved === false && projectDto?.trainingApproved === true) {
          results.failed++;
          results.errors.push({
            projectId: project.id,
            studentName: project.studentName,
            error: 'Không thể duyệt khi khoa chưa duyệt trước đó. Vui lòng kiểm tra lại danh sách đồ án',
          });
          continue;
        }
        if (!isAdmin && project.facultyDepartmentId && !permission.scope.includes(project.facultyDepartmentId)) {
          results.failed++;
          results.errors.push({
            projectId: project.id,
            studentName: project.studentName,
            error: 'Không có quyền truy cập đồ án này',
          });
          continue;
        }
        try {
          project.facultyApproved = projectDto?.facultyApproved === true;
          project.trainingApproved = projectDto?.trainingApproved === true;
          project.notes = projectDto?.notes || project.notes;
          projectsToUpdate.push(project);
          results.success++;
        } catch (error: any) {
          results.failed++;
          results.errors.push({
            projectId: project.id,
            studentName: project.studentName,
            error: error.message,
          });
        }
      }

      if (projectsToUpdate.length > 0) {
        await manager.save(ProjectEntity, projectsToUpdate);
      }

      return results;
    });
  }

  async update(id: string, updateProjectDto: UpdateProjectDto): Promise<ProjectEntity> {
    const project = await this.projectRepository.findOne({
      where: { id },
    });

    if (!project) {
      throw new NotFoundException('Không tìm thấy đồ án hoặc đồ án đã được ban hành');
    }

    if (project.officeApproved) {
      throw new BadRequestException('Không thể cập nhật đồ án đã được duyệt');
    }

    // Validate relationships if IDs are provided
    const validationPromises: Promise<any>[] = [];

    if (updateProjectDto.academicYearId && updateProjectDto.academicYearId !== project.academicYearId) {
      validationPromises.push(
        this.academicYearRepository.findOne({ where: { id: updateProjectDto.academicYearId } }).then((year) => {
          if (!year) throw new NotFoundException('Năm học không tồn tại');
        }),
      );
    }

    if (updateProjectDto.facultyDepartmentId && updateProjectDto.facultyDepartmentId !== project.facultyDepartmentId) {
      validationPromises.push(
        this.facultyDepartmentRepository
          .findOne({ where: { id: updateProjectDto.facultyDepartmentId } })
          .then((department) => {
            if (!department) throw new NotFoundException('Khoa/phòng ban không tồn tại');
          }),
      );
    }

    if (updateProjectDto.educationalSystemId && updateProjectDto.educationalSystemId !== project.educationalSystemId) {
      validationPromises.push(
        this.educationalSystemRepository
          .findOne({ where: { id: updateProjectDto.educationalSystemId } })
          .then((educationalSystem) => {
            if (!educationalSystem) throw new NotFoundException('Hệ đào tạo không tồn tại');
          }),
      );
    }

    if (updateProjectDto.facultyDepartmentId && updateProjectDto.facultyDepartmentId !== project.facultyDepartmentId) {
      validationPromises.push(
        this.facultyDepartmentRepository
          .findOne({ where: { id: updateProjectDto.facultyDepartmentId } })
          .then((facultyDepartment) => {
            if (!facultyDepartment) throw new NotFoundException('Khoa/phòng ban không tồn tại');
          }),
      );
    }

    if (validationPromises.length > 0) {
      await Promise.all(validationPromises);
    }

    // Assign update data
    Object.assign(project, updateProjectDto);

    // Cập nhật giảng viên mời chính
    if (updateProjectDto.isFirstVisitingLecturer === true) {
      if (updateProjectDto.firstVisitingLecturerId) {
        const visitingLecturer = await this.visitingLecturerRepository.findOne({
          where: { id: updateProjectDto.firstVisitingLecturerId },
        });
        if (visitingLecturer) {
          project.firstVisitingLecturerId = visitingLecturer.id;
          project.firstVisitingLecturer = visitingLecturer;
          project.firstLecturerId = null;
          project.firstLecturer = null;
          project.isFirstVisitingLecturer = true;
        } else {
          throw new NotFoundException('Giảng viên mời chính không tồn tại');
        }
      } else {
        project.firstVisitingLecturerId = null;
        project.firstVisitingLecturer = null;
        project.isFirstVisitingLecturer = true;
        project.firstLecturerId = null;
        project.firstLecturer = null;
      }
    } else {
      if (updateProjectDto.firstLecturerId) {
        const lecturer = await this.userRepository.findOne({
          where: { id: updateProjectDto.firstLecturerId },
        });
        if (lecturer) {
          project.firstLecturerId = lecturer.id;
          project.firstLecturer = lecturer;
          project.firstVisitingLecturerId = null;
          project.firstVisitingLecturer = null;
          project.isFirstVisitingLecturer = false;
        } else {
          throw new NotFoundException('Giảng viên chính không tồn tại');
        }
      } else {
        project.firstLecturerId = null;
        project.firstLecturer = null;
        project.firstVisitingLecturerId = null;
        project.firstVisitingLecturer = null;
        project.isFirstVisitingLecturer = false;
      }
    }

    // Cập nhật giảng viên mời phụ
    if (updateProjectDto.isSecondVisitingLecturer === true) {
      if (updateProjectDto.secondVisitingLecturerId) {
        const visitingLecturer = await this.visitingLecturerRepository.findOne({
          where: { id: updateProjectDto.secondVisitingLecturerId },
        });
        if (visitingLecturer) {
          project.secondVisitingLecturerId = visitingLecturer.id;
          project.secondVisitingLecturer = visitingLecturer;
          project.secondLecturerId = null;
          project.secondLecturer = null;
          project.isSecondVisitingLecturer = true;
        } else {
          throw new NotFoundException('Giảng viên mời phụ không tồn tại');
        }
      } else {
        project.secondVisitingLecturerId = null;
        project.secondVisitingLecturer = null;
        project.isSecondVisitingLecturer = true;
        project.secondLecturerId = null;
        project.secondLecturer = null;
      }
    } else {
      if (updateProjectDto.secondLecturerId) {
        const lecturer = await this.userRepository.findOne({
          where: { id: updateProjectDto.secondLecturerId },
        });
        if (lecturer) {
          project.secondLecturerId = lecturer.id;
          project.secondLecturer = lecturer;
          project.secondVisitingLecturerId = null;
          project.secondVisitingLecturer = null;
          project.isSecondVisitingLecturer = false;
        } else {
          throw new NotFoundException('Giảng viên phụ không tồn tại');
        }
      } else {
        project.secondLecturerId = null;
        project.secondLecturer = null;
        project.secondVisitingLecturerId = null;
        project.secondVisitingLecturer = null;
        project.isSecondVisitingLecturer = false;
      }
    }

    return await this.projectRepository.save(project);
  }

  async updateNotes(id: string, updateNotesDto: { notes?: string }): Promise<ProjectEntity> {
    const project = await this.projectRepository.findOne({
      where: { id },
    });

    if (!project) {
      throw new NotFoundException('Không tìm thấy đồ án');
    }

    // Cập nhật ghi chú
    project.notes = updateNotesDto.notes;

    return await this.projectRepository.save(project);
  }

  async uploadFromWord(uploadDto: ProjectUploadDto): Promise<{
    inserted: number;
    updated: number;
    errors: Array<{ row: number; data: ProjectUploadDataDto; error: string }>;
  }> {
    const results = {
      inserted: 0,
      updated: 0,
      errors: [] as Array<{
        row: number;
        data: ProjectUploadDataDto;
        error: string;
      }>,
    };

    await this.dataSource.transaction(async (manager) => {
      // Validate academic year
      const academicYear = await manager.findOne(AcademicYearEntity, {
        where: { id: uploadDto.academicYearId },
      });
      if (!academicYear) {
        throw new NotFoundException('Năm học không tồn tại');
      }

      // Load TẤT CẢ giảng viên cơ hữu và giảng viên mời để dùng fuzzy matching
      const [users, visitingLecturers] = await Promise.all([
        manager.find(UserEntity, {
          select: ['id', 'fullName', 'facultyDepartmentId'],
        }),
        manager.find(VisitingLecturerEntity, {
          select: ['id', 'fullName', 'facultyDepartmentId'],
        }),
      ]);

      // Tạo map với key là fullName đã normalize để tìm kiếm nhanh hơn
      const userMap = new Map(users.map((u) => [normalizeLecturerName(u.fullName), u]));
      const visitingLecturerMap = new Map(visitingLecturers.map((v) => [normalizeLecturerName(v.fullName), v]));

      // Process each row
      for (const [index, item] of uploadDto.data.entries()) {
        try {
          // Parse và gán giảng viên tự động
          const instructorInfo = assignLecturers(item.instructorName, userMap, visitingLecturerMap, undefined, true);

          // Tự động lấy khoa từ GVHD 1 (giảng viên hướng dẫn chính)
          let facultyDepartmentId: string | null = null;
          if (uploadDto.facultyDepartmentId) {
            const facultyDepartment = await manager.findOne(FacultyDepartmentEntity, {
              where: { id: uploadDto.facultyDepartmentId },
            });
            if (facultyDepartment) {
              facultyDepartmentId = facultyDepartment.id;
            }
          } else {
            if (instructorInfo.firstLecturerId) {
              const firstLecturer = users.find((u) => u.id === instructorInfo.firstLecturerId);
              if (firstLecturer?.facultyDepartmentId) {
                facultyDepartmentId = firstLecturer.facultyDepartmentId;
              }
            } else if (instructorInfo.firstVisitingLecturerId) {
              const firstVisitingLecturer = visitingLecturers.find(
                (v) => v.id === instructorInfo.firstVisitingLecturerId,
              );
              if (firstVisitingLecturer?.facultyDepartmentId) {
                facultyDepartmentId = firstVisitingLecturer.facultyDepartmentId;
              }
            }
          }

          if (!facultyDepartmentId) {
            throw new BadRequestException('Không tìm thấy khoa/phòng ban');
          }

          // Check unique theo tổ hợp: năm, đợt, mã sv, tên sv, tên đề tài, ngày bđ, ngày kt
          const existingProject = await manager.findOne(ProjectEntity, {
            where: {
              academicYearId: uploadDto.academicYearId,
              projectBatch: uploadDto.projectBatch,
              studentCode: item.studentCode,
              studentName: item.studentName,
              topicName: item.topicName,
              startDate: uploadDto.startDate,
              endDate: uploadDto.endDate,
            },
          });

          const projectData = {
            studentName: item.studentName,
            studentCode: item.studentCode,
            educationalSystemId: uploadDto.educationalSystemId,
            topicName: item.topicName,
            instructorName: item.instructorName,
            workUnit: item.workUnit,
            projectBatch: uploadDto.projectBatch,
            academicYearId: uploadDto.academicYearId,
            decisionNumber: uploadDto.decisionNumber,
            startDate: uploadDto.startDate,
            endDate: uploadDto.endDate,
            notes: uploadDto.notes,
            // Gán giảng viên đã parse
            firstLecturerId: instructorInfo.firstLecturerId,
            firstVisitingLecturerId: instructorInfo.firstVisitingLecturerId,
            isFirstVisitingLecturer: instructorInfo.isFirstVisitingLecturer,
            secondLecturerId: instructorInfo.secondLecturerId,
            secondVisitingLecturerId: instructorInfo.secondVisitingLecturerId,
            isSecondVisitingLecturer: instructorInfo.isSecondVisitingLecturer,
            // Gán khoa tự động từ GVHD 1
            facultyDepartmentId,
          };

          if (existingProject) {
            // Ghi đè nếu đã tồn tại
            Object.assign(existingProject, projectData);
            await manager.save(ProjectEntity, existingProject);
            results.updated++;
          } else {
            // Tạo mới nếu chưa có
            const newProject = manager.create(ProjectEntity, projectData);
            await manager.save(ProjectEntity, newProject);
            results.inserted++;
          }
        } catch (error: any) {
          results.errors.push({
            row: index + 1,
            data: item,
            error: error.message,
          });
        }
      }
    });

    return results;
  }

  /**
   * Ban hành đồ án dự kiến thành chính thức
   * Tự động map giảng viên từ instructorName cho những đồ án chưa có giảng viên
   */
  async publishProjects(dto: PublishProjectsDto): Promise<{
    success: number;
    failed: number;
    errors: Array<{ projectId: string; studentName: string; error: string }>;
  }> {
    const results = {
      success: 0,
      failed: 0,
      errors: [] as Array<{
        projectId: string;
        studentName: string;
        error: string;
      }>,
    };

    // Kiểm tra xem đã đầy đủ thông tin về khoa, ngày bắt đầu, ngày kết thúc chưa
    const projectsWithMissingInfo = await this.projectRepository.exists({
      where: [{ facultyDepartmentId: IsNull() }, { startDate: IsNull() }, { endDate: IsNull() }],
    });
    if (projectsWithMissingInfo) {
      throw new BadRequestException(
        'Các đồ án chưa đầy đủ thông tin về khoa, ngày bắt đầu, ngày kết thúc. Vui lòng kiểm tra lại danh sách đồ án',
      );
    }

    return await this.dataSource.transaction(async (manager) => {
      // Lấy tất cả đồ án dự kiến theo filter
      const whereConditions: FindOptionsWhere<ProjectEntity> = {
        isPublished: false,
      };

      if (dto.academicYearId) {
        whereConditions.academicYearId = dto.academicYearId;
      }

      if (dto.projectBatch) {
        whereConditions.projectBatch = dto.projectBatch;
      }

      if (dto.facultyDepartmentId) {
        whereConditions.facultyDepartmentId = dto.facultyDepartmentId;
      }

      if (dto.educationalSystemId) {
        whereConditions.educationalSystemId = dto.educationalSystemId;
      }

      const projects = await manager.find(ProjectEntity, {
        where: whereConditions,
      });

      if (projects.length === 0) {
        return results;
      }

      // Lấy tất cả đồ án chính thức của sinh viên đã tồn tại tránh duplicate
      const existingProjects = await manager.find(ProjectEntity, {
        where: projects.map((p) => ({
          studentCode: p.studentCode,
          academicYearId: p.academicYearId,
          projectBatch: p.projectBatch,
          isPublished: true,
        })),
      });

      const existingProjectMap = new Map(
        existingProjects.map((p) => [p.studentCode + p.academicYearId + p.projectBatch, p]),
      );

      // Lọc đồ án chưa tồn tại
      const projectsToPublish = projects.filter(
        (p) => !existingProjectMap.has(p.studentCode + p.academicYearId + p.projectBatch),
      );

      // Lọc đồ án đã tồn tại nhưng chưa ban hành
      const projectsToDelete = projects.filter((p) =>
        existingProjectMap.has(p.studentCode + p.academicYearId + p.projectBatch),
      );

      // Xoá các đồ án dự kiến đã tồn tại
      await manager.delete(ProjectEntity, {
        id: In(projectsToDelete.map((p) => p.id)),
      });

      // Kiểm tra xem có đồ án nào chưa có giảng viên hoặc chưa có khoa không
      const projectsNeedParsing = projectsToPublish.filter(
        (p) => !p.firstLecturerId && !p.firstVisitingLecturerId && !p.secondLecturerId && !p.secondVisitingLecturerId,
      );

      const projectsNeedFaculty = projectsToPublish.filter(
        (p) => !p.facultyDepartmentId && (p.firstLecturerId || p.firstVisitingLecturerId),
      );

      // Load danh sách giảng viên nếu cần
      let users: UserEntity[] = [];
      let visitingLecturers: VisitingLecturerEntity[] = [];
      let userMap: Map<string, UserEntity> | undefined;
      let visitingLecturerMap: Map<string, VisitingLecturerEntity> | undefined;

      if (projectsNeedParsing.length > 0 || projectsNeedFaculty.length > 0) {
        [users, visitingLecturers] = await Promise.all([
          manager.find(UserEntity, {
            select: {
              id: true,
              fullName: true,
              facultyDepartmentId: true,
            },
          }),
          manager.find(VisitingLecturerEntity, {
            select: {
              id: true,
              fullName: true,
              facultyDepartmentId: true,
            },
          }),
        ]);

        userMap = new Map(users.map((u) => [normalizeLecturerName(u.fullName), u]));
        visitingLecturerMap = new Map(visitingLecturers.map((v) => [normalizeLecturerName(v.fullName), v]));
      }

      // Xử lý từng đồ án
      const projectsToUpdate: ProjectEntity[] = [];

      for (const project of projectsToPublish) {
        try {
          // Parse giảng viên nếu chưa có
          if (
            !project.firstLecturerId &&
            !project.firstVisitingLecturerId &&
            !project.secondLecturerId &&
            !project.secondVisitingLecturerId &&
            userMap &&
            visitingLecturerMap
          ) {
            const instructorInfo = assignLecturers(
              project.instructorName,
              userMap,
              visitingLecturerMap,
              undefined,
              true,
            );

            project.firstLecturerId = instructorInfo.firstLecturerId;
            project.firstVisitingLecturerId = instructorInfo.firstVisitingLecturerId;
            project.isFirstVisitingLecturer = instructorInfo.isFirstVisitingLecturer;

            project.secondLecturerId = instructorInfo.secondLecturerId;
            project.secondVisitingLecturerId = instructorInfo.secondVisitingLecturerId;
            project.isSecondVisitingLecturer = instructorInfo.isSecondVisitingLecturer;
          }

          // Tự động lấy khoa từ GVHD 1 nếu chưa có khoa
          if (!project.facultyDepartmentId) {
            if (project.firstLecturerId) {
              const firstLecturer = users.find((u) => u.id === project.firstLecturerId);
              if (firstLecturer?.facultyDepartmentId) {
                project.facultyDepartmentId = firstLecturer.facultyDepartmentId;
              }
            } else if (project.firstVisitingLecturerId) {
              const firstVisitingLecturer = visitingLecturers.find((v) => v.id === project.firstVisitingLecturerId);
              if (firstVisitingLecturer?.facultyDepartmentId) {
                project.facultyDepartmentId = firstVisitingLecturer.facultyDepartmentId;
              }
            }
          }

          // Đánh dấu là đã ban hành
          project.isPublished = true;

          projectsToUpdate.push(project);
          results.success++;
        } catch (error: any) {
          results.failed++;
          results.errors.push({
            projectId: project.id,
            studentName: project.studentName,
            error: error.message,
          });
        }
      }

      // Batch update tất cả đồ án
      if (projectsToUpdate.length > 0) {
        await manager.save(ProjectEntity, projectsToUpdate);
      }

      return results;
    });
  }

  /**
   * Cập nhật hàng loạt đồ án theo filter
   */
  async updateByFilter(dto: UpdateProjectsByFilterDto): Promise<{
    success: number;
    failed: number;
    errors: Array<{ projectId: string; studentName: string; error: string }>;
  }> {
    const results = {
      success: 0,
      failed: 0,
      errors: [] as Array<{
        projectId: string;
        studentName: string;
        error: string;
      }>,
    };

    return await this.dataSource.transaction(async (manager) => {
      // Build where conditions
      const whereConditions: any = {
        isPublished: false, // Chỉ cập nhật đồ án dự kiến
      };

      if (dto.academicYearId) {
        whereConditions.academicYearId = dto.academicYearId;
      }

      if (dto.projectBatch) {
        whereConditions.projectBatch = dto.projectBatch;
      }

      if (dto.facultyDepartmentId) {
        whereConditions.facultyDepartmentId = dto.facultyDepartmentId;
      }

      if (dto.educationalSystemId) {
        whereConditions.educationalSystemId = dto.educationalSystemId;
      }

      // Tìm tất cả đồ án đáp ứng điều kiện
      const projects = await manager.find(ProjectEntity, {
        where: whereConditions,
      });

      if (projects.length === 0) {
        return results;
      }

      // Cập nhật từng đồ án
      for (const project of projects) {
        try {
          if (dto.updateData.startDate !== undefined) {
            project.startDate = dto.updateData.startDate;
          }
          if (dto.updateData.endDate !== undefined) {
            project.endDate = dto.updateData.endDate;
          }
          if (dto.updateData.notes !== undefined) {
            project.notes = dto.updateData.notes;
          }
          if (dto.updateData.decisionNumber !== undefined) {
            project.decisionNumber = dto.updateData.decisionNumber;
          }

          await manager.save(ProjectEntity, project);
          results.success++;
        } catch (error: any) {
          results.failed++;
          results.errors.push({
            projectId: project.id,
            studentName: project.studentName,
            error: error.message,
          });
        }
      }

      return results;
    });
  }

  // ============ STATISTICS METHODS ============

  /**
   * Thống kê đồ án theo giảng viên mời (có phân trang)
   * CHỈ thống kê giảng viên mời
   */
  async getProjectStatsByInstructor(queryDto: QueryProjectStatsWithPaginationDto) {
    try {
      const { page = 1, limit = 24, search, ...filters } = queryDto;
      const skip = (page - 1) * limit;

      const newQueryBuilder = new VisitingLecturerQueryBuilder(this.dataSource, {
        ...filters,
        visitingLecturerId: filters.instructorId,
        isPublished: true,
      });

      const builder = newQueryBuilder
        .withProjects()
        .withMinOneProject()
        .withTotalProjectHours()
        .withTotalStandardHoursInYear()
        .build();

      const [paginatedResults, totalLecturers] = await Promise.all([
        builder.offset(skip).limit(limit).getRawMany(),
        builder.clone().getCount(),
      ]);

      return {
        data: paginatedResults,
        meta: {
          total: totalLecturers,
          page,
          limit,
          totalPages: Math.ceil(totalLecturers / limit),
        },
      };
    } catch (error) {
      this.logger.error('Lỗi khi lấy thống kê đồ án theo giảng viên', error);
      throw new BadRequestException('Lỗi không xác định khi lấy thống kê đồ án theo giảng viên');
    }
  }
}
