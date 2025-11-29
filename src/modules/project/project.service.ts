import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AcademicYearEntity } from 'src/database/entities/academic-years.entity';
import {
  ContractNumberEntity,
  ContractNumberType,
} from 'src/database/entities/contract-number.entity';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { FacultyDepartmentEntity } from 'src/database/entities/faculty-department.entity';
import { LectureInvitationMoneyEntity } from 'src/database/entities/lecture-invitation-money.entity';
import { ProjectEntity } from 'src/database/entities/project.entity';
import { StandardEntity } from 'src/database/entities/standard.entity';
import { UserEntity } from 'src/database/entities/user.entity';
import { VisitingLecturerEntity } from 'src/database/entities/visiting-lecturer.entity';
import { EducationLevels } from 'src/shared/enums/education-levels.enum';
import { Tuitions } from 'src/shared/enums/tuitions.enum';
import { DataSource, EntityManager, ILike, Repository } from 'typeorm';
import {
  ApprovalActionProjectDto,
  CreateProjectContractNumberDto,
  CreateProjectDto,
  ExpectedProjectContractDto,
  LecturerProjectContractInfoDto,
  PreviewProjectContractNumberDto,
  ProjectBatchApprovalDto,
  ProjectContractNumberPreviewResponseDto,
  ProjectContractToApproveDto,
  ProjectQueryDto,
  ProjectUploadDataDto,
  ProjectUploadDto,
  PublishProjectsDto,
  QueryProjectStatsWithPaginationDto,
  RejectionActionProjectDto,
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
    @InjectRepository(ContractNumberEntity)
    private readonly contractNumberRepository: Repository<ContractNumberEntity>,
    @InjectRepository(LectureInvitationMoneyEntity)
    private readonly lectureInvitationMoneyRepository: Repository<LectureInvitationMoneyEntity>,
    private readonly dataSource: DataSource,
  ) {}

  private async createWithManager(
    createProjectDto: CreateProjectDto,
    manager: EntityManager,
  ): Promise<ProjectEntity> {
    // Validate relationships if IDs are provided
    if (createProjectDto.academicYearId) {
      const academicYear = await manager.findOne(AcademicYearEntity, {
        where: { id: createProjectDto.academicYearId },
      });
      if (!academicYear) {
        throw new NotFoundException('Năm học không tồn tại');
      }
    }

    if (createProjectDto.facultyDepartmentId) {
      const facultyDepartment = await manager.findOne(FacultyDepartmentEntity, {
        where: { id: createProjectDto.facultyDepartmentId },
      });
      if (!facultyDepartment) {
        throw new NotFoundException('Khoa/phòng ban không tồn tại');
      }
    }

    // Create and save project
    const project = manager.create(ProjectEntity, createProjectDto);
    return await manager.save(ProjectEntity, project);
  }

  async findAll(query: ProjectQueryDto) {
    const { page = 1, limit = 20, ...filters } = query;
    const skip = (page - 1) * limit;
    const [data, total] = await this.projectRepository.findAndCount({
      where: [
        {
          studentName: filters.search
            ? ILike(`%${filters.search}%`)
            : undefined,
          educationalSystemId: filters.educationalSystemId || undefined,
          projectBatch: filters.projectBatch || undefined,
          academicYearId: filters.academicYearId || undefined,
          facultyDepartmentId: filters.facultyDepartmentId || undefined,
          isPublished:
            filters.isPublished !== undefined ? filters.isPublished : false,
        },
        {
          studentCode: filters.search
            ? ILike(`%${filters.search}%`)
            : undefined,
          educationalSystemId: filters.educationalSystemId || undefined,
          projectBatch: filters.projectBatch || undefined,
          academicYearId: filters.academicYearId || undefined,
          facultyDepartmentId: filters.facultyDepartmentId || undefined,
          isPublished:
            filters.isPublished !== undefined ? filters.isPublished : false,
        },
        {
          topicName: filters.search ? ILike(`%${filters.search}%`) : undefined,
          educationalSystemId: filters.educationalSystemId || undefined,
          projectBatch: filters.projectBatch || undefined,
          academicYearId: filters.academicYearId || undefined,
          facultyDepartmentId: filters.facultyDepartmentId || undefined,
          isPublished:
            filters.isPublished !== undefined ? filters.isPublished : false,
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
        },
        secondLecturer: {
          id: true,
          fullName: true,
        },
        firstVisitingLecturer: {
          id: true,
          fullName: true,
        },
        secondVisitingLecturer: {
          id: true,
          fullName: true,
        },
      },
      skip,
      take: limit,
      order: {
        studentCode: 'ASC',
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

  async findOne(id: string): Promise<ProjectEntity> {
    const project = await this.projectRepository.findOne({
      where: { id },
      relations: {
        academicYear: true,
        facultyDepartment: true,
        firstLecturer: true,
        secondLecturer: true,
        firstVisitingLecturer: true,
        secondVisitingLecturer: true,
        educationalSystem: true,
      },
    });

    if (!project) {
      throw new NotFoundException('Không tìm thấy đồ án');
    }

    return project;
  }

  async update(
    id: string,
    updateProjectDto: UpdateProjectDto,
  ): Promise<ProjectEntity> {
    const project = await this.projectRepository.findOne({
      where: { id },
    });

    if (!project) {
      throw new NotFoundException(
        'Không tìm thấy đồ án hoặc đồ án đã được ban hành',
      );
    }

    // Validate relationships if IDs are provided
    const validationPromises: Promise<any>[] = [];

    if (
      updateProjectDto.academicYearId &&
      updateProjectDto.academicYearId !== project.academicYearId
    ) {
      validationPromises.push(
        this.academicYearRepository
          .findOne({ where: { id: updateProjectDto.academicYearId } })
          .then((year) => {
            if (!year) throw new NotFoundException('Năm học không tồn tại');
          }),
      );
    }

    if (
      updateProjectDto.facultyDepartmentId &&
      updateProjectDto.facultyDepartmentId !== project.facultyDepartmentId
    ) {
      validationPromises.push(
        this.facultyDepartmentRepository
          .findOne({ where: { id: updateProjectDto.facultyDepartmentId } })
          .then((department) => {
            if (!department)
              throw new NotFoundException('Khoa/phòng ban không tồn tại');
          }),
      );
    }

    if (
      updateProjectDto.educationalSystemId &&
      updateProjectDto.educationalSystemId !== project.educationalSystemId
    ) {
      validationPromises.push(
        this.educationalSystemRepository
          .findOne({ where: { id: updateProjectDto.educationalSystemId } })
          .then((educationalSystem) => {
            if (!educationalSystem)
              throw new NotFoundException('Hệ đào tạo không tồn tại');
          }),
      );
    }

    if (validationPromises.length > 0) {
      await Promise.all(validationPromises);
    }

    // Assign update data
    Object.assign(project, updateProjectDto);

    // Tự động lấy khoa từ GVHD 1 nếu đang cập nhật giảng viên chính
    if (
      (updateProjectDto.firstLecturerId !== undefined ||
        updateProjectDto.firstVisitingLecturerId !== undefined) &&
      updateProjectDto.facultyDepartmentId === undefined
    ) {
      let facultyDepartmentId: string | undefined | null;

      if (project.firstLecturerId) {
        const firstLecturer = await this.userRepository.findOne({
          where: { id: project.firstLecturerId },
          select: ['id', 'facultyDepartmentId'],
        });
        if (firstLecturer?.facultyDepartmentId) {
          facultyDepartmentId = firstLecturer.facultyDepartmentId;
        }
      } else if (project.firstVisitingLecturerId) {
        const firstVisitingLecturer =
          await this.visitingLecturerRepository.findOne({
            where: { id: project.firstVisitingLecturerId },
            select: ['id', 'facultyDepartmentId'],
          });
        if (firstVisitingLecturer?.facultyDepartmentId) {
          facultyDepartmentId = firstVisitingLecturer.facultyDepartmentId;
        }
      }

      if (facultyDepartmentId !== undefined) {
        project.facultyDepartmentId = facultyDepartmentId;
      }
    }

    return await this.projectRepository.save(project);
  }

  async updateNotes(
    id: string,
    updateNotesDto: { notes?: string },
  ): Promise<ProjectEntity> {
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
      const userMap = new Map(
        users.map((u) => [this.normalizeInstructorName(u.fullName), u]),
      );
      const visitingLecturerMap = new Map(
        visitingLecturers.map((v) => [
          this.normalizeInstructorName(v.fullName),
          v,
        ]),
      );

      // Process each row
      for (const [index, item] of uploadDto.data.entries()) {
        try {
          // Parse và gán giảng viên tự động
          const instructorInfo = this.assignInstructors(
            item.instructorName,
            userMap,
            visitingLecturerMap,
          );

          // Tự động lấy khoa từ GVHD 1 (giảng viên hướng dẫn chính)
          let facultyDepartmentId: string | null = null;
          if (uploadDto.facultyDepartmentId) {
            const facultyDepartment = await manager.findOne(
              FacultyDepartmentEntity,
              {
                where: { id: uploadDto.facultyDepartmentId },
              },
            );
            if (facultyDepartment) {
              facultyDepartmentId = facultyDepartment.id;
            }
          } else {
            if (instructorInfo.firstLecturerId) {
              const firstLecturer = users.find(
                (u) => u.id === instructorInfo.firstLecturerId,
              );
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

    return await this.dataSource.transaction(async (manager) => {
      // Lấy tất cả đồ án dự kiến theo filter
      const whereConditions: any = {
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

      // Kiểm tra xem có đồ án nào chưa có giảng viên hoặc chưa có khoa không
      const projectsNeedParsing = projects.filter(
        (p) =>
          !p.firstLecturerId &&
          !p.firstVisitingLecturerId &&
          !p.secondLecturerId &&
          !p.secondVisitingLecturerId,
      );

      const projectsNeedFaculty = projects.filter(
        (p) =>
          !p.facultyDepartmentId &&
          (p.firstLecturerId || p.firstVisitingLecturerId),
      );

      // Load danh sách giảng viên nếu cần
      let users: UserEntity[] = [];
      let visitingLecturers: VisitingLecturerEntity[] = [];
      let userMap: Map<string, UserEntity> | undefined;
      let visitingLecturerMap: Map<string, VisitingLecturerEntity> | undefined;

      if (projectsNeedParsing.length > 0 || projectsNeedFaculty.length > 0) {
        [users, visitingLecturers] = await Promise.all([
          manager.find(UserEntity, {
            select: ['id', 'fullName', 'facultyDepartmentId'],
          }),
          manager.find(VisitingLecturerEntity, {
            select: ['id', 'fullName', 'facultyDepartmentId'],
          }),
        ]);

        userMap = new Map(
          users.map((u) => [this.normalizeInstructorName(u.fullName), u]),
        );
        visitingLecturerMap = new Map(
          visitingLecturers.map((v) => [
            this.normalizeInstructorName(v.fullName),
            v,
          ]),
        );
      }

      // Xử lý từng đồ án
      const projectsToUpdate: ProjectEntity[] = [];

      for (const project of projects) {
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
            const instructorInfo = this.assignInstructors(
              project.instructorName,
              userMap,
              visitingLecturerMap,
            );

            project.firstLecturerId = instructorInfo.firstLecturerId;
            project.firstVisitingLecturerId =
              instructorInfo.firstVisitingLecturerId;
            project.isFirstVisitingLecturer =
              instructorInfo.isFirstVisitingLecturer;

            project.secondLecturerId = instructorInfo.secondLecturerId;
            project.secondVisitingLecturerId =
              instructorInfo.secondVisitingLecturerId;
            project.isSecondVisitingLecturer =
              instructorInfo.isSecondVisitingLecturer;
          }

          // Tự động lấy khoa từ GVHD 1 nếu chưa có khoa
          if (!project.facultyDepartmentId) {
            if (project.firstLecturerId) {
              const firstLecturer = users.find(
                (u) => u.id === project.firstLecturerId,
              );
              if (firstLecturer?.facultyDepartmentId) {
                project.facultyDepartmentId = firstLecturer.facultyDepartmentId;
              }
            } else if (project.firstVisitingLecturerId) {
              const firstVisitingLecturer = visitingLecturers.find(
                (v) => v.id === project.firstVisitingLecturerId,
              );
              if (firstVisitingLecturer?.facultyDepartmentId) {
                project.facultyDepartmentId =
                  firstVisitingLecturer.facultyDepartmentId;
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

  /**
   * Parse tên giảng viên từ chuỗi instructorName
   * Có thể có 1 hoặc 2 giảng viên, cách nhau bằng dấu ; hoặc ,
   * Loại bỏ (GVM), số thứ tự, học hàm/học vị (TS., GS.TS., PGS.TS., ThS., ...) trước khi trả về
   * Normalize tên (loại bỏ dấu thừa, khoảng trắng thừa)
   * Trả về chỉ tên đã chuẩn hóa để tìm trong cả giảng viên mời và cơ hữu
   */
  private parseInstructorNames(instructorName: string): Array<string> {
    if (!instructorName || instructorName.trim() === '') {
      return [];
    }

    // Split by ; or ,
    const parts = instructorName.split(/[;,+]/);
    const result: string[] = [];

    for (const part of parts) {
      const trimmed = part.trim();
      if (trimmed === '' || trimmed.toLowerCase() === 'giảng viên mời') {
        continue;
      }

      // Loại bỏ (GVM) nếu có
      let name = trimmed.endsWith('(GVM)')
        ? trimmed.substring(0, trimmed.length - 5).trim()
        : trimmed;

      // Loại bỏ số thứ tự ở đầu (VD: "1. ", "2. ", "10. ")
      name = this.removeNumberPrefix(name);

      // Loại bỏ học hàm/học vị
      name = this.removeAcademicTitles(name);

      // Normalize tên (loại bỏ dấu thừa)
      name = this.normalizeInstructorName(name);

      if (name) {
        result.push(name);
      }
    }

    return result;
  }

  /**
   * Loại bỏ số thứ tự ở đầu tên
   * VD: "1. Nguyễn Văn A" => "Nguyễn Văn A"
   *     "10. Trần Thị B" => "Trần Thị B"
   *     "1) Lê Văn C" => "Lê Văn C"
   */
  private removeNumberPrefix(name: string): string {
    if (!name) return name;

    // Pattern: số (có thể nhiều chữ số) + dấu chấm hoặc dấu ngoặc đóng + khoảng trắng (tùy chọn)
    const numberPrefixPattern = /^\d+[.)]\s*/;

    return name.replace(numberPrefixPattern, '').trim();
  }

  /**
   * Loại bỏ học hàm/học vị khỏi tên giảng viên
   */
  private removeAcademicTitles(name: string): string {
    if (!name) return name;

    const titlePattern =
      /^(GS\.TS\.|PGS\.TS\.|GS\.|PGS\.|TS\.|ThS\.|CN\.|KS\.|BS\.|BSCKII\.|BSCKI\.|Ths\.|Ts\.|Gs\.|Pgs\.)\s*/i;

    let cleanedName = name;
    let previousName = '';

    while (cleanedName !== previousName) {
      previousName = cleanedName;
      cleanedName = cleanedName.replace(titlePattern, '').trim();
    }

    return cleanedName;
  }

  /**
   * Normalize tên giảng viên: loại bỏ dấu thừa, khoảng trắng thừa
   */
  private normalizeInstructorName(name: string): string {
    if (!name) return name;

    let normalized = name.trim().replace(/^[,.\s]+|[,.\s]+$/g, '');
    normalized = normalized.replace(/\s+/g, ' ');

    return normalized;
  }

  /**
   * Tìm giảng viên với tên có thể viết tắt
   * Tìm trong CẢ giảng viên mời VÀ giảng viên cơ hữu
   * Ưu tiên tìm trong giảng viên mời trước
   */
  private findInstructorByName(
    name: string,
    userMap: Map<string, UserEntity>,
    visitingLecturerMap: Map<string, VisitingLecturerEntity>,
  ): {
    user?: UserEntity;
    visitingLecturer?: VisitingLecturerEntity;
    isVisiting: boolean;
  } {
    const normalizedSearchName = this.normalizeInstructorName(name);

    // 1. Thử tìm trong giảng viên mời trước (exact match)
    const visitingExactMatch = visitingLecturerMap.get(normalizedSearchName);
    if (visitingExactMatch) {
      return { visitingLecturer: visitingExactMatch, isVisiting: true };
    }

    // 2. Thử tìm trong giảng viên cơ hữu (exact match)
    const userExactMatch = userMap.get(normalizedSearchName);
    if (userExactMatch) {
      return { user: userExactMatch, isVisiting: false };
    }

    // 3. Thử tìm với pattern viết tắt trong giảng viên mời
    for (const [normalizedFullName, entity] of visitingLecturerMap.entries()) {
      if (
        this.isNameMatch(normalizedSearchName, normalizedFullName) ||
        this.isNameMatch(normalizedFullName, normalizedSearchName)
      ) {
        return { visitingLecturer: entity, isVisiting: true };
      }
    }

    // 4. Thử tìm với pattern viết tắt trong giảng viên cơ hữu
    for (const [normalizedFullName, entity] of userMap.entries()) {
      if (
        this.isNameMatch(normalizedSearchName, normalizedFullName) ||
        this.isNameMatch(normalizedFullName, normalizedSearchName)
      ) {
        return { user: entity, isVisiting: false };
      }
    }

    // Không tìm thấy
    return { isVisiting: false };
  }

  /**
   * Kiểm tra xem 2 tên có match không (xử lý viết tắt)
   */
  private isNameMatch(abbreviatedName: string, fullName: string): boolean {
    const abbr = abbreviatedName.toLowerCase().trim();
    const full = fullName.toLowerCase().trim();

    if (abbr === full) return true;

    let abbrParts: string[];
    if (abbr.includes('.')) {
      const normalized = abbr
        .replace(/\.\s*/g, '.')
        .replace(/\./g, ' ')
        .replace(/\s+/g, ' ');
      abbrParts = normalized.split(/\s+/).filter((p) => p.length > 0);
    } else {
      abbrParts = abbr.split(/\s+/);
    }

    const fullParts = full.split(/\s+/);

    if (abbrParts.length !== fullParts.length) return false;

    for (let i = 0; i < abbrParts.length; i++) {
      const abbrWord = abbrParts[i].toLowerCase();
      const fullWord = fullParts[i].toLowerCase();

      if (abbrWord.length === 1) {
        if (fullWord[0] !== abbrWord[0]) {
          return false;
        }
      } else {
        if (abbrWord !== fullWord) {
          return false;
        }
      }
    }

    return true;
  }

  /**
   * Gán giảng viên vào first và second
   * Cho phép tối đa 2 giảng viên
   * Tìm trong CẢ giảng viên mời VÀ giảng viên cơ hữu
   */
  private assignInstructors(
    instructorName: string | undefined,
    userMap: Map<string, UserEntity>,
    visitingLecturerMap: Map<string, VisitingLecturerEntity>,
  ): {
    firstLecturerId: string | null;
    firstVisitingLecturerId: string | null;
    isFirstVisitingLecturer: boolean;
    secondLecturerId: string | null;
    secondVisitingLecturerId: string | null;
    isSecondVisitingLecturer: boolean;
  } {
    const result = {
      firstLecturerId: null as string | null,
      firstVisitingLecturerId: null as string | null,
      isFirstVisitingLecturer: false,
      secondLecturerId: null as string | null,
      secondVisitingLecturerId: null as string | null,
      isSecondVisitingLecturer: false,
    };

    // Trường hợp đặc biệt: "Giảng viên mời"
    if (
      instructorName &&
      instructorName.trim().toLowerCase() === 'giảng viên mời'
    ) {
      result.isFirstVisitingLecturer = true;
      result.isSecondVisitingLecturer = true;
      return result;
    }

    if (!instructorName || instructorName.trim() === '') {
      return result;
    }

    const instructorNames = this.parseInstructorNames(instructorName);

    // Assign first instructor
    if (instructorNames.length > 0) {
      const firstName = instructorNames[0];
      const found = this.findInstructorByName(
        firstName,
        userMap,
        visitingLecturerMap,
      );

      if (found.isVisiting && found.visitingLecturer) {
        result.firstVisitingLecturerId = found.visitingLecturer.id;
        result.isFirstVisitingLecturer = true;
      } else if (!found.isVisiting && found.user) {
        result.firstLecturerId = found.user.id;
        result.isFirstVisitingLecturer = false;
      }
    }

    // Assign second instructor
    if (instructorNames.length > 1) {
      const secondName = instructorNames[1];
      const found = this.findInstructorByName(
        secondName,
        userMap,
        visitingLecturerMap,
      );

      if (found.isVisiting && found.visitingLecturer) {
        result.secondVisitingLecturerId = found.visitingLecturer.id;
        result.isSecondVisitingLecturer = true;
      } else if (!found.isVisiting && found.user) {
        result.secondLecturerId = found.user.id;
        result.isSecondVisitingLecturer = false;
      }
    }

    return result;
  }

  // ============ APPROVAL WORKFLOW METHODS ============

  /**
   * Khoa duyệt đồ án
   * Có thể duyệt bất cứ lúc nào
   */
  async facultyApprove(
    id: string,
    approvalDto: ApprovalActionProjectDto,
  ): Promise<{ message: string; id: string }> {
    try {
      const project = await this.projectRepository.findOne({
        where: { id, isPublished: true },
      });

      if (!project) {
        throw new NotFoundException(
          'Không tìm thấy đồ án hoặc đồ án chưa được ban hành',
        );
      }

      if (project.officeApproved) {
        throw new BadRequestException('Đồ án đã được văn phòng duyệt trước đó');
      }

      // Khoa có thể duyệt bất cứ lúc nào
      project.facultyApproved = true;

      await this.projectRepository.save(project);

      this.logger.log(`Khoa đã duyệt đồ án ${id}`);
      return { message: 'Khoa đã duyệt đồ án thành công', id };
    } catch (error) {
      if (
        error instanceof NotFoundException ||
        error instanceof BadRequestException
      ) {
        throw error;
      }
      this.logger.error('Lỗi khi khoa duyệt đồ án', error);
      throw new BadRequestException('Không thể thực hiện duyệt');
    }
  }

  /**
   * Đào tạo duyệt đồ án
   * Phải sau khi khoa đã duyệt
   */
  async trainingApprove(
    id: string,
    approvalDto: ApprovalActionProjectDto,
  ): Promise<{ message: string; id: string }> {
    try {
      const project = await this.projectRepository.findOne({
        where: { id, isPublished: true },
      });

      if (!project) {
        throw new NotFoundException(
          'Không tìm thấy đồ án hoặc đồ án chưa được ban hành',
        );
      }

      if (project.officeApproved) {
        throw new BadRequestException('Đồ án đã được văn phòng duyệt trước đó');
      }

      // Chỉ được duyệt khi khoa đã duyệt
      if (!project.facultyApproved) {
        throw new BadRequestException(
          'Chỉ có thể duyệt khi khoa đã duyệt trước đó',
        );
      }

      project.trainingApproved = true;

      await this.projectRepository.save(project);

      this.logger.log(`Đào tạo đã duyệt đồ án ${id}`);
      return { message: 'Đào tạo đã duyệt đồ án thành công', id };
    } catch (error) {
      if (
        error instanceof NotFoundException ||
        error instanceof BadRequestException
      ) {
        throw error;
      }
      this.logger.error('Lỗi khi đào tạo duyệt đồ án', error);
      throw new BadRequestException('Không thể thực hiện duyệt');
    }
  }

  /**
   * Đào tạo bỏ duyệt của Khoa
   * Reset cả trạng thái duyệt của Đào tạo
   */
  async trainingRejectFaculty(
    id: string,
    rejectionDto: RejectionActionProjectDto,
  ): Promise<{ message: string; id: string }> {
    try {
      const project = await this.projectRepository.findOne({
        where: { id, isPublished: true },
      });

      if (!project) {
        throw new NotFoundException(
          'Không tìm thấy đồ án hoặc đồ án chưa được ban hành',
        );
      }

      if (project.officeApproved) {
        throw new BadRequestException(
          'Không thể bỏ duyệt vì đồ án đã được văn phòng duyệt trước đó',
        );
      }

      // Chỉ có thể bỏ duyệt khi Khoa đã được duyệt
      if (!project.facultyApproved) {
        throw new BadRequestException(
          'Không thể bỏ duyệt vì Khoa chưa được duyệt',
        );
      }

      // Đào tạo bỏ duyệt của Khoa
      project.facultyApproved = false;
      // Khi bỏ duyệt Khoa thì reset tất cả các cấp sau
      project.trainingApproved = false;
      project.officeApproved = false;

      // Update notes with rejection reason
      project.notes = rejectionDto.notes;

      await this.projectRepository.save(project);

      this.logger.log(`Đào tạo đã bỏ duyệt Khoa cho đồ án ${id}`);
      return { message: 'Đào tạo đã bỏ duyệt Khoa', id };
    } catch (error) {
      if (
        error instanceof NotFoundException ||
        error instanceof BadRequestException
      ) {
        throw error;
      }
      this.logger.error('Lỗi khi đào tạo bỏ duyệt Khoa', error);
      throw new BadRequestException('Không thể thực hiện bỏ duyệt');
    }
  }

  /**
   * Văn phòng duyệt hàng loạt đồ án
   * Duyệt tất cả đồ án đã được đào tạo duyệt theo filter
   */
  async officeApprove(dto: ProjectBatchApprovalDto): Promise<{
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
        isPublished: true,
        facultyApproved: true,
        trainingApproved: true,
        officeApproved: false, // Chỉ duyệt những đồ án chưa được văn phòng duyệt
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

      try {
        // Cập nhật tất cả đồ án (batch update)
        projects.forEach((project) => {
          project.officeApproved = true;
        });

        // Batch save tất cả đồ án
        await manager.save(ProjectEntity, projects);
        results.success = projects.length;
      } catch (error: any) {
        // Nếu batch update fail, fallback về save từng cái
        for (const project of projects) {
          try {
            project.officeApproved = true;

            await manager.save(ProjectEntity, project);
            results.success++;
          } catch (itemError: any) {
            results.failed++;
            results.errors.push({
              projectId: project.id,
              studentName: project.studentName,
              error: itemError.message,
            });
          }
        }
      }

      return results;
    });
  }

  /**
   * Văn phòng bỏ duyệt của Đào tạo
   * Reset cả trạng thái duyệt của Văn phòng
   */
  async officeRejectTraining(
    id: string,
    rejectionDto: RejectionActionProjectDto,
  ): Promise<{ message: string; id: string }> {
    try {
      const project = await this.projectRepository.findOne({
        where: { id, isPublished: true },
      });

      if (!project) {
        throw new NotFoundException(
          'Không tìm thấy đồ án hoặc đồ án chưa được ban hành',
        );
      }

      // Chỉ có thể bỏ duyệt khi Đào tạo đã được duyệt
      if (!project.trainingApproved) {
        throw new BadRequestException(
          'Không thể bỏ duyệt vì Đào tạo chưa được duyệt',
        );
      }

      // Văn phòng bỏ duyệt của Đào tạo
      project.trainingApproved = false;
      // Khi bỏ duyệt Đào tạo thì cũng reset duyệt của Văn phòng
      project.officeApproved = false;

      // Update notes with rejection reason
      project.notes = rejectionDto.notes;

      await this.projectRepository.save(project);

      this.logger.log(`Văn phòng đã bỏ duyệt Đào tạo cho đồ án ${id}`);
      return { message: 'Văn phòng đã bỏ duyệt Đào tạo', id };
    } catch (error) {
      if (
        error instanceof NotFoundException ||
        error instanceof BadRequestException
      ) {
        throw error;
      }
      this.logger.error('Lỗi khi văn phòng bỏ duyệt Đào tạo', error);
      throw new BadRequestException('Không thể thực hiện bỏ duyệt');
    }
  }

  // ============ STATISTICS METHODS ============

  /**
   * Thống kê đồ án theo giảng viên mời (có phân trang)
   * CHỈ thống kê giảng viên mời
   */
  async getProjectStatsByInstructor(
    queryDto: QueryProjectStatsWithPaginationDto,
  ) {
    try {
      const { page = 1, limit = 10, search, ...filters } = queryDto;
      const skip = (page - 1) * limit;

      // Chỉ query giảng viên mời
      const visitingQuery = this.visitingLecturerRepository
        .createQueryBuilder('visiting')
        .leftJoinAndSelect('visiting.facultyDepartment', 'facultyDepartment');

      // Apply base filters for visiting lecturers
      if (search) {
        visitingQuery.andWhere('visiting.full_name ILIKE :search', {
          search: `%${search}%`,
        });
      }
      if (filters.instructorId) {
        visitingQuery.andWhere('visiting.id = :instructorId', {
          instructorId: filters.instructorId,
        });
      }
      if (filters.facultyDepartmentId) {
        visitingQuery.andWhere(
          'visiting.faculty_department_id = :facultyDepartmentId',
          {
            facultyDepartmentId: filters.facultyDepartmentId,
          },
        );
      }

      // Build WHERE conditions cho projects
      const whereParams: any = {};
      const filterConditions: string[] = [];

      if (filters.academicYearId) {
        filterConditions.push('academic_year_id = :academicYearId');
        whereParams.academicYearId = filters.academicYearId;
      }
      if (filters.projectBatch) {
        filterConditions.push('project_batch = :projectBatch');
        whereParams.projectBatch = filters.projectBatch;
      }
      if (filters.educationalSystemId) {
        filterConditions.push('educational_system_id = :educationalSystemId');
        whereParams.educationalSystemId = filters.educationalSystemId;
      }

      const filterWhereClause =
        filterConditions.length > 0 ? filterConditions.join(' AND ') : '1=1';

      // Filter visiting lecturers that have at least 1 project matching filter
      visitingQuery.andWhere(
        `(EXISTS (
          SELECT 1 FROM tbl_projects p1 
          WHERE p1.first_visiting_lecturer_id = visiting.id 
          AND ${filterWhereClause.replace(/(\w+) =/g, 'p1.$1 =')}
        ) OR EXISTS (
          SELECT 1 FROM tbl_projects p2 
          WHERE p2.second_visiting_lecturer_id = visiting.id 
          AND ${filterWhereClause.replace(/(\w+) =/g, 'p2.$1 =')}
        ))`,
        whereParams,
      );

      // Count total visiting lecturers
      const totalInstructors = await visitingQuery.getCount();

      // Get paginated results
      const visitingLecturers = await visitingQuery
        .skip(skip)
        .take(limit)
        .getMany();

      // Collect visiting lecturer IDs
      const visitingIds = visitingLecturers.map((v) => v.id);

      // Query projects for these visiting lecturers
      const projectsQuery = this.projectRepository
        .createQueryBuilder('project')
        .leftJoinAndSelect('project.educationalSystem', 'educationalSystem')
        .leftJoinAndSelect('project.academicYear', 'academicYear')
        .where(filterWhereClause);

      if (visitingIds.length > 0) {
        projectsQuery.andWhere(
          `(project.first_visiting_lecturer_id IN (:...visitingIds) OR project.second_visiting_lecturer_id IN (:...visitingIds))`,
          { visitingIds },
        );
      }

      projectsQuery.setParameters(whereParams);
      const projects = await projectsQuery.getMany();

      // Build WHERE conditions cho tổng cả năm (chỉ filter theo academicYearId)
      const yearWhereParams: any = {};

      // For projects (có is_published)
      const yearProjectFilterConditions: string[] = [];
      if (filters.academicYearId) {
        yearProjectFilterConditions.push('academic_year_id = :academicYearId');
        yearWhereParams.academicYearId = filters.academicYearId;
      }
      const yearProjectFilterWhereClause =
        yearProjectFilterConditions.join(' AND ');

      // For standards (không có is_published)
      const yearStandardFilterConditions: string[] = [];
      if (filters.academicYearId) {
        yearStandardFilterConditions.push('academic_year_id = :academicYearId');
      }
      const yearStandardFilterWhereClause =
        yearStandardFilterConditions.length > 0
          ? yearStandardFilterConditions.join(' AND ')
          : '1=1';

      // Query all projects cho tổng cả năm (không có projectBatch filter)
      const yearProjectsQuery = this.projectRepository
        .createQueryBuilder('project')
        .leftJoinAndSelect('project.educationalSystem', 'educationalSystem')
        .where(yearProjectFilterWhereClause);

      if (visitingIds.length > 0) {
        yearProjectsQuery.andWhere(
          `(project.first_visiting_lecturer_id IN (:...visitingIds) OR project.second_visiting_lecturer_id IN (:...visitingIds))`,
          { visitingIds },
        );
      }

      yearProjectsQuery.setParameters(yearWhereParams);
      const yearProjects = await yearProjectsQuery.getMany();

      // Query standards cho tổng cả năm
      const standardsQuery = this.dataSource
        .getRepository(StandardEntity)
        .createQueryBuilder('standard')
        .leftJoinAndSelect('standard.educationalSystem', 'educationalSystem')
        .where(yearStandardFilterWhereClause);

      if (visitingIds.length > 0) {
        standardsQuery.andWhere(
          `(standard.first_visiting_lecturer_id IN (:...visitingIds) OR standard.second_visiting_lecturer_id IN (:...visitingIds))`,
          { visitingIds },
        );
      }

      standardsQuery.setParameters(yearWhereParams);
      const standards = await standardsQuery.getMany();

      // Map projects to visiting lecturers and calculate totals
      const instructorMap = new Map<
        string,
        {
          data: VisitingLecturerEntity;
          projects: ProjectEntity[];
          totalStandardHours: number;
          totalStandardHoursInYear: number;
        }
      >();

      // Initialize map with visiting lecturers
      visitingLecturers.forEach((visiting) => {
        instructorMap.set(visiting.id, {
          data: visiting,
          projects: [],
          totalStandardHours: 0,
          totalStandardHoursInYear: 0,
        });
      });

      // Assign projects to visiting lecturers (for current filter)
      projects.forEach((project) => {
        // Calculate standard hours for this project based on educational system
        // Cao học: 35 tiết, Đại học: 25 tiết
        // If 2 instructors: 60/40 split (first: 60%, second: 40%)
        const baseHours = this.getProjectStandardHours(
          project.educationalSystem,
        );

        // Check if this project has 2 instructors (any combination)
        const hasSecondInstructor =
          (project.firstLecturerId || project.firstVisitingLecturerId) &&
          (project.secondLecturerId || project.secondVisitingLecturerId);

        // Calculate hours with proper rounding to ensure total = baseHours
        let firstHours = baseHours;
        let secondHours = 0;

        if (hasSecondInstructor) {
          // GVHD 1: 60%, GVHD 2: 40%
          // Làm tròn đảm bảo tổng vẫn đúng
          firstHours = Math.round(baseHours * 0.6);
          secondHours = baseHours - firstHours; // Đảm bảo tổng = baseHours
        }

        // Check first visiting lecturer
        if (
          project.firstVisitingLecturerId &&
          instructorMap.has(project.firstVisitingLecturerId)
        ) {
          const instructor = instructorMap.get(
            project.firstVisitingLecturerId,
          )!;
          instructor.projects.push(project);
          instructor.totalStandardHours += firstHours;
        }

        // Check second visiting lecturer
        if (
          project.secondVisitingLecturerId &&
          instructorMap.has(project.secondVisitingLecturerId)
        ) {
          const instructor = instructorMap.get(
            project.secondVisitingLecturerId,
          )!;
          instructor.projects.push(project);
          instructor.totalStandardHours += secondHours;
        }
      });

      // Calculate totalStandardHoursInYear from yearProjects and standards
      yearProjects.forEach((project) => {
        const baseHours = this.getProjectStandardHours(
          project.educationalSystem,
        );
        const hasSecondInstructor =
          (project.firstLecturerId || project.firstVisitingLecturerId) &&
          (project.secondLecturerId || project.secondVisitingLecturerId);

        let firstHours = baseHours;
        let secondHours = 0;

        if (hasSecondInstructor) {
          firstHours = Math.round(baseHours * 0.6);
          secondHours = baseHours - firstHours;
        }

        if (
          project.firstVisitingLecturerId &&
          instructorMap.has(project.firstVisitingLecturerId)
        ) {
          instructorMap.get(
            project.firstVisitingLecturerId,
          )!.totalStandardHoursInYear += firstHours;
        }

        if (
          project.secondVisitingLecturerId &&
          instructorMap.has(project.secondVisitingLecturerId)
        ) {
          instructorMap.get(
            project.secondVisitingLecturerId,
          )!.totalStandardHoursInYear += secondHours;
        }
      });

      // Add standards hours to totalStandardHoursInYear
      standards.forEach((standard) => {
        const standardHours = parseFloat(standard.standardHours as any) || 0;

        if (
          standard.firstVisitingLecturerId &&
          instructorMap.has(standard.firstVisitingLecturerId)
        ) {
          instructorMap.get(
            standard.firstVisitingLecturerId,
          )!.totalStandardHoursInYear += standardHours;
        }

        if (
          standard.secondVisitingLecturerId &&
          instructorMap.has(standard.secondVisitingLecturerId)
        ) {
          instructorMap.get(
            standard.secondVisitingLecturerId,
          )!.totalStandardHoursInYear += standardHours;
        }
      });

      // Format response data
      const data = Array.from(instructorMap.values()).map((instructor) => ({
        id: instructor.data.id,
        fullName: instructor.data.fullName,
        code: instructor.data.code,
        isAcademyApproved: instructor.data.academyApproved,
        facultyDepartment: instructor.data.facultyDepartment
          ? {
              id: instructor.data.facultyDepartment.id,
              name: instructor.data.facultyDepartment.name,
              code: instructor.data.facultyDepartment.code,
            }
          : null,
        projects: instructor.projects.map((p) => {
          const baseHours = this.getProjectStandardHours(p.educationalSystem);
          const hasSecondInstructor =
            (p.firstLecturerId || p.firstVisitingLecturerId) &&
            (p.secondLecturerId || p.secondVisitingLecturerId);

          // Calculate this lecturer's hours for this project
          let thisLecturerHours = baseHours;
          if (hasSecondInstructor) {
            const firstHours = Math.round(baseHours * 0.6);
            const secondHours = baseHours - firstHours;

            // Determine if this lecturer is first or second
            const isFirst = p.firstVisitingLecturerId === instructor.data.id;
            thisLecturerHours = isFirst ? firstHours : secondHours;
          }

          return {
            id: p.id,
            studentName: p.studentName,
            studentCode: p.studentCode,
            topicName: p.topicName,
            projectBatch: p.projectBatch,
            startDate: p.startDate,
            endDate: p.endDate,
            academicYear: p.academicYear
              ? {
                  id: p.academicYear.id,
                  yearCode: p.academicYear.yearCode,
                }
              : null,
            educationalSystem: p.educationalSystem
              ? {
                  id: p.educationalSystem.id,
                  educationLevels: p.educationalSystem.educationLevels,
                  tuitions: p.educationalSystem.tuitions,
                }
              : null,
            standardHours: baseHours,
            lecturerStandardHours: thisLecturerHours,
            isFirstInstructor: p.firstVisitingLecturerId === instructor.data.id,
          };
        }),
        totalStandardHours: instructor.totalStandardHours,
        totalStandardHoursInYear: instructor.totalStandardHoursInYear,
      }));

      // Sort by totalStandardHoursInYear descending
      data.sort(
        (a, b) => b.totalStandardHoursInYear - a.totalStandardHoursInYear,
      );

      return {
        data,
        meta: {
          total: totalInstructors,
          page,
          limit,
          totalPages: Math.ceil(totalInstructors / limit),
        },
      };
    } catch (error) {
      this.logger.error('Lỗi khi lấy thống kê đồ án theo giảng viên', error);
      throw new BadRequestException(
        'Lỗi không xác định khi lấy thống kê đồ án theo giảng viên',
      );
    }
  }

  /**
   * Lấy số tiết quy chuẩn theo hệ đào tạo
   * Đồ án Cao học: 35 tiết
   * Đồ án Đại học: 25 tiết
   * Mặc định: 25 tiết
   */
  private getProjectStandardHours(
    educationalSystem?: EducationalSystemEntity | null,
  ): number {
    if (!educationalSystem) {
      return 25; // Default to Đại học
    }

    const level = educationalSystem.educationLevels;
    const tuitions = educationalSystem.tuitions;

    // Đồ án Cao học: 35 tiết
    if (
      level === EducationLevels.Project &&
      tuitions === Tuitions.GraduateSchool
    ) {
      return 35;
    }

    // Tất cả các trường hợp khác (bao gồm Đồ án Đại học): 25 tiết
    return 25;
  }

  // ============ CONTRACT NUMBER METHODS ============

  async getExpectedProjectContract(queryDto: ExpectedProjectContractDto) {
    try {
      const { page = 1, limit = 10, search, ...filters } = queryDto;
      const skip = (page - 1) * limit;

      // Build base query
      const baseQuery = this.visitingLecturerRepository
        .createQueryBuilder('lecturer')
        .leftJoinAndSelect('lecturer.facultyDepartment', 'facultyDepartment');

      // Apply base filters
      if (search) {
        baseQuery.andWhere('lecturer.full_name ILIKE :search', {
          search: `%${search}%`,
        });
      }
      if (filters.visitingLecturerId) {
        baseQuery.andWhere('lecturer.id = :visitingLecturerId', {
          visitingLecturerId: filters.visitingLecturerId,
        });
      }
      if (filters.facultyDepartmentId) {
        baseQuery.andWhere(
          'lecturer.faculty_department_id = :facultyDepartmentId',
          {
            facultyDepartmentId: filters.facultyDepartmentId,
          },
        );
      }

      // Build WHERE conditions cho projects (sử dụng tên column database)
      const whereParams: any = {};
      const filterConditions: string[] = [];

      if (filters.academicYearId) {
        filterConditions.push('academic_year_id = :academicYearId');
        whereParams.academicYearId = filters.academicYearId;
      }
      if (filters.projectBatch) {
        filterConditions.push('project_batch = :projectBatch');
        whereParams.projectBatch = filters.projectBatch;
      }
      if (filters.educationalSystemId) {
        filterConditions.push('educational_system_id = :educationalSystemId');
        whereParams.educationalSystemId = filters.educationalSystemId;
      }
      // Only get published projects
      filterConditions.push('is_published = true');

      const filterWhereClause =
        filterConditions.length > 0
          ? `AND ${filterConditions.join(' AND ')}`
          : '';

      // Build WHERE cho year total (không có projectBatch)
      const yearFilterConditions: string[] = ['is_published = true'];
      if (filters.academicYearId) {
        yearFilterConditions.push('academic_year_id = :academicYearId');
      }
      if (filters.educationalSystemId) {
        yearFilterConditions.push(
          'educational_system_id = :educationalSystemId',
        );
      }
      const yearFilterWhereClause =
        yearFilterConditions.length > 0
          ? `AND ${yearFilterConditions.join(' AND ')}`
          : '';

      // Điều kiện lecturer phải có ít nhất 1 project match filter
      baseQuery.andWhere(
        `(EXISTS (
          SELECT 1 FROM tbl_projects p1 
          WHERE p1.first_visiting_lecturer_id = lecturer.id 
          AND p1.is_first_visiting_lecturer = true
          ${filterWhereClause.replace(/(\w+) =/g, 'p1.$1 =')}
        ) OR EXISTS (
          SELECT 1 FROM tbl_projects p2 
          WHERE p2.second_visiting_lecturer_id = lecturer.id 
          AND p2.is_second_visiting_lecturer = true
          ${filterWhereClause.replace(/(\w+) =/g, 'p2.$1 =')}
        ))`,
        whereParams,
      );

      // Subquery để tính tổng số tiết theo filter
      // First lecturer: 60% nếu có second lecturer (visiting hoặc chính thức), 100% nếu không
      // Second lecturer: 40%
      const totalStandardHoursSubquery = `(
        COALESCE((
          SELECT SUM(
            CASE 
              WHEN es1.tuitions = '${Tuitions.GraduateSchool}' THEN
                CASE 
                  WHEN (p1.second_visiting_lecturer_id IS NOT NULL OR p1.second_lecturer_id IS NOT NULL) 
                  THEN 35 * 0.6
                  ELSE 35
                END
              ELSE
                CASE 
                  WHEN (p1.second_visiting_lecturer_id IS NOT NULL OR p1.second_lecturer_id IS NOT NULL) 
                  THEN 25 * 0.6
                  ELSE 25
                END
            END
          )
          FROM tbl_projects p1
          LEFT JOIN tbl_educational_systems es1 ON es1.id = p1.educational_system_id
          WHERE p1.first_visiting_lecturer_id = lecturer.id
          AND p1.is_first_visiting_lecturer = true
          ${filterWhereClause.replace(/(\w+) =/g, 'p1.$1 =')}
        ), 0) +
        COALESCE((
          SELECT SUM(
            CASE 
              WHEN es2.tuitions = '${Tuitions.GraduateSchool}' THEN 35 * 0.4
              ELSE 25 * 0.4
            END
          )
          FROM tbl_projects p2
          LEFT JOIN tbl_educational_systems es2 ON es2.id = p2.educational_system_id
          WHERE p2.second_visiting_lecturer_id = lecturer.id
          AND p2.is_second_visiting_lecturer = true
          ${filterWhereClause.replace(/(\w+) =/g, 'p2.$1 =')}
        ), 0)
      )`;

      // Subquery để tính tổng số tiết cả năm
      const totalStandardHoursInYearSubquery = `(
        COALESCE((
          SELECT SUM(
            CASE 
              WHEN es1.tuitions = '${Tuitions.GraduateSchool}' THEN
                CASE 
                  WHEN (p1.second_visiting_lecturer_id IS NOT NULL OR p1.second_lecturer_id IS NOT NULL) 
                  THEN 35 * 0.6
                  ELSE 35
                END
              ELSE
                CASE 
                  WHEN (p1.second_visiting_lecturer_id IS NOT NULL OR p1.second_lecturer_id IS NOT NULL) 
                  THEN 25 * 0.6
                  ELSE 25
                END
            END
          )
          FROM tbl_projects p1
          LEFT JOIN tbl_educational_systems es1 ON es1.id = p1.educational_system_id
          WHERE p1.first_visiting_lecturer_id = lecturer.id
          AND p1.is_first_visiting_lecturer = true
          ${yearFilterWhereClause.replace(/(\w+) =/g, 'p1.$1 =')}
        ), 0) +
        COALESCE((
          SELECT SUM(
            CASE 
              WHEN es2.tuitions = '${Tuitions.GraduateSchool}' THEN 35 * 0.4
              ELSE 25 * 0.4
            END
          )
          FROM tbl_projects p2
          LEFT JOIN tbl_educational_systems es2 ON es2.id = p2.educational_system_id
          WHERE p2.second_visiting_lecturer_id = lecturer.id
          AND p2.is_second_visiting_lecturer = true
          ${yearFilterWhereClause.replace(/(\w+) =/g, 'p2.$1 =')}
        ), 0)
      )`;

      const totalStandardHoursQuery = baseQuery.clone();

      // Add calculated fields
      baseQuery
        .addSelect(totalStandardHoursSubquery, 'total_standard_hours')
        .addSelect(
          totalStandardHoursInYearSubquery,
          'total_standard_hours_in_year',
        )
        .orderBy('total_standard_hours_in_year', 'DESC');

      // Clone query để count
      const countQuery = baseQuery.clone();
      const totalLecturers = await countQuery.getCount();

      // Get paginated IDs
      const paginatedResults = await baseQuery
        .skip(skip)
        .take(limit)
        .getRawAndEntities();

      if (paginatedResults.entities.length === 0) {
        return {
          data: [],
          meta: {
            total: 0,
            page,
            limit,
            totalPages: 0,
            totalStandardHoursAllLecturers: 0,
          },
        };
      }

      const allLecturersRaw = await totalStandardHoursQuery
        .select(totalStandardHoursSubquery, 'total_standard_hours')
        .getRawMany();

      const totalStandardHoursAllLecturers = allLecturersRaw.reduce(
        (sum, row) => sum + (Number(row.total_standard_hours) || 0),
        0,
      );

      const lecturerIds = paginatedResults.entities.map((l) => l.id);

      // Query để lấy chi tiết projects với LEFT JOIN và WHERE
      const firstProjectsCondition =
        filterConditions.length > 0
          ? filterConditions
              .map((c) =>
                c
                  .replace('academic_year_id', 'firstProjects.academicYearId')
                  .replace('project_batch', 'firstProjects.projectBatch')
                  .replace(
                    'educational_system_id',
                    'firstProjects.educationalSystemId',
                  )
                  .replace('is_published', 'firstProjects.isPublished')
                  .replace(':academicYearId', ':academicYearId')
                  .replace(':projectBatch', ':projectBatch')
                  .replace(':educationalSystemId', ':educationalSystemId'),
              )
              .join(' AND ') +
            ' AND firstProjects.isFirstVisitingLecturer = true'
          : 'firstProjects.isFirstVisitingLecturer = true';

      const secondProjectsCondition =
        filterConditions.length > 0
          ? filterConditions
              .map((c) =>
                c
                  .replace('academic_year_id', 'secondProjects.academicYearId')
                  .replace('project_batch', 'secondProjects.projectBatch')
                  .replace(
                    'educational_system_id',
                    'secondProjects.educationalSystemId',
                  )
                  .replace('is_published', 'secondProjects.isPublished')
                  .replace(':academicYearId', ':academicYearId')
                  .replace(':projectBatch', ':projectBatch')
                  .replace(':educationalSystemId', ':educationalSystemId'),
              )
              .join(' AND ') +
            ' AND secondProjects.isSecondVisitingLecturer = true'
          : 'secondProjects.isSecondVisitingLecturer = true';

      const lecturersWithProjects = await this.visitingLecturerRepository
        .createQueryBuilder('lecturer')
        .leftJoinAndSelect('lecturer.facultyDepartment', 'facultyDepartment')
        .leftJoinAndSelect(
          'lecturer.firstVisitingProjects',
          'firstProjects',
          firstProjectsCondition,
        )
        .leftJoinAndSelect(
          'firstProjects.educationalSystem',
          'firstEducationalSystem',
        )
        .leftJoinAndSelect('firstProjects.academicYear', 'firstAcademicYear')
        .leftJoinAndSelect(
          'lecturer.secondVisitingProjects',
          'secondProjects',
          secondProjectsCondition,
        )
        .leftJoinAndSelect(
          'secondProjects.educationalSystem',
          'secondEducationalSystem',
        )
        .leftJoinAndSelect('secondProjects.academicYear', 'secondAcademicYear')
        .leftJoinAndSelect('lecturer.academicCredential', 'academicCredential')
        .where('lecturer.id IN (:...lecturerIds)', { lecturerIds })
        .setParameters(whereParams)
        .getMany();

      // Map với calculated fields và sort theo thứ tự ban đầu
      const lecturersMap = new Map(lecturersWithProjects.map((l) => [l.id, l]));
      const calculatedFieldsMap = new Map(
        paginatedResults.raw.map((raw, idx) => [
          paginatedResults.entities[idx].id,
          {
            totalStandardHours: Number(raw.total_standard_hours) || 0,
            totalStandardHoursInYear:
              Number(raw.total_standard_hours_in_year) || 0,
          },
        ]),
      );

      const finalData = lecturerIds
        .map((id) => {
          const lecturer = lecturersMap.get(id);
          const calculatedFields = calculatedFieldsMap.get(id);

          if (!lecturer || !calculatedFields) return null;

          return this.mapExpectedProjectContract(lecturer, calculatedFields);
        })
        .filter((item) => item !== null);

      return {
        data: finalData,
        meta: {
          total: totalLecturers,
          page,
          limit,
          totalPages: Math.ceil(totalLecturers / limit),
          totalStandardHoursAllLecturers,
        },
      };
    } catch (error) {
      this.logger.error('Lỗi khi lấy danh sách hợp đồng đồ án dự kiến', error);
      throw new BadRequestException(
        'Lỗi không xác định khi lấy danh sách hợp đồng đồ án dự kiến',
      );
    }
  }

  async getProjectContractToApprove(queryDto: ProjectContractToApproveDto) {
    try {
      const { page = 1, limit = 10, search, ...filters } = queryDto;
      const skip = (page - 1) * limit;

      // Build base query
      const baseQuery = this.visitingLecturerRepository
        .createQueryBuilder('lecturer')
        .leftJoinAndSelect('lecturer.facultyDepartment', 'facultyDepartment');

      // Apply base filters
      if (search) {
        baseQuery.andWhere('lecturer.full_name ILIKE :search', {
          search: `%${search}%`,
        });
      }
      if (filters.visitingLecturerId) {
        baseQuery.andWhere('lecturer.id = :visitingLecturerId', {
          visitingLecturerId: filters.visitingLecturerId,
        });
      }
      if (filters.facultyDepartmentId) {
        baseQuery.andWhere(
          'lecturer.faculty_department_id = :facultyDepartmentId',
          {
            facultyDepartmentId: filters.facultyDepartmentId,
          },
        );
      }

      // Build WHERE conditions cho projects (sử dụng tên column database)
      const whereParams: any = {};
      const filterConditions: string[] = [];

      if (filters.academicYearId) {
        filterConditions.push('academic_year_id = :academicYearId');
        whereParams.academicYearId = filters.academicYearId;
      }
      if (filters.projectBatch) {
        filterConditions.push('project_batch = :projectBatch');
        whereParams.projectBatch = filters.projectBatch;
      }
      if (filters.educationalSystemId) {
        filterConditions.push('educational_system_id = :educationalSystemId');
        whereParams.educationalSystemId = filters.educationalSystemId;
      }

      const filterWhereClause =
        filterConditions.length > 0
          ? `AND ${filterConditions.join(' AND ')}`
          : '';

      // Build WHERE cho year total (không có projectBatch)
      const yearFilterConditions: string[] = ['is_published = true'];
      if (filters.academicYearId) {
        yearFilterConditions.push('academic_year_id = :academicYearId');
      }
      if (filters.educationalSystemId) {
        yearFilterConditions.push(
          'educational_system_id = :educationalSystemId',
        );
      }
      const yearFilterWhereClause =
        yearFilterConditions.length > 0
          ? `AND ${yearFilterConditions.join(' AND ')}`
          : '';

      // Điều kiện lecturer phải có ít nhất 1 project match filter
      baseQuery.andWhere(
        `(EXISTS (
          SELECT 1 FROM tbl_projects p1 
          WHERE p1.first_visiting_lecturer_id = lecturer.id 
          AND p1.is_first_visiting_lecturer = true
          ${filterWhereClause.replace(/(\w+) =/g, 'p1.$1 =')}
        ) OR EXISTS (
          SELECT 1 FROM tbl_projects p2 
          WHERE p2.second_visiting_lecturer_id = lecturer.id 
          AND p2.is_second_visiting_lecturer = true
          ${filterWhereClause.replace(/(\w+) =/g, 'p2.$1 =')}
        ))`,
        whereParams,
      );

      // Subquery để tính tổng số tiết theo filter
      const totalStandardHoursSubquery = `(
        COALESCE((
          SELECT SUM(
            CASE 
              WHEN es1.tuitions = '${Tuitions.GraduateSchool}' THEN
                CASE 
                  WHEN (p1.second_visiting_lecturer_id IS NOT NULL OR p1.second_lecturer_id IS NOT NULL) 
                  THEN 35 * 0.6
                  ELSE 35
                END
              ELSE
                CASE 
                  WHEN (p1.second_visiting_lecturer_id IS NOT NULL OR p1.second_lecturer_id IS NOT NULL) 
                  THEN 25 * 0.6
                  ELSE 25
                END
            END
          )
          FROM tbl_projects p1
          LEFT JOIN tbl_educational_systems es1 ON es1.id = p1.educational_system_id
          WHERE p1.first_visiting_lecturer_id = lecturer.id
          AND p1.is_first_visiting_lecturer = true
          ${filterWhereClause.replace(/(\w+) =/g, 'p1.$1 =')}
        ), 0) +
        COALESCE((
          SELECT SUM(
            CASE 
              WHEN es2.tuitions = '${Tuitions.GraduateSchool}' THEN 35 * 0.4
              ELSE 25 * 0.4
            END
          )
          FROM tbl_projects p2
          LEFT JOIN tbl_educational_systems es2 ON es2.id = p2.educational_system_id
          WHERE p2.second_visiting_lecturer_id = lecturer.id
          AND p2.is_second_visiting_lecturer = true
          ${filterWhereClause.replace(/(\w+) =/g, 'p2.$1 =')}
        ), 0)
      )`;

      // Subquery để tính tổng số tiết cả năm
      const totalStandardHoursInYearSubquery = `(
        COALESCE((
          SELECT SUM(
            CASE 
              WHEN es1.tuitions = '${Tuitions.GraduateSchool}' THEN
                CASE 
                  WHEN (p1.second_visiting_lecturer_id IS NOT NULL OR p1.second_lecturer_id IS NOT NULL) 
                  THEN 35 * 0.6
                  ELSE 35
                END
              ELSE
                CASE 
                  WHEN (p1.second_visiting_lecturer_id IS NOT NULL OR p1.second_lecturer_id IS NOT NULL) 
                  THEN 25 * 0.6
                  ELSE 25
                END
            END
          )
          FROM tbl_projects p1
          LEFT JOIN tbl_educational_systems es1 ON es1.id = p1.educational_system_id
          WHERE p1.first_visiting_lecturer_id = lecturer.id
          AND p1.is_first_visiting_lecturer = true
          ${yearFilterWhereClause.replace(/(\w+) =/g, 'p1.$1 =')}
        ), 0) +
        COALESCE((
          SELECT SUM(
            CASE 
              WHEN es2.tuitions = '${Tuitions.GraduateSchool}' THEN 35 * 0.4
              ELSE 25 * 0.4
            END
          )
          FROM tbl_projects p2
          LEFT JOIN tbl_educational_systems es2 ON es2.id = p2.educational_system_id
          WHERE p2.second_visiting_lecturer_id = lecturer.id
          AND p2.is_second_visiting_lecturer = true
          ${yearFilterWhereClause.replace(/(\w+) =/g, 'p2.$1 =')}
        ), 0)
      )`;

      const totalStandardHoursQuery = baseQuery.clone();

      // Add calculated fields
      baseQuery
        .addSelect(totalStandardHoursSubquery, 'total_standard_hours')
        .addSelect(
          totalStandardHoursInYearSubquery,
          'total_standard_hours_in_year',
        )
        .orderBy('total_standard_hours_in_year', 'DESC');

      // Clone query để count
      const countQuery = baseQuery.clone();
      const totalLecturers = await countQuery.getCount();

      // Get paginated IDs
      const paginatedResults = await baseQuery
        .skip(skip)
        .take(limit)
        .getRawAndEntities();

      if (paginatedResults.entities.length === 0) {
        return {
          data: [],
          meta: {
            total: 0,
            page,
            limit,
            totalPages: 0,
            totalStandardHoursAllLecturers: 0,
          },
        };
      }

      const allLecturersRaw = await totalStandardHoursQuery
        .select(totalStandardHoursSubquery, 'total_standard_hours')
        .getRawMany();

      const totalStandardHoursAllLecturers = allLecturersRaw.reduce(
        (sum, row) => sum + (Number(row.total_standard_hours) || 0),
        0,
      );

      const lecturerIds = paginatedResults.entities.map((l) => l.id);

      // Query để lấy chi tiết projects với LEFT JOIN và WHERE
      const firstProjectsCondition =
        filterConditions.length > 0
          ? filterConditions
              .map((c) =>
                c
                  .replace('academic_year_id', 'firstProjects.academicYearId')
                  .replace('project_batch', 'firstProjects.projectBatch')
                  .replace(
                    'educational_system_id',
                    'firstProjects.educationalSystemId',
                  )
                  .replace('is_published', 'firstProjects.isPublished')
                  .replace(':academicYearId', ':academicYearId')
                  .replace(':projectBatch', ':projectBatch')
                  .replace(':educationalSystemId', ':educationalSystemId'),
              )
              .join(' AND ') +
            ' AND firstProjects.isFirstVisitingLecturer = true'
          : 'firstProjects.isFirstVisitingLecturer = true';

      const secondProjectsCondition =
        filterConditions.length > 0
          ? filterConditions
              .map((c) =>
                c
                  .replace('academic_year_id', 'secondProjects.academicYearId')
                  .replace('project_batch', 'secondProjects.projectBatch')
                  .replace(
                    'educational_system_id',
                    'secondProjects.educationalSystemId',
                  )
                  .replace('is_published', 'secondProjects.isPublished')
                  .replace(':academicYearId', ':academicYearId')
                  .replace(':projectBatch', ':projectBatch')
                  .replace(':educationalSystemId', ':educationalSystemId'),
              )
              .join(' AND ') +
            ' AND secondProjects.isSecondVisitingLecturer = true'
          : 'secondProjects.isSecondVisitingLecturer = true';

      const lecturersWithProjects = await this.visitingLecturerRepository
        .createQueryBuilder('lecturer')
        .leftJoinAndSelect('lecturer.facultyDepartment', 'facultyDepartment')
        .leftJoinAndSelect(
          'lecturer.firstVisitingProjects',
          'firstProjects',
          firstProjectsCondition,
        )
        .leftJoinAndSelect(
          'firstProjects.educationalSystem',
          'firstEducationalSystem',
        )
        .leftJoinAndSelect('firstProjects.academicYear', 'firstAcademicYear')
        .leftJoinAndSelect(
          'lecturer.secondVisitingProjects',
          'secondProjects',
          secondProjectsCondition,
        )
        .leftJoinAndSelect(
          'secondProjects.educationalSystem',
          'secondEducationalSystem',
        )
        .leftJoinAndSelect('secondProjects.academicYear', 'secondAcademicYear')
        .leftJoinAndSelect('lecturer.academicCredential', 'academicCredential')
        .where('lecturer.id IN (:...lecturerIds)', { lecturerIds })
        .setParameters(whereParams)
        .getMany();

      // Query riêng để lấy LectureInvitationMoney
      const lectureInvitationMoneys =
        await this.lectureInvitationMoneyRepository
          .createQueryBuilder('money')
          .leftJoinAndSelect('money.educationalSystem', 'educationalSystem')
          .leftJoinAndSelect('money.academicCredential', 'academicCredential')
          .getMany();

      // Map với calculated fields và sort theo thứ tự ban đầu
      const lecturersMap = new Map(lecturersWithProjects.map((l) => [l.id, l]));
      const calculatedFieldsMap = new Map(
        paginatedResults.raw.map((raw, idx) => [
          paginatedResults.entities[idx].id,
          {
            totalStandardHours: Number(raw.total_standard_hours) || 0,
            totalStandardHoursInYear:
              Number(raw.total_standard_hours_in_year) || 0,
          },
        ]),
      );

      const finalData = lecturerIds
        .map((id) => {
          const lecturer = lecturersMap.get(id);
          const calculatedFields = calculatedFieldsMap.get(id);

          if (!lecturer || !calculatedFields) return null;

          return this.mapProjectContractToApprove(
            lecturer,
            calculatedFields,
            lectureInvitationMoneys,
          );
        })
        .filter((item) => item !== null);

      return {
        data: finalData,
        meta: {
          total: totalLecturers,
          page,
          limit,
          totalPages: Math.ceil(totalLecturers / limit),
          totalStandardHoursAllLecturers,
        },
      };
    } catch (error) {
      this.logger.error(
        'Lỗi khi lấy danh sách hợp đồng đồ án cần phê duyệt',
        error,
      );
      throw new BadRequestException(
        'Lỗi không xác định khi lấy danh sách hợp đồng đồ án cần phê duyệt',
      );
    }
  }

  async previewProjectContractNumbers(
    queryDto: PreviewProjectContractNumberDto,
  ) {
    try {
      const {
        startNumber,
        firstCharacter,
        lastCharacter,
        academicYearId,
        projectBatch,
        educationalSystemIds,
        facultyDepartmentIds,
      } = queryDto;

      // Get all lecturer-educational system combinations
      const combinations =
        await this.getVisitingLecturerEducationalSystemCombinationsForProject(
          academicYearId,
          projectBatch,
          educationalSystemIds,
          facultyDepartmentIds,
        );

      if (combinations.length === 0) {
        return {
          data: [],
          meta: {
            total: 0,
          },
        };
      }

      // Sort combinations first, then assign contract numbers
      const sortedCombinations = this.sortProjectCombinations(combinations);

      // Get existing contract numbers from database
      const existingContractNumbers =
        await this.getExistingProjectContractNumbers(
          sortedCombinations,
          academicYearId,
          projectBatch,
        );

      // Group by faculty, education level, and tuition with sequential numbers
      const groupedData = this.groupProjectCombinationsByFacultyAndEducation(
        sortedCombinations,
        startNumber,
        existingContractNumbers,
        firstCharacter,
        lastCharacter,
      );

      return {
        data: groupedData,
        meta: {
          total: combinations.length,
        },
      };
    } catch (error) {
      this.logger.error('Lỗi khi xem trước số hợp đồng đồ án', error);
      throw new BadRequestException(
        'Lỗi không xác định khi xem trước số hợp đồng đồ án',
      );
    }
  }

  async createProjectContractNumbers(
    createDto: CreateProjectContractNumberDto,
  ) {
    try {
      const {
        startNumber,
        firstCharacter,
        lastCharacter,
        academicYearId,
        projectBatch,
        educationalSystemIds,
        facultyDepartmentIds,
      } = createDto;

      // Get all lecturer-educational system combinations
      const combinations =
        await this.getVisitingLecturerEducationalSystemCombinationsForProject(
          academicYearId,
          projectBatch,
          educationalSystemIds,
          facultyDepartmentIds,
        );

      if (combinations.length === 0) {
        throw new BadRequestException(
          'Không tìm thấy giảng viên mời nào phù hợp với điều kiện',
        );
      }

      // Check if contract numbers already exist for these combinations
      const lecturerIds = [...new Set(combinations.map((c) => c.lecturerId))];
      let existingQuery = this.contractNumberRepository
        .createQueryBuilder('contract')
        .where('contract.academic_year_id = :academicYearId', {
          academicYearId,
        })
        .andWhere('contract.project_batch = :projectBatch', { projectBatch })
        .andWhere('contract.type = :type', {
          type: ContractNumberType.PROJECT,
        })
        .andWhere('contract.visiting_lecturer_id IN (:...lecturerIds)', {
          lecturerIds,
        });

      if (educationalSystemIds && educationalSystemIds.length > 0) {
        existingQuery = existingQuery.andWhere(
          'contract.educational_system_id IN (:...educationalSystemIds)',
          { educationalSystemIds },
        );
      }

      const existingContracts = await existingQuery.getMany();

      if (existingContracts.length > 0) {
        throw new BadRequestException(
          `Đã tồn tại ${existingContracts.length} số hợp đồng cho đợt đồ án và năm học này.`,
        );
      }

      // Sort combinations first, then assign contract numbers
      const sortedCombinations = this.sortProjectCombinations(combinations);

      // Group by faculty, education level, and tuition
      const { groupedData, contractEntitiesData } =
        this.groupProjectCombinationsByFacultyAndEducationForCreation(
          sortedCombinations,
          startNumber,
          firstCharacter,
          lastCharacter,
        );

      // Create contract numbers for all combinations
      const contractNumbersToCreate: ContractNumberEntity[] = [];

      for (const entityData of contractEntitiesData) {
        const contractEntity = this.contractNumberRepository.create({
          contractNumber: entityData.contractNumber,
          liquidationNumber: entityData.liquidationNumber,
          firstCharacter: firstCharacter || '',
          lastCharacter: lastCharacter || '',
          visitingLecturerId: entityData.lecturerId,
          projectBatch: projectBatch,
          academicYearId,
          educationalSystemId: entityData.educationalSystemId,
          type: ContractNumberType.PROJECT,
        });

        contractNumbersToCreate.push(contractEntity);
      }

      // Save all contract numbers
      await this.contractNumberRepository.save(contractNumbersToCreate);

      return {
        data: groupedData,
        meta: {
          total: contractNumbersToCreate.length,
          message: `Đã tạo thành công ${contractNumbersToCreate.length} số hợp đồng đồ án`,
        },
      };
    } catch (error) {
      this.logger.error('Lỗi khi tạo số hợp đồng đồ án', error);
      if (error instanceof BadRequestException) {
        throw error;
      }
      throw new BadRequestException(
        'Lỗi không xác định khi tạo số hợp đồng đồ án',
      );
    }
  }

  // ============ PRIVATE HELPER METHODS ============

  private mapExpectedProjectContract(
    lecturer: VisitingLecturerEntity,
    calculatedFields: {
      totalStandardHours: number;
      totalStandardHoursInYear: number;
    },
  ) {
    const allProjects = [
      ...(lecturer.firstVisitingProjects || []),
      ...(lecturer.secondVisitingProjects || []),
    ];

    const startDate = Math.min(
      ...allProjects.map((p) =>
        p.startDate ? new Date(p.startDate).getTime() : 0,
      ),
    );
    const endDate = Math.max(
      ...allProjects.map((p) =>
        p.endDate ? new Date(p.endDate).getTime() : 0,
      ),
    );

    return {
      id: lecturer.id,
      fullName: lecturer.fullName,
      code: lecturer.code,
      email: lecturer.email,
      phone: lecturer.phone,
      position: lecturer.position,
      citizenId: lecturer.citizenId,
      gender: lecturer.gender,
      startDate: startDate ? new Date(startDate) : null,
      endDate: endDate ? new Date(endDate) : null,
      bankAccount: lecturer.bankAccount,
      bankName: lecturer.bankName,
      bankBranch: lecturer.bankBranch,
      taxCode: lecturer.taxCode,
      academyApproved: lecturer.academyApproved,
      academicCredential: lecturer?.academicCredential
        ? {
            id: lecturer.academicCredential.id,
            name: lecturer.academicCredential.name,
          }
        : null,
      facultyDepartment: lecturer?.facultyDepartment
        ? {
            id: lecturer.facultyDepartment.id,
            name: lecturer.facultyDepartment.name,
            code: lecturer.facultyDepartment.code,
          }
        : null,
      totalStandardHours: calculatedFields.totalStandardHours,
      totalStandardHoursInYear: calculatedFields.totalStandardHoursInYear,
    };
  }

  private mapProjectContractToApprove(
    lecturer: VisitingLecturerEntity,
    calculatedFields: {
      totalStandardHours: number;
      totalStandardHoursInYear: number;
    },
    lectureInvitationMoneys: LectureInvitationMoneyEntity[],
  ) {
    const allProjects = [
      ...(lecturer.firstVisitingProjects || []),
      ...(lecturer.secondVisitingProjects || []),
    ];

    const startDate = Math.min(
      ...allProjects.map((p) =>
        p.startDate ? new Date(p.startDate).getTime() : 0,
      ),
    );
    const endDate = Math.max(
      ...allProjects.map((p) =>
        p.endDate ? new Date(p.endDate).getTime() : 0,
      ),
    );

    // Nhóm theo educationalSystem.id
    const groupedMap = new Map<string, any>();
    let projectBatch: number | null = null;
    let academicYear: AcademicYearEntity | null | undefined = null;

    // Tính giờ cho first visiting lecturer (60% nếu có second lecturer, 100% nếu không)
    for (const project of lecturer.firstVisitingProjects || []) {
      if (!project.educationalSystem) continue;

      projectBatch = project.projectBatch;
      academicYear = project.academicYear;
      const eduSysId = project.educationalSystem.id;
      const baseHours = this.getProjectStandardHours(project.educationalSystem);
      const hours =
        project.secondVisitingLecturerId || project.secondLecturerId
          ? Math.round(baseHours * 0.6 * 100) / 100
          : baseHours;

      if (!groupedMap.has(eduSysId)) {
        groupedMap.set(eduSysId, {
          educationalSystemId: eduSysId,
          educationLevels: project.educationalSystem.educationLevels,
          tuitions: project.educationalSystem.tuitions,
          totalStandardHours: hours,
        });
      } else {
        const group = groupedMap.get(eduSysId)!;
        group.totalStandardHours += hours;
      }
    }

    // Tính giờ cho second visiting lecturer (40%)
    for (const project of lecturer.secondVisitingProjects || []) {
      if (!project.educationalSystem) continue;

      projectBatch = project.projectBatch;
      academicYear = project.academicYear;
      const eduSysId = project.educationalSystem.id;
      const baseHours = this.getProjectStandardHours(project.educationalSystem);
      const firstHours = Math.round(baseHours * 0.6 * 100) / 100;
      const hours = Math.round((baseHours - firstHours) * 100) / 100;

      if (!groupedMap.has(eduSysId)) {
        groupedMap.set(eduSysId, {
          educationalSystemId: eduSysId,
          educationLevels: project.educationalSystem.educationLevels,
          tuitions: project.educationalSystem.tuitions,
          totalStandardHours: hours,
        });
      } else {
        const group = groupedMap.get(eduSysId)!;
        group.totalStandardHours += hours;
      }
    }

    // Thêm thông tin money vào mỗi educational system
    const educationalSystemsWithMoney = Array.from(groupedMap.values()).map(
      (eduSys) => {
        // Tìm money phù hợp với educationalSystemId và academicCredentialId
        const matchedMoney = lectureInvitationMoneys.find(
          (money) => money.educationalSystemId === eduSys.educationalSystemId,
        );

        return {
          ...eduSys,
          money: matchedMoney ? Number(matchedMoney.money) : null,
          totalMoney: matchedMoney
            ? Number(matchedMoney.money) * eduSys.totalStandardHours
            : null,
        };
      },
    );

    return {
      id: lecturer.id,
      fullName: lecturer.fullName,
      code: lecturer.code,
      email: lecturer.email,
      phone: lecturer.phone,
      projectBatch,
      academicYear,
      position: lecturer.position,
      citizenId: lecturer.citizenId,
      citizenIdAddress: lecturer.citizenIdAddress,
      citizenIdIssueDate: lecturer.citizenIdIssueDate,
      citizenIdIssuePlace: lecturer.citizenIdIssuePlace,
      workPlace: lecturer.workPlace,
      salaryCoefficient: lecturer.salaryCoefficient,
      gender: lecturer.gender,
      startDate: startDate ? new Date(startDate) : null,
      endDate: endDate ? new Date(endDate) : null,
      bankAccount: lecturer.bankAccount,
      bankName: lecturer.bankName,
      bankBranch: lecturer.bankBranch,
      taxCode: lecturer.taxCode,
      academyApproved: lecturer.academyApproved,
      educationalSystems: educationalSystemsWithMoney,
      academicCredential: lecturer?.academicCredential
        ? {
            id: lecturer.academicCredential.id,
            name: lecturer.academicCredential.name,
          }
        : null,
      facultyDepartment: lecturer?.facultyDepartment
        ? {
            id: lecturer.facultyDepartment.id,
            name: lecturer.facultyDepartment.name,
            code: lecturer.facultyDepartment.code,
          }
        : null,
      totalStandardHours: calculatedFields.totalStandardHours,
      totalStandardHoursInYear: calculatedFields.totalStandardHoursInYear,
    };
  }

  private async getExistingProjectContractNumbers(
    combinations: Array<{
      lecturerId: string;
      educationalSystemId: string;
    }>,
    academicYearId: string,
    projectBatch: number,
  ): Promise<
    Map<
      string,
      {
        contractNumber: number;
        liquidationNumber: number;
        firstCharacter?: string;
        lastCharacter?: string;
      }
    >
  > {
    const lecturerIds = [...new Set(combinations.map((c) => c.lecturerId))];

    if (lecturerIds.length === 0) {
      return new Map();
    }

    // Query existing contract numbers
    const existingContracts = await this.contractNumberRepository
      .createQueryBuilder('contract')
      .where('contract.visiting_lecturer_id IN (:...lecturerIds)', {
        lecturerIds,
      })
      .andWhere('contract.academic_year_id = :academicYearId', {
        academicYearId,
      })
      .andWhere('contract.project_batch = :projectBatch', { projectBatch })
      .andWhere('contract.type = :type', {
        type: ContractNumberType.PROJECT,
      })
      .getMany();

    // Create a map for quick lookup
    const contractMap = new Map<
      string,
      {
        contractNumber: number;
        liquidationNumber: number;
        firstCharacter?: string;
        lastCharacter?: string;
      }
    >();

    for (const contract of existingContracts) {
      const key = `${contract.visitingLecturerId}|${contract.educationalSystemId}`;
      contractMap.set(key, {
        contractNumber: contract.contractNumber,
        liquidationNumber: contract.liquidationNumber,
        firstCharacter: contract.firstCharacter,
        lastCharacter: contract.lastCharacter,
      });
    }

    return contractMap;
  }

  private sortProjectCombinations(
    combinations: Array<{
      lecturerId: string;
      lecturerCode: string;
      lecturerName: string;
      educationalSystemId: string;
      facultyDepartmentId: string;
      facultyDepartmentCode: string;
      facultyDepartmentName: string;
      educationLevels: string;
      tuitions: string;
    }>,
  ): Array<{
    lecturerId: string;
    lecturerCode: string;
    lecturerName: string;
    educationalSystemId: string;
    facultyDepartmentId: string;
    facultyDepartmentCode: string;
    facultyDepartmentName: string;
    educationLevels: string;
    tuitions: string;
  }> {
    return [...combinations].sort((a, b) => {
      // Sort by faculty code first
      if (a.facultyDepartmentCode !== b.facultyDepartmentCode) {
        return a.facultyDepartmentCode.localeCompare(b.facultyDepartmentCode);
      }
      // Then by education levels
      if (a.educationLevels !== b.educationLevels) {
        return a.educationLevels.localeCompare(b.educationLevels);
      }
      // Then by tuitions
      if (a.tuitions !== b.tuitions) {
        return a.tuitions.localeCompare(b.tuitions);
      }
      // Finally by lecturer code to ensure consistent ordering
      return a.lecturerCode.localeCompare(b.lecturerCode);
    });
  }

  private groupProjectCombinationsByFacultyAndEducationForCreation(
    combinations: Array<{
      lecturerId: string;
      lecturerCode: string;
      lecturerName: string;
      educationalSystemId: string;
      facultyDepartmentId: string;
      facultyDepartmentCode: string;
      facultyDepartmentName: string;
      educationLevels: string;
      tuitions: string;
    }>,
    startNumber: number,
    firstCharacter?: string,
    lastCharacter?: string,
  ): {
    groupedData: ProjectContractNumberPreviewResponseDto[];
    contractEntitiesData: Array<{
      lecturerId: string;
      educationalSystemId: string;
      contractNumber: number;
      liquidationNumber: number;
    }>;
  } {
    const groupMap = new Map<
      string,
      {
        facultyDepartmentCode: string;
        facultyDepartmentName: string;
        educationLevels: string;
        tuitions: string;
        lecturers: LecturerProjectContractInfoDto[];
      }
    >();

    const contractEntitiesData: Array<{
      lecturerId: string;
      educationalSystemId: string;
      contractNumber: number;
      liquidationNumber: number;
    }> = [];

    let contractCounter = 0;

    // Helper function to format contract number with characters
    const formatContractNumber = (num: number): string => {
      const prefix = firstCharacter || '';
      const suffix = lastCharacter || '';
      return `${prefix}${num}${suffix}`;
    };

    // Group combinations
    for (const combination of combinations) {
      const groupKey = `${combination.facultyDepartmentCode}|${combination.educationLevels}|${combination.tuitions}`;

      if (!groupMap.has(groupKey)) {
        groupMap.set(groupKey, {
          facultyDepartmentCode: combination.facultyDepartmentCode,
          facultyDepartmentName: combination.facultyDepartmentName,
          educationLevels: combination.educationLevels,
          tuitions: combination.tuitions,
          lecturers: [],
        });
      }

      const group = groupMap.get(groupKey)!;
      const contractNumber = startNumber + contractCounter;
      const liquidationNumber = startNumber + contractCounter;

      group.lecturers.push({
        lecturerCode: combination.lecturerCode,
        lecturerName: combination.lecturerName,
        previewContractNumber: contractNumber,
        previewLiquidationNumber: liquidationNumber,
        previewContractNumberFormatted: formatContractNumber(contractNumber),
        previewLiquidationNumberFormatted:
          formatContractNumber(liquidationNumber),
      } as any);

      // Store metadata for entity creation
      contractEntitiesData.push({
        lecturerId: combination.lecturerId,
        educationalSystemId: combination.educationalSystemId,
        contractNumber,
        liquidationNumber,
      });

      contractCounter++;
    }

    // Convert map to array (already sorted from input)
    const groupedData = Array.from(groupMap.values());

    return { groupedData, contractEntitiesData };
  }

  private groupProjectCombinationsByFacultyAndEducation(
    combinations: Array<{
      lecturerId: string;
      lecturerCode: string;
      lecturerName: string;
      educationalSystemId: string;
      facultyDepartmentId: string;
      facultyDepartmentCode: string;
      facultyDepartmentName: string;
      educationLevels: string;
      tuitions: string;
    }>,
    startNumber: number,
    existingContractNumbers: Map<
      string,
      {
        contractNumber: number;
        liquidationNumber: number;
        firstCharacter?: string;
        lastCharacter?: string;
      }
    >,
    firstCharacter?: string,
    lastCharacter?: string,
  ): ProjectContractNumberPreviewResponseDto[] {
    // Create a map for grouping
    const groupMap = new Map<
      string,
      {
        facultyDepartmentCode: string;
        facultyDepartmentName: string;
        educationLevels: string;
        tuitions: string;
        lecturers: LecturerProjectContractInfoDto[];
      }
    >();

    let contractCounter = 0;

    // Helper function to format contract number with characters
    const formatContractNumber = (
      num: number,
      prefix?: string,
      suffix?: string,
    ): string => {
      const pre = prefix || '';
      const suf = suffix || '';
      return `${pre}${num.toString().padStart(3, '0')}${suf}`;
    };

    // Group combinations
    for (const combination of combinations) {
      const groupKey = `${combination.facultyDepartmentCode}|${combination.educationLevels}|${combination.tuitions}`;

      if (!groupMap.has(groupKey)) {
        groupMap.set(groupKey, {
          facultyDepartmentCode: combination.facultyDepartmentCode,
          facultyDepartmentName: combination.facultyDepartmentName,
          educationLevels: combination.educationLevels,
          tuitions: combination.tuitions,
          lecturers: [],
        });
      }

      const group = groupMap.get(groupKey)!;
      const previewContractNumber = startNumber + contractCounter;
      const previewLiquidationNumber = startNumber + contractCounter;

      // Get existing contract number if available
      const existingKey = `${combination.lecturerId}|${combination.educationalSystemId}`;
      const existing = existingContractNumbers.get(existingKey);

      group.lecturers.push({
        lecturerCode: combination.lecturerCode,
        lecturerName: combination.lecturerName,
        currentContractNumber: existing
          ? formatContractNumber(
              existing.contractNumber,
              existing.firstCharacter,
              existing.lastCharacter,
            )
          : undefined,
        currentLiquidationNumber: existing
          ? formatContractNumber(
              existing.liquidationNumber,
              existing.firstCharacter,
              existing.lastCharacter,
            )
          : undefined,
        previewContractNumber: formatContractNumber(
          previewContractNumber,
          firstCharacter,
          lastCharacter,
        ),
        previewLiquidationNumber: formatContractNumber(
          previewLiquidationNumber,
          firstCharacter,
          lastCharacter,
        ),
      } as any);

      contractCounter++;
    }

    // Convert map to array (already sorted from input)
    return Array.from(groupMap.values());
  }

  private async getVisitingLecturerEducationalSystemCombinationsForProject(
    academicYearId: string,
    projectBatch: number,
    educationalSystemIds?: string[],
    facultyDepartmentIds?: string[],
  ): Promise<
    Array<{
      lecturerId: string;
      lecturerCode: string;
      lecturerName: string;
      educationalSystemId: string;
      facultyDepartmentId: string;
      facultyDepartmentCode: string;
      facultyDepartmentName: string;
      educationLevels: string;
      tuitions: string;
    }>
  > {
    // Build query to get distinct combinations of lecturer and educational system
    let query = `
      SELECT DISTINCT
        lecturer.id as "lecturerId",
        lecturer.code as "lecturerCode",
        lecturer.full_name as "lecturerName",
        lecturer.faculty_department_id as "facultyDepartmentId",
        fd.code as "facultyDepartmentCode",
        fd.name as "facultyDepartmentName",
        COALESCE(firstProjects.educational_system_id, secondProjects.educational_system_id) as "educationalSystemId",
        COALESCE(firstEduSys.education_levels, secondEduSys.education_levels) as "educationLevels",
        COALESCE(firstEduSys.tuitions, secondEduSys.tuitions) as "tuitions"
      FROM tbl_visiting_lecturers lecturer
      LEFT JOIN tbl_faculty_departments fd ON fd.id = lecturer.faculty_department_id
      LEFT JOIN tbl_projects firstProjects ON firstProjects.first_visiting_lecturer_id = lecturer.id
        AND firstProjects.academic_year_id = $1
        AND firstProjects.project_batch = $2
        AND firstProjects.is_published = true
        AND firstProjects.is_first_visiting_lecturer = true
      LEFT JOIN tbl_educational_systems firstEduSys ON firstEduSys.id = firstProjects.educational_system_id
      LEFT JOIN tbl_projects secondProjects ON secondProjects.second_visiting_lecturer_id = lecturer.id
        AND secondProjects.academic_year_id = $1
        AND secondProjects.project_batch = $2
        AND secondProjects.is_published = true
        AND secondProjects.is_second_visiting_lecturer = true
      LEFT JOIN tbl_educational_systems secondEduSys ON secondEduSys.id = secondProjects.educational_system_id
      WHERE (firstProjects.id IS NOT NULL OR secondProjects.id IS NOT NULL)
    `;

    const params: any[] = [academicYearId, projectBatch];
    let paramIndex = 3;

    if (educationalSystemIds && educationalSystemIds.length > 0) {
      query += ` AND (firstProjects.educational_system_id = ANY($${paramIndex}::uuid[]) OR secondProjects.educational_system_id = ANY($${paramIndex}::uuid[]))`;
      params.push(educationalSystemIds);
      paramIndex++;
    }

    if (facultyDepartmentIds && facultyDepartmentIds.length > 0) {
      query += ` AND lecturer.faculty_department_id = ANY($${paramIndex}::uuid[])`;
      params.push(facultyDepartmentIds);
      paramIndex++;
    }

    query += ` ORDER BY lecturer.code ASC, "educationalSystemId" ASC`;

    const results = await this.visitingLecturerRepository.query(query, params);

    // Filter out null educational system IDs
    return results.filter((r: any) => r.educationalSystemId != null);
  }
}
