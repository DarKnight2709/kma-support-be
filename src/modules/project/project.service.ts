import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AcademicYearEntity } from 'src/database/entities/academic-years.entity';
import { FacultyDepartmentEntity } from 'src/database/entities/faculty-department.entity';
import { ProjectEntity } from 'src/database/entities/project.entity';
import { UserEntity } from 'src/database/entities/user.entity';
import { VisitingLecturerEntity } from 'src/database/entities/visiting-lecturer.entity';
import { DataSource, EntityManager, ILike, Repository } from 'typeorm';
import {
  CreateProjectDto,
  ProjectQueryDto,
  ProjectUploadDataDto,
  ProjectUploadDto,
  PublishProjectsDto,
  UpdateProjectDto,
  UpdateProjectsByFilterDto,
} from './project.dto';

@Injectable()
export class ProjectService {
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
      where: {
        studentName: filters.studentName
          ? ILike(`%${filters.studentName}%`)
          : undefined,
        studentCode: filters.studentCode
          ? ILike(`%${filters.studentCode}%`)
          : undefined,
        projectType: filters.projectType || undefined,
        projectBatch: filters.projectBatch || undefined,
        academicYearId: filters.academicYearId || undefined,
        facultyDepartmentId: filters.facultyDepartmentId || undefined,
        isPublished:
          filters.isPublished !== undefined ? filters.isPublished : false,
      },
      relations: {
        academicYear: true,
        facultyDepartment: true,
        firstLecturer: true,
        secondLecturer: true,
        firstVisitingLecturer: true,
        secondVisitingLecturer: true,
      },
      select: {
        id: true,
        studentName: true,
        studentCode: true,
        projectType: true,
        topicName: true,
        instructorName: true,
        workUnit: true,
        projectBatch: true,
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
      where: { id, isPublished: false },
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
          let facultyDepartmentId: string | undefined;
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
            projectType: uploadDto.projectType,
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

      if (dto.projectType) {
        whereConditions.projectType = dto.projectType;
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

      if (dto.projectType) {
        whereConditions.projectType = dto.projectType;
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
   * Nếu kết thúc bằng "(GVM)" thì là giảng viên mời
   * Loại bỏ số thứ tự, học hàm/học vị (TS., GS.TS., PGS.TS., ThS., ...) trước khi trả về
   * Normalize tên (loại bỏ dấu thừa, khoảng trắng thừa)
   */
  private parseInstructorNames(
    instructorName: string,
  ): Array<{ name: string; isVisiting: boolean }> {
    if (!instructorName || instructorName.trim() === '') {
      return [];
    }

    // Split by ; or ,
    const parts = instructorName.split(/[;,+]/);
    const result: Array<{ name: string; isVisiting: boolean }> = [];

    for (const part of parts) {
      const trimmed = part.trim();
      if (trimmed === '' || trimmed.toLowerCase() === 'giảng viên mời') {
        continue;
      }

      const isVisiting = trimmed.endsWith('(GVM)');
      let name = isVisiting
        ? trimmed.substring(0, trimmed.length - 5).trim()
        : trimmed;

      // Loại bỏ số thứ tự ở đầu (VD: "1. ", "2. ", "10. ")
      name = this.removeNumberPrefix(name);

      // Loại bỏ học hàm/học vị
      name = this.removeAcademicTitles(name);

      // Normalize tên (loại bỏ dấu thừa)
      name = this.normalizeInstructorName(name);

      if (name) {
        result.push({ name, isVisiting });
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
   */
  private findInstructorByName(
    name: string,
    userMap: Map<string, UserEntity>,
    visitingLecturerMap: Map<string, VisitingLecturerEntity>,
    isVisiting: boolean,
  ): { user?: UserEntity; visitingLecturer?: VisitingLecturerEntity } {
    const targetMap = isVisiting ? visitingLecturerMap : userMap;

    const normalizedSearchName = this.normalizeInstructorName(name);

    // 1. Thử exact match trước
    const exactMatch = targetMap.get(normalizedSearchName);
    if (exactMatch) {
      return isVisiting
        ? { visitingLecturer: exactMatch as VisitingLecturerEntity }
        : { user: exactMatch as UserEntity };
    }

    // 2. Thử tìm với pattern viết tắt
    for (const [normalizedFullName, entity] of targetMap.entries()) {
      if (
        this.isNameMatch(normalizedSearchName, normalizedFullName) ||
        this.isNameMatch(normalizedFullName, normalizedSearchName)
      ) {
        return isVisiting
          ? { visitingLecturer: entity as VisitingLecturerEntity }
          : { user: entity as UserEntity };
      }
    }

    return {};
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

    const instructors = this.parseInstructorNames(instructorName);

    // Assign first instructor
    if (instructors.length > 0) {
      const first = instructors[0];
      const found = this.findInstructorByName(
        first.name,
        userMap,
        visitingLecturerMap,
        first.isVisiting,
      );

      if (first.isVisiting && found.visitingLecturer) {
        result.firstVisitingLecturerId = found.visitingLecturer.id;
        result.isFirstVisitingLecturer = true;
      } else if (!first.isVisiting && found.user) {
        result.firstLecturerId = found.user.id;
        result.isFirstVisitingLecturer = false;
      }
    }

    // Assign second instructor
    if (instructors.length > 1) {
      const second = instructors[1];
      const found = this.findInstructorByName(
        second.name,
        userMap,
        visitingLecturerMap,
        second.isVisiting,
      );

      if (second.isVisiting && found.visitingLecturer) {
        result.secondVisitingLecturerId = found.visitingLecturer.id;
        result.isSecondVisitingLecturer = true;
      } else if (!second.isVisiting && found.user) {
        result.secondLecturerId = found.user.id;
        result.isSecondVisitingLecturer = false;
      }
    }

    return result;
  }
}
