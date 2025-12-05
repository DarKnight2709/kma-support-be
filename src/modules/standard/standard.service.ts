import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AcademicYearEntity } from 'src/database/entities/academic-years.entity';
import { CourseEntity } from 'src/database/entities/course.entity';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { FacultyDepartmentEntity } from 'src/database/entities/faculty-department.entity';
import { StandardEntity } from 'src/database/entities/standard.entity';
import { UserEntity } from 'src/database/entities/user.entity';
import { VisitingLecturerEntity } from 'src/database/entities/visiting-lecturer.entity';
import { CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { EducationLevels } from 'src/shared/enums/education-levels.enum';
import { KyHoc } from 'src/shared/enums/semester.enum';
import {
  assignLecturers,
  calculateCrowdClassCoefficientWithConvention,
  extractEducationalSystem,
  getSemester,
  isLecturerAllowed,
  normalizeLecturerName,
  parseAllowedLecturers,
} from 'src/shared/utils/utils';
import {
  DataSource,
  EntityManager,
  FindOptionsWhere,
  ILike,
  In,
  LessThanOrEqual,
  MoreThanOrEqual,
  Not,
  Repository,
} from 'typeorm';
import { SettingsHelperService } from '../settings/settings-helper.service';
import {
  BatchApprovalActionDto,
  CreateStandardDto,
  DeleteStandardByFiltersDto,
  PublishOfficialStandardsDto,
  RejectionActionDto,
  StandardBatchApprovalDto,
  StandardQueryDto,
  StandardUploadDataDto,
  StandardUploadDto,
  UpdateOfficialStandardDto,
  UpdateStandardDto,
} from './standard.dto';
@Injectable()
export class StandardService {
  constructor(
    @InjectRepository(StandardEntity)
    private readonly standardRepository: Repository<StandardEntity>,
    @InjectRepository(CourseEntity)
    private readonly courseRepository: Repository<CourseEntity>,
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
    private readonly settingsHelperService: SettingsHelperService,
  ) {}

  private async createWithManager(
    createStandardDto: CreateStandardDto,
    manager: EntityManager,
  ): Promise<StandardEntity> {
    // Destructure to remove detailTimeSlots from standardData
    const { detailTimeSlots, ...standardData } = createStandardDto;

    // Check for duplicate combination of className, semester, academicYearId
    const existingStandard = await manager.findOne(StandardEntity, {
      where: {
        className: createStandardDto.className,
        semester: createStandardDto.semester,
        academicYearId: createStandardDto.academicYearId,
      },
    });

    if (existingStandard) {
      throw new ConflictException(
        `Quy chuẩn đã tồn tại cho lớp "${createStandardDto.className}" trong kì học ${createStandardDto.semester} năm học này`,
      );
    }

    // Validate relationships if IDs are provided
    if (standardData.courseId) {
      const course = await manager.findOne(CourseEntity, {
        where: { id: standardData.courseId },
      });
      if (!course) {
        // Set to undefined if course doesn't exist
        standardData.courseId = undefined;
      }
    }

    if (standardData.academicYearId) {
      const academicYear = await manager.findOne(AcademicYearEntity, {
        where: { id: standardData.academicYearId },
      });
      if (!academicYear) {
        // Set to undefined if academic year doesn't exist
        standardData.academicYearId = undefined;
      }
    }

    // Calculate crowdClassCoefficient if not provided but studentCount is available
    if (
      !standardData.crowdClassCoefficient &&
      standardData.studentCount &&
      standardData.studentCount > 0
    ) {
      const crowdClassCoefficientConvention =
        await this.settingsHelperService.getCrowdedClassCoefficient();
      standardData.crowdClassCoefficient =
        calculateCrowdClassCoefficientWithConvention(
          standardData.studentCount,
          crowdClassCoefficientConvention,
        );
    }

    // Calculate standardHours if all required fields are present
    if (
      standardData.actualHours &&
      standardData.actualHours > 0 &&
      standardData.crowdClassCoefficient &&
      standardData.overtimeCoefficient &&
      standardData.overtimeCoefficient > 0
    ) {
      standardData.standardHours =
        standardData.actualHours *
        standardData.crowdClassCoefficient *
        standardData.overtimeCoefficient;
    }

    // Create and save standard
    const standard = manager.create(StandardEntity, standardData);
    return await manager.save(StandardEntity, standard);
  }

  async create(createStandardDto: CreateStandardDto): Promise<StandardEntity> {
    return await this.dataSource.transaction(async (manager) => {
      return await this.createWithManager(createStandardDto, manager);
    });
  }

  async findAll(query: StandardQueryDto) {
    const { page = 1, limit = 20, ...filters } = query;
    const skip = (page - 1) * limit;

    const [data, total] = await this.standardRepository.findAndCount({
      where: {
        className: filters.className
          ? ILike(`%${filters.className}%`)
          : undefined,
        lecturerName: filters.lecturerName
          ? ILike(`%${filters.lecturerName}%`)
          : undefined,
        courseId: filters.courseId || undefined,
        academicYearId: filters.academicYearId || undefined,
        semester: filters.semester || undefined,
        facultyDepartmentId: filters.facultyDepartmentId || undefined,
        educationalSystemId: filters.educationalSystemId || undefined,
        isOfficialStandard:
          filters.isOfficialStandard !== undefined
            ? filters.isOfficialStandard
            : undefined,
        startDate: filters.startDate
          ? MoreThanOrEqual(new Date(filters.startDate))
          : undefined,
        endDate: filters.endDate
          ? LessThanOrEqual(new Date(filters.endDate))
          : undefined,
      },
      relations: {
        course: {
          facultyDepartment: true,
        },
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
        className: true,
        semester: true,
        studentCount: true,
        classType: true,
        crowdClassCoefficient: true,
        actualHours: true,
        facultyDepartmentId: true,
        educationalSystemId: true,
        standardHours: true,
        overtimeCoefficient: true,
        startDate: true,
        endDate: true,
        lecturerName: true,
        isOfficialStandard: true,
        facultyApproved: true,
        trainingApproved: true,
        officeApproved: true,
        notes: true,
        firstLecturerId: true,
        secondLecturerId: true,
        firstVisitingLecturerId: true,
        secondVisitingLecturerId: true,
        isFirstVisitingLecturer: true,
        isSecondVisitingLecturer: true,
        educationalSystem: {
          id: true,
          educationLevels: true,
          tuitions: true,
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
        academicYear: {
          id: true,
          yearCode: true,
        },
        course: {
          id: true,
          courseCode: true,
          courseName: true,
          facultyDepartment: {
            id: true,
            name: true,
            code: true,
          },
        },
        facultyDepartment: {
          id: true,
          name: true,
          code: true,
        },
      },
      skip,
      take: limit,
      order: {
        className: 'ASC',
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
    query: StandardQueryDto,
    permission: CurrentPermissionType,
    isAdmin: boolean,
  ) {
    const { page = 1, limit = 20, ...filters } = query;
    const skip = (page - 1) * limit;

    if (
      filters.facultyDepartmentId &&
      !isAdmin &&
      !permission.scope.includes(filters.facultyDepartmentId)
    ) {
      throw new ForbiddenException(
        'Bạn không có quyền thực hiện hành động này',
      );
    }

    const whereConditions: FindOptionsWhere<StandardEntity> = {
      className: filters.className
        ? ILike(`%${filters.className}%`)
        : undefined,
      lecturerName: filters.lecturerName
        ? ILike(`%${filters.lecturerName}%`)
        : undefined,
      courseId: filters.courseId || undefined,
      academicYearId: filters.academicYearId || undefined,
      semester: filters.semester || undefined,
      facultyDepartmentId: !isAdmin ? In(permission.scope) : undefined,
      educationalSystemId: filters.educationalSystemId || undefined,
      isOfficialStandard:
        filters.isOfficialStandard !== undefined
          ? filters.isOfficialStandard
          : undefined,
      startDate: filters.startDate
        ? MoreThanOrEqual(new Date(filters.startDate))
        : undefined,
      endDate: filters.endDate
        ? LessThanOrEqual(new Date(filters.endDate))
        : undefined,
    };

    if (filters.facultyDepartmentId) {
      whereConditions.facultyDepartmentId = filters.facultyDepartmentId;
    }

    const [data, total] = await this.standardRepository.findAndCount({
      where: whereConditions,
      relations: {
        course: {
          facultyDepartment: true,
        },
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
        className: true,
        semester: true,
        studentCount: true,
        classType: true,
        crowdClassCoefficient: true,
        actualHours: true,
        facultyDepartmentId: true,
        educationalSystemId: true,
        standardHours: true,
        overtimeCoefficient: true,
        startDate: true,
        endDate: true,
        lecturerName: true,
        isOfficialStandard: true,
        facultyApproved: true,
        trainingApproved: true,
        officeApproved: true,
        notes: true,
        firstLecturerId: true,
        secondLecturerId: true,
        firstVisitingLecturerId: true,
        secondVisitingLecturerId: true,
        isFirstVisitingLecturer: true,
        isSecondVisitingLecturer: true,
        educationalSystem: {
          id: true,
          educationLevels: true,
          tuitions: true,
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
        academicYear: {
          id: true,
          yearCode: true,
        },
        course: {
          id: true,
          courseCode: true,
          courseName: true,
          facultyDepartment: {
            id: true,
            name: true,
            code: true,
          },
        },
        facultyDepartment: {
          id: true,
          name: true,
          code: true,
        },
      },
      skip,
      take: limit,
      order: {
        className: 'ASC',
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

  async deleteByFilters(filters: DeleteStandardByFiltersDto): Promise<void> {
    try {
      await this.dataSource.transaction(async (manager) => {
        const standards = await manager.find(StandardEntity, {
          where: {
            courseId: filters.courseId || undefined,
            academicYearId: filters.academicYearId || undefined,
            semester: filters.semester || undefined,
            facultyDepartmentId: filters.facultyDepartmentId || undefined,
            educationalSystemId: filters.educationalSystemId || undefined,
            isOfficialStandard: false,
          },
        });

        if (standards.length === 0) {
          throw new NotFoundException('Không tìm thấy quy chuẩn nào');
        }

        await manager.remove(StandardEntity, standards);
      });
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      Logger.error('Lỗi xóa quy chuẩn', error);
      throw new BadRequestException('Lỗi xóa quy chuẩn');
    }
  }

  async findOne(id: string): Promise<StandardEntity> {
    const standard = await this.standardRepository.findOne({
      where: { id },
      relations: {
        course: {
          facultyDepartment: true,
        },
        academicYear: true,
      },
    });

    if (!standard) {
      throw new NotFoundException('Không tìm thấy quy chuẩn');
    }

    return standard;
  }

  async update(
    id: string,
    updateStandardDto: UpdateStandardDto,
  ): Promise<StandardEntity> {
    const standard = await this.standardRepository.findOne({
      where: { id, isOfficialStandard: false },
    });

    if (!standard) {
      throw new NotFoundException('Không tìm thấy quy chuẩn');
    }

    const {
      courseId,
      academicYearId,
      facultyDepartmentId,
      actualHours,
      studentCount,
      className,
      semester,
      ...rest
    } = updateStandardDto;

    // Check for duplicate combination if className, semester, or academicYearId changes
    if (
      (className && className !== standard.className) ||
      (semester && semester !== standard.semester) ||
      (academicYearId && academicYearId !== standard.academicYearId)
    ) {
      const duplicateCheckClassName = className || standard.className;
      const duplicateCheckSemester = semester || standard.semester;
      const duplicateCheckAcademicYearId =
        academicYearId || standard.academicYearId;

      const existingStandard = await this.standardRepository.findOne({
        where: {
          className: duplicateCheckClassName,
          semester: duplicateCheckSemester,
          academicYearId: duplicateCheckAcademicYearId || undefined,
          id: Not(id), // Exclude current standard
        },
      });

      if (existingStandard) {
        throw new ConflictException(
          `Quy chuẩn đã tồn tại cho lớp "${duplicateCheckClassName}" trong kì học ${duplicateCheckSemester} năm học này`,
        );
      }
    }

    // Update student count and crowd class coefficient if student count changes
    if (studentCount !== undefined && studentCount !== standard.studentCount) {
      standard.studentCount = studentCount;
      // Update HSLĐ based on student count
      const crowdClassCoefficientConvention =
        await this.settingsHelperService.getCrowdedClassCoefficient();
      standard.crowdClassCoefficient =
        calculateCrowdClassCoefficientWithConvention(
          studentCount,
          crowdClassCoefficientConvention,
        );
    }

    // Batch check for academic year and course if needed
    const entitiesToCheck: Promise<any>[] = [];

    if (academicYearId && academicYearId !== standard.academicYearId) {
      entitiesToCheck.push(
        this.academicYearRepository
          .findOne({ where: { id: academicYearId } })
          .then((year) => {
            if (!year) throw new NotFoundException('Năm học không tồn tại');
            standard.academicYearId = year.id;
            standard.academicYear = year;
          }),
      );
    }

    if (courseId && courseId !== standard.courseId) {
      entitiesToCheck.push(
        this.courseRepository
          .findOne({ where: { id: courseId } })
          .then((course) => {
            if (!course) throw new NotFoundException('Học phần không tồn tại');
            standard.courseId = course.id;
            standard.course = course;
          }),
      );
    }

    if (
      facultyDepartmentId &&
      facultyDepartmentId !== standard.facultyDepartmentId
    ) {
      entitiesToCheck.push(
        this.facultyDepartmentRepository
          .findOne({ where: { id: facultyDepartmentId } })
          .then((facultyDepartment) => {
            if (!facultyDepartment)
              throw new NotFoundException('Khoa/phòng ban không tồn tại');
            standard.facultyDepartmentId = facultyDepartment.id;
            standard.facultyDepartment = facultyDepartment;
          }),
      );
    }

    if (entitiesToCheck.length > 0) {
      await Promise.all(entitiesToCheck);
    }

    // Update actual hours if provided
    if (actualHours !== undefined) {
      standard.actualHours = actualHours;
    }

    // Recalculate standard hours if all required fields are available
    // Kiểm tra cả giá trị 0 vì 0 có thể là giá trị hợp lệ
    if (
      standard.actualHours !== undefined &&
      standard.actualHours !== null &&
      standard.crowdClassCoefficient !== undefined &&
      standard.crowdClassCoefficient !== null &&
      standard.overtimeCoefficient !== undefined &&
      standard.overtimeCoefficient !== null
    ) {
      standard.standardHours =
        standard.actualHours *
        standard.crowdClassCoefficient *
        standard.overtimeCoefficient;
    }

    // Update remaining fields
    if (className) standard.className = className;
    if (semester) standard.semester = semester;

    Object.assign(standard, rest);
    return await this.standardRepository.save(standard);
  }

  async updateNotes(
    id: string,
    updateNotesDto: { notes?: string },
  ): Promise<StandardEntity> {
    const standard = await this.standardRepository.findOne({
      where: { id },
    });

    if (!standard) {
      throw new NotFoundException('Không tìm thấy quy chuẩn');
    }

    // Cập nhật ghi chú
    standard.notes =
      updateNotesDto.notes !== undefined ? updateNotesDto.notes : '';

    return await this.standardRepository.save(standard);
  }

  async batchUpdateExpectedStandards(dto: {
    facultyDepartmentId?: string;
    courseId?: string;
    academicYearId?: string;
    semester?: any;
    startDate?: string;
    endDate?: string;
  }): Promise<{
    updatedCount: number;
    message: string;
  }> {
    const {
      facultyDepartmentId,
      courseId,
      academicYearId,
      semester,
      startDate,
      endDate,
    } = dto;

    // Kiểm tra ít nhất một trường cần cập nhật được cung cấp
    if (!startDate && !endDate) {
      throw new BadRequestException(
        'Phải cung cấp ít nhất một trong hai trường: startDate hoặc endDate',
      );
    }

    // Build filter conditions
    const whereConditions: any = {
      isOfficialStandard: false, // Chỉ cập nhật quy chuẩn dự kiến
    };

    if (facultyDepartmentId) {
      whereConditions.facultyDepartmentId = facultyDepartmentId;
    }

    if (courseId) {
      whereConditions.courseId = courseId;
    }

    if (academicYearId) {
      whereConditions.academicYearId = academicYearId;
    }

    if (semester) {
      whereConditions.semester = semester;
    }

    // Tìm tất cả quy chuẩn dự kiến phù hợp với filter
    const standards = await this.standardRepository.find({
      where: whereConditions,
    });

    if (standards.length === 0) {
      return {
        updatedCount: 0,
        message:
          'Không tìm thấy quy chuẩn dự kiến nào phù hợp với điều kiện lọc',
      };
    }

    // Cập nhật các trường cho tất cả standards tìm được
    for (const standard of standards) {
      if (startDate) {
        standard.startDate = new Date(startDate);
      }
      if (endDate) {
        standard.endDate = new Date(endDate);
      }
    }

    // Lưu tất cả thay đổi
    await this.standardRepository.save(standards);

    return {
      updatedCount: standards.length,
      message: `Đã cập nhật thành công ${standards.length} quy chuẩn dự kiến`,
    };
  }

  async remove(id: string): Promise<void> {
    const standard = await this.standardRepository.findOne({
      where: { id, isOfficialStandard: false },
    });

    if (!standard) {
      throw new NotFoundException('Không tìm thấy quy chuẩn');
    }

    await this.standardRepository.delete(standard.id);
  }

  /**
   * Cập nhật quy chuẩn chính thức
   * Chỉ cho phép cập nhật: giảng viên, khoa, hệ đào tạo, ngày bắt đầu, ngày kết thúc
   * Giảng viên chỉ có thể là người có trong lecturerName (TKB)
   * Số lượng giảng viên: Cao học/NCS = 2, còn lại = 1
   */
  async updateOfficialStandard(
    id: string,
    updateDto: UpdateOfficialStandardDto,
  ): Promise<StandardEntity> {
    // Tìm quy chuẩn
    const standard = await this.standardRepository.findOne({
      where: { id },
      relations: {
        course: true,
        academicYear: true,
        facultyDepartment: true,
        educationalSystem: true,
      },
    });

    if (!standard) {
      throw new NotFoundException('Không tìm thấy quy chuẩn');
    }

    // Kiểm tra xem có phải quy chuẩn chính thức không
    if (!standard.isOfficialStandard) {
      throw new ConflictException(
        'Chỉ có thể cập nhật quy chuẩn đã được ban hành chính thức',
      );
    }

    // Parse danh sách giảng viên được phép từ TKB
    const allowedLecturers = parseAllowedLecturers(standard.lecturerName);

    // Lấy educational system để kiểm tra số lượng giảng viên
    let educationalSystem = standard.educationalSystem;
    if (updateDto.educationalSystemId !== undefined) {
      if (updateDto.educationalSystemId) {
        const newSystem = await this.educationalSystemRepository.findOne({
          where: { id: updateDto.educationalSystemId },
        });
        if (newSystem) {
          educationalSystem = newSystem;
        }
      } else {
        educationalSystem = null;
      }
    }

    // Kiểm tra số lượng giảng viên theo hệ đào tạo
    const allowTwoLecturers =
      educationalSystem &&
      (educationalSystem.educationLevels === EducationLevels.GraduateSchool ||
        educationalSystem.educationLevels === EducationLevels.PhdStudent);

    // Đếm số giảng viên đang cập nhật
    let lecturerCount = 0;
    if (updateDto.firstLecturerId !== undefined) {
      lecturerCount = updateDto.firstLecturerId ? 1 : 0;
    } else if (standard.firstLecturerId || standard.firstVisitingLecturerId) {
      lecturerCount = 1;
    }

    if (updateDto.secondLecturerId !== undefined) {
      if (updateDto.secondLecturerId) lecturerCount++;
    } else if (standard.secondLecturerId || standard.secondVisitingLecturerId) {
      if (lecturerCount > 0) lecturerCount++;
    }

    // Validate số lượng giảng viên
    if (!allowTwoLecturers && lecturerCount > 1) {
      throw new ConflictException(
        `Hệ đào tạo "${educationalSystem?.nameClass || 'Đại học'}" chỉ cho phép tối đa 1 giảng viên`,
      );
    }

    if (
      !allowTwoLecturers &&
      updateDto.secondLecturerId !== undefined &&
      updateDto.secondLecturerId !== null
    ) {
      throw new ConflictException(
        `Hệ đào tạo "${educationalSystem?.nameClass || 'Đại học'}" không cho phép có giảng viên phụ`,
      );
    }

    // Batch validate các ID nếu được cung cấp
    const validationPromises: Promise<any>[] = [];

    // Validate firstLecturerId
    if (updateDto.firstLecturerId !== undefined) {
      if (updateDto.firstLecturerId === null) {
        // Xóa giảng viên chính
        standard.firstLecturerId = null;
        standard.firstLecturer = null;
        standard.firstVisitingLecturerId = null;
        standard.firstVisitingLecturer = null;
        standard.isFirstVisitingLecturer = false;
      } else {
        // Có ID giảng viên, kiểm tra loại dựa vào isFirstVisitingLecturer
        const isVisiting = updateDto.isFirstVisitingLecturer === true;

        if (isVisiting) {
          // Là giảng viên mời
          validationPromises.push(
            this.visitingLecturerRepository
              .findOne({ where: { id: updateDto.firstLecturerId } })
              .then((lecturer) => {
                if (!lecturer) {
                  throw new NotFoundException(
                    'Giảng viên mời chính không tồn tại',
                  );
                }
                // Kiểm tra giảng viên có trong danh sách TKB không
                if (
                  !isLecturerAllowed(lecturer.fullName, allowedLecturers, true)
                ) {
                  throw new ConflictException(
                    `Giảng viên "${lecturer.fullName}" không có trong danh sách giảng viên theo thời khóa biểu`,
                  );
                }
                standard.firstVisitingLecturerId = lecturer.id;
                standard.firstVisitingLecturer = lecturer;
                standard.firstLecturerId = null;
                standard.isFirstVisitingLecturer = true;
              }),
          );
        } else {
          // Là giảng viên cơ hữu
          validationPromises.push(
            this.userRepository
              .findOne({ where: { id: updateDto.firstLecturerId } })
              .then((user) => {
                if (!user) {
                  throw new NotFoundException(
                    'Giảng viên cơ hữu chính không tồn tại',
                  );
                }
                // Kiểm tra giảng viên có trong danh sách TKB không
                if (
                  !isLecturerAllowed(user.fullName, allowedLecturers, false)
                ) {
                  throw new ConflictException(
                    `Giảng viên "${user.fullName}" không có trong danh sách giảng viên theo thời khóa biểu`,
                  );
                }
                standard.firstLecturerId = user.id;
                standard.firstVisitingLecturerId = null;
                standard.isFirstVisitingLecturer = false;
              }),
          );
        }
      }
    }

    // Validate secondLecturerId
    if (updateDto.secondLecturerId !== undefined) {
      if (updateDto.secondLecturerId === null) {
        // Xóa giảng viên phụ
        standard.secondLecturerId = null;
        standard.secondLecturer = null;
        standard.secondVisitingLecturerId = null;
        standard.secondVisitingLecturer = null;
        standard.isSecondVisitingLecturer = false;
      } else {
        // Có ID giảng viên, kiểm tra loại dựa vào isSecondVisitingLecturer
        const isVisiting = updateDto.isSecondVisitingLecturer === true;

        if (isVisiting) {
          // Là giảng viên mời
          validationPromises.push(
            this.visitingLecturerRepository
              .findOne({ where: { id: updateDto.secondLecturerId } })
              .then((lecturer) => {
                if (!lecturer) {
                  throw new NotFoundException(
                    'Giảng viên mời phụ không tồn tại',
                  );
                }
                // Kiểm tra giảng viên có trong danh sách TKB không
                if (
                  !isLecturerAllowed(lecturer.fullName, allowedLecturers, true)
                ) {
                  throw new ConflictException(
                    `Giảng viên "${lecturer.fullName}" không có trong danh sách giảng viên theo thời khóa biểu`,
                  );
                }
                standard.secondVisitingLecturerId = lecturer.id;
                standard.secondVisitingLecturer = lecturer;
                standard.secondLecturerId = null;
                standard.isSecondVisitingLecturer = true;
              }),
          );
        } else {
          // Là giảng viên cơ hữu
          validationPromises.push(
            this.userRepository
              .findOne({ where: { id: updateDto.secondLecturerId } })
              .then((user) => {
                if (!user) {
                  throw new NotFoundException(
                    'Giảng viên cơ hữu phụ không tồn tại',
                  );
                }
                // Kiểm tra giảng viên có trong danh sách TKB không
                if (
                  !isLecturerAllowed(user.fullName, allowedLecturers, false)
                ) {
                  throw new ConflictException(
                    `Giảng viên "${user.fullName}" không có trong danh sách giảng viên theo thời khóa biểu`,
                  );
                }
                standard.secondLecturerId = user.id;
                standard.secondLecturer = user;
                standard.secondVisitingLecturerId = null;
                standard.isSecondVisitingLecturer = false;
              }),
          );
        }
      }
    }

    // Validate facultyDepartmentId
    if (updateDto.facultyDepartmentId !== undefined) {
      if (updateDto.facultyDepartmentId === null) {
        standard.facultyDepartmentId = null;
        standard.facultyDepartment = null;
      } else {
        validationPromises.push(
          this.facultyDepartmentRepository
            .findOne({ where: { id: updateDto.facultyDepartmentId } })
            .then((department) => {
              if (!department) {
                throw new NotFoundException('Khoa/phòng ban không tồn tại');
              }
              standard.facultyDepartmentId = department.id;
              standard.facultyDepartment = department;
            }),
        );
      }
    }

    // Validate educationalSystemId
    if (updateDto.educationalSystemId !== undefined) {
      if (updateDto.educationalSystemId === null) {
        standard.educationalSystemId = null;
        standard.educationalSystem = null;
      } else {
        validationPromises.push(
          this.educationalSystemRepository
            .findOne({ where: { id: updateDto.educationalSystemId } })
            .then((system) => {
              if (!system) {
                throw new NotFoundException('Hệ đào tạo không tồn tại');
              }
              standard.educationalSystemId = system.id;
              standard.educationalSystem = system;
            }),
        );
      }
    }

    // Chờ tất cả validation hoàn thành
    if (validationPromises.length > 0) {
      await Promise.all(validationPromises);
    }

    // Cập nhật ngày bắt đầu và ngày kết thúc
    if (updateDto.startDate !== undefined) {
      standard.startDate =
        updateDto.startDate === null ? null : new Date(updateDto.startDate);
    }

    if (updateDto.endDate !== undefined) {
      standard.endDate =
        updateDto.endDate === null ? null : new Date(updateDto.endDate);
    }

    // Lưu thay đổi
    return await this.standardRepository.save(standard);
  }

  async uploadFromWord(uploadDto: StandardUploadDto): Promise<{
    success: number;
    skipped: number;
    errors: Array<{ row: number; data: StandardUploadDataDto; error: string }>;
  }> {
    const results = {
      success: 0,
      skipped: 0,
      errors: [] as Array<{
        row: number;
        data: StandardUploadDataDto;
        error: string;
      }>,
    };

    await this.dataSource.transaction(async (manager) => {
      // Pre-load all needed data to minimize queries
      const courseCodeSet = new Set<string>();
      const courseNameSet = new Set<string>();
      const yearIdSet = new Set<string>();

      for (const item of uploadDto.data) {
        if (item.courseCode) {
          courseCodeSet.add(item.courseCode);
        }
        if (item.academicYearId) {
          yearIdSet.add(item.academicYearId);
        }
        // Extract course name for pre-loading
        const courseName = item.className
          .replace(/(-\d+-\d+.*|\(.*)$/, '')
          .trim();
        courseNameSet.add(courseName);
      }

      // Batch load existing courses and academic years
      const [existingCoursesByCodes, existingCoursesByNames, existingYears] =
        await Promise.all([
          courseCodeSet.size > 0
            ? manager.find(CourseEntity, {
                where: { courseCode: In(Array.from(courseCodeSet)) },
              })
            : Promise.resolve([]),
          courseNameSet.size > 0
            ? manager.find(CourseEntity, {
                where: { courseName: In(Array.from(courseNameSet)) },
                order: { createdAt: 'ASC' },
              })
            : Promise.resolve([]),
          yearIdSet.size > 0
            ? manager.find(AcademicYearEntity, {
                where: { yearCode: In(Array.from(yearIdSet)) },
              })
            : Promise.resolve([]),
        ]);

      const courseByCodeMap = new Map(
        existingCoursesByCodes.map((c) => [c.courseCode, c]),
      );
      // Create a map for courses by name+semester+credits
      const courseByNameMap = new Map<string, CourseEntity[]>();
      existingCoursesByNames.forEach((c) => {
        const key = `${c.courseName}|${c.semester}|${c.credits || 0}`;
        if (!courseByNameMap.has(key)) {
          courseByNameMap.set(key, []);
        }
        courseByNameMap.get(key)!.push(c);
      });
      const yearMap = new Map(existingYears.map((y) => [y.yearCode, y]));

      // Load crowd class coefficient convention once (used for all rows)
      const crowdClassCoefficientConvention =
        await this.settingsHelperService.getCrowdedClassCoefficient();

      // Prepare entities to batch insert
      const coursesToInsert: CourseEntity[] = [];
      const yearsToInsert: AcademicYearEntity[] = [];
      const standardsToProcess: Array<{
        index: number;
        data: StandardUploadDataDto;
        dto: CreateStandardDto;
      }> = [];

      // Process each row
      for (const [index, item] of uploadDto.data.entries()) {
        try {
          // Parse semester from item.semester string or calculate from dates
          let semester: KyHoc;
          if (item.semester) {
            semester = this.parseSemesterString(item.semester);
          } else if (item.startDate && item.endDate) {
            semester = getSemester(item.startDate, item.endDate);
          } else {
            throw new Error('Thiếu thông tin kỳ học');
          }

          let courseId: string | undefined;
          let academicYearId: string | undefined;

          // Extract course name from className
          const courseName = item.className
            .replace(/(-\d+-\d+.*|\(.*)$/, '')
            .trim();

          // Try to find existing course by courseName, semester, and credits
          const courseKey = `${courseName}|${semester}|${item.credits || 0}`;
          let course: CourseEntity | undefined;

          // First, try to find in pre-loaded courses by name
          const coursesByName = courseByNameMap.get(courseKey);
          if (coursesByName && coursesByName.length > 0) {
            course = coursesByName[0]; // Take the first one
          }

          // If not found by name and courseCode is provided, try by courseCode
          if (!course && item.courseCode) {
            course = courseByCodeMap.get(item.courseCode);
            if (!course) {
              // Create new course if not exists
              course = manager.create(CourseEntity, {
                courseCode: item.courseCode,
                courseName,
                credits: item.credits || 0,
                semester,
              });
              coursesToInsert.push(course);
              courseByCodeMap.set(item.courseCode, course);
              // Also add to name map for future reference
              if (!courseByNameMap.has(courseKey)) {
                courseByNameMap.set(courseKey, []);
              }
              courseByNameMap.get(courseKey)!.push(course);
            }
          }

          // Set courseId if course is found
          if (course) {
            courseId = course.id;
          }

          // Handle academic year - only if academicYearId is provided
          if (item.academicYearId) {
            let year = yearMap.get(item.academicYearId);
            if (!year) {
              year = manager.create(AcademicYearEntity, {
                yearCode: item.academicYearId,
              });
              yearsToInsert.push(year);
              yearMap.set(item.academicYearId, year);
            }
            academicYearId = year.id;
          }

          // Calculate crowdClassCoefficient and standardHours
          let crowdClassCoefficient: number | undefined;
          let standardHours: number | undefined;

          if (item.studentCount && item.studentCount > 0) {
            crowdClassCoefficient =
              calculateCrowdClassCoefficientWithConvention(
                item.studentCount,
                crowdClassCoefficientConvention,
              );
          }

          // Calculate standardHours if all required fields are present
          if (
            item.actualHours &&
            item.actualHours > 0 &&
            crowdClassCoefficient &&
            item.overtimeCoefficient &&
            item.overtimeCoefficient > 0
          ) {
            standardHours =
              item.actualHours *
              crowdClassCoefficient *
              item.overtimeCoefficient;
          }

          const createDto: CreateStandardDto = {
            className: item.className,
            semester,
            classType: item.classType,
            studentCount: item.studentCount,
            crowdClassCoefficient,
            actualHours: item.actualHours,
            overtimeCoefficient: item.overtimeCoefficient,
            standardHours,
            lecturerName: item.lecturerName,
            startDate: item.startDate,
            endDate: item.endDate,
            courseId,
            academicYearId,
            facultyDepartmentId: course?.facultyDepartmentId || undefined,
          };

          standardsToProcess.push({ index, data: item, dto: createDto });
        } catch (error: any) {
          results.errors.push({
            row: index + 1,
            data: item,
            error: error.message,
          });
        }
      }

      // Batch insert new courses and years
      if (coursesToInsert.length > 0) {
        const savedCourses = await manager.save(CourseEntity, coursesToInsert);
        savedCourses.forEach((c) => {
          if (c.courseCode) {
            courseByCodeMap.set(c.courseCode, c);
          }
          const key = `${c.courseName}|${c.semester}|${c.credits || 0}`;
          if (!courseByNameMap.has(key)) {
            courseByNameMap.set(key, []);
          }
          courseByNameMap.get(key)!.push(c);
        });
      }

      if (yearsToInsert.length > 0) {
        const savedYears = await manager.save(
          AcademicYearEntity,
          yearsToInsert,
        );
        savedYears.forEach((y) => yearMap.set(y.yearCode, y));
      }

      // Update academicYearId first for all items
      for (const { data, dto } of standardsToProcess) {
        if (data.academicYearId && yearMap.has(data.academicYearId)) {
          dto.academicYearId = yearMap.get(data.academicYearId)!.id;
        }
      }

      // Batch check for existing standards to avoid duplicates
      const existingStandardsMap = new Map<string, StandardEntity>();

      if (standardsToProcess.length > 0) {
        const standardsToCheck = standardsToProcess.map((item) => ({
          className: item.dto.className,
          semester: item.dto.semester,
          academicYearId: item.dto.academicYearId,
        }));

        // Build query to check all at once
        const existingStandards = await manager
          .createQueryBuilder(StandardEntity, 'standard')
          .where(
            standardsToCheck
              .map(
                (_, i) =>
                  `(standard.className = :className${i} AND standard.semester = :semester${i} AND standard.academicYearId ${standardsToCheck[i].academicYearId ? `= :academicYearId${i}` : 'IS NULL'})`,
              )
              .join(' OR '),
            standardsToCheck.reduce(
              (params, item, i) => ({
                ...params,
                [`className${i}`]: item.className,
                [`semester${i}`]: item.semester,
                ...(item.academicYearId
                  ? { [`academicYearId${i}`]: item.academicYearId }
                  : {}),
              }),
              {},
            ),
          )
          .getMany();

        // Map existing standards for quick lookup
        existingStandards.forEach((standard) => {
          const key = `${standard.className}|${standard.semester}|${standard.academicYearId || 'null'}`;
          existingStandardsMap.set(key, standard);
        });
      }

      // Create standards (skip if exists)
      for (const { index, data, dto } of standardsToProcess) {
        try {
          // Check if already exists
          const existingKey = `${dto.className}|${dto.semester}|${dto.academicYearId || 'null'}`;
          if (existingStandardsMap.has(existingKey)) {
            results.skipped++;
            continue; // Skip this record
          }

          await this.createWithManager(dto, manager);
          results.success++;
        } catch (error: any) {
          // Check if it's a duplicate key error (backup check)
          if (
            error.code === '23505' ||
            error.message?.includes('duplicate') ||
            error.message?.includes('already exists')
          ) {
            results.skipped++;
          } else {
            results.errors.push({
              row: index + 1,
              data,
              error: error.message,
            });
          }
        }
      }
    });

    return results;
  }

  private parseSemesterString(semesterStr: string): KyHoc {
    const normalized = semesterStr.toLowerCase().trim();

    if (normalized.includes('1.1') || normalized.includes('học kỳ 1.1')) {
      return KyHoc.KI_1_1;
    } else if (
      normalized.includes('1.2') ||
      normalized.includes('học kỳ 1.2')
    ) {
      return KyHoc.KI_1_2;
    } else if (
      normalized.includes('2.1') ||
      normalized.includes('học kỳ 2.1')
    ) {
      return KyHoc.KI_2_1;
    } else if (
      normalized.includes('2.2') ||
      normalized.includes('học kỳ 2.2')
    ) {
      return KyHoc.KI_2_2;
    } else if (normalized.includes('kỳ 1') || normalized.includes('học kỳ 1')) {
      return KyHoc.KI_1_1;
    } else if (normalized.includes('kỳ 2') || normalized.includes('học kỳ 2')) {
      return KyHoc.KI_2_1;
    }

    // Default to KI_1_1 if cannot parse
    return KyHoc.KI_1_1;
  }

  /**
   * Chuyển quy chuẩn dự kiến sang quy chuẩn chính thức
   */
  async publishOfficialStandards(dto: PublishOfficialStandardsDto): Promise<{
    success: number;
    failed: number;
    errors: Array<{ standardId: string; className: string; error: string }>;
  }> {
    const results = {
      success: 0,
      failed: 0,
      errors: [] as Array<{
        standardId: string;
        className: string;
        error: string;
      }>,
    };

    return await this.dataSource.transaction(async (manager) => {
      // Lấy tất cả quy chuẩn dự kiến theo filter
      const whereConditions: any = {
        isOfficialStandard: false,
      };

      if (dto.academicYearId) {
        whereConditions.academicYearId = dto.academicYearId;
      }

      if (dto.semester) {
        whereConditions.semester = dto.semester;
      }

      const standards = await manager.find(StandardEntity, {
        where: whereConditions,
        relations: {
          course: {
            facultyDepartment: true,
          },
        },
      });

      if (standards.length === 0) {
        return results;
      }

      // Pre-load tất cả educational systems để tối ưu
      const allEducationalSystems = await manager.find(EducationalSystemEntity);

      // Tạo map để tra cứu nhanh theo code
      const educationalSystemMap = new Map<string, EducationalSystemEntity>();
      allEducationalSystems.forEach((sys) => {
        sys.code.forEach((code) => {
          educationalSystemMap.set(code.toUpperCase(), sys);
        });
      });

      // Load TẤT CẢ giảng viên cơ hữu và giảng viên mời để dùng fuzzy matching
      // Không query theo tên cụ thể vì tên trong TKB có thể viết tắt
      const [users, visitingLecturers] = await Promise.all([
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

      // Tạo map với key là fullName đã normalize để tìm kiếm nhanh hơn
      const userMap = new Map(
        users.map((u) => [normalizeLecturerName(u.fullName), u]),
      );
      const visitingLecturerMap = new Map(
        visitingLecturers.map((v) => [normalizeLecturerName(v.fullName), v]),
      );

      // Xử lý từng quy chuẩn
      const standardsToUpdate: StandardEntity[] = [];

      for (const standard of standards) {
        try {
          // 1. Parse educational system từ className trước
          const educationalSystem = extractEducationalSystem(
            standard.className,
            educationalSystemMap,
          );

          // 2. Xử lý giảng viên với educational system
          const lecturerInfo = assignLecturers(
            standard.lecturerName,
            userMap,
            visitingLecturerMap,
            educationalSystem,
          );

          // 3. Lấy khoa từ course hoặc giảng viên đầu tiên
          if (!standard.facultyDepartmentId) {
            standard.facultyDepartmentId =
              lecturerInfo.firstFacultyDepartmentId ||
              standard.course?.facultyDepartmentId ||
              null;
          }

          // 4. Assign values
          standard.firstLecturerId = lecturerInfo.firstLecturerId;
          standard.firstVisitingLecturerId =
            lecturerInfo.firstVisitingLecturerId;
          standard.isFirstVisitingLecturer =
            lecturerInfo.isFirstVisitingLecturer;

          standard.secondLecturerId = lecturerInfo.secondLecturerId;
          standard.secondVisitingLecturerId =
            lecturerInfo.secondVisitingLecturerId;
          standard.isSecondVisitingLecturer =
            lecturerInfo.isSecondVisitingLecturer;

          standard.educationalSystemId = educationalSystem?.id || null;
          standard.isOfficialStandard = true;

          standardsToUpdate.push(standard);
          results.success++;
        } catch (error: any) {
          results.failed++;
          results.errors.push({
            standardId: standard.id,
            className: standard.className,
            error: error.message,
          });
        }
      }

      // Batch update tất cả quy chuẩn
      if (standardsToUpdate.length > 0) {
        await manager.save(StandardEntity, standardsToUpdate);
      }

      return results;
    });
  }

  // ============ APPROVAL WORKFLOW METHODS ============

  // Khoa chỉ có thể duyệt khi quy chuẩn chưa được duyệt
  async batchFacultyApprove(dto: BatchApprovalActionDto): Promise<{
    success: number;
    failed: number;
    errors: Array<{ standardId: string; className: string; error: string }>;
  }> {
    const results = {
      success: 0,
      failed: 0,
      errors: [] as Array<{
        standardId: string;
        className: string;
        error: string;
      }>,
    };

    return await this.dataSource.transaction(async (manager) => {
      const ids = new Set(dto.standards.map((s) => s.id));
      const standards = await manager.find(StandardEntity, {
        where: {
          id: In(Array.from(ids)),
          isOfficialStandard: true,
          facultyApproved: false,
          trainingApproved: false,
          officeApproved: false,
        },
        select: {
          id: true,
          isOfficialStandard: true,
          facultyApproved: true,
          trainingApproved: true,
          officeApproved: true,
          className: true,
          notes: true,
        },
      });

      if (standards.length === 0) {
        throw new NotFoundException('Không tìm thấy quy chuẩn nào');
      }

      if (standards.length !== ids.size) {
        throw new BadRequestException('Danh sách ID quy chuẩn không hợp lệ');
      }

      const standardsToUpdate: StandardEntity[] = [];
      for (const standard of standards) {
        try {
          standard.facultyApproved =
            dto.standards.find((s) => s.id === standard.id)?.facultyApproved ===
            true;
          standard.notes =
            dto.standards.find((s) => s.id === standard.id)?.notes ||
            standard.notes;
          standardsToUpdate.push(standard);
          results.success++;
        } catch (error: any) {
          results.failed++;
          results.errors.push({
            standardId: standard.id,
            className: standard.className,
            error: error.message,
          });
        }
      }

      if (standardsToUpdate.length > 0) {
        await manager.save(StandardEntity, standardsToUpdate);
      }

      return results;
    });
  }

  // Đào tạo có thể duyệt đào tạo khi khoa đã duyệt trước đó, và có thể bỏ duyệt của khoa
  async batchTrainingApprove(dto: BatchApprovalActionDto): Promise<{
    success: number;
    failed: number;
    errors: Array<{ standardId: string; className: string; error: string }>;
  }> {
    const results = {
      success: 0,
      failed: 0,
      errors: [] as Array<{
        standardId: string;
        className: string;
        error: string;
      }>,
    };

    return await this.dataSource.transaction(async (manager) => {
      const ids = new Set(dto.standards.map((s) => s.id));
      const standards = await manager.find(StandardEntity, {
        where: {
          id: In(Array.from(ids)),
          isOfficialStandard: true,
          facultyApproved: true,
          trainingApproved: false,
          officeApproved: false,
        },
        select: {
          id: true,
          isOfficialStandard: true,
          facultyApproved: true,
          trainingApproved: true,
          officeApproved: true,
          className: true,
          notes: true,
        },
      });

      if (standards.length === 0) {
        throw new NotFoundException(
          'Không tìm thấy quy chuẩn nào hoặc quy chuẩn chưa được khoa duyệt trước đó',
        );
      }

      if (standards.length !== ids.size) {
        throw new BadRequestException(
          'Danh sách quy chuẩn không hợp lệ. Đào tạo chỉ có thể duyệt khi khoa đã duyệt trước đó. Vui lòng kiểm tra lại danh sách quy chuẩn',
        );
      }

      const standardsToUpdate: StandardEntity[] = [];
      for (const standard of standards) {
        try {
          standard.facultyApproved =
            dto.standards.find((s) => s.id === standard.id)?.facultyApproved ===
            true;
          standard.trainingApproved =
            dto.standards.find((s) => s.id === standard.id)
              ?.trainingApproved === true;
          standard.notes =
            dto.standards.find((s) => s.id === standard.id)?.notes ||
            standard.notes;
          standardsToUpdate.push(standard);
          results.success++;
        } catch (error: any) {
          results.failed++;
          results.errors.push({
            standardId: standard.id,
            className: standard.className,
            error: error.message,
          });
        }
      }

      if (standardsToUpdate.length > 0) {
        await manager.save(StandardEntity, standardsToUpdate);
      }

      return results;
    });
  }

  // /**
  //  * Khoa duyệt quy chuẩn chính thức
  //  * Có thể duyệt bất cứ lúc nào
  //  */
  // async facultyApprove(
  //   id: string,
  //   approvalDto: ApprovalActionDto,
  // ): Promise<{ message: string; id: string }> {
  //   const standard = await this.standardRepository.findOne({
  //     where: { id, isOfficialStandard: true },
  //   });

  //   if (!standard) {
  //     throw new NotFoundException(
  //       'Không tìm thấy quy chuẩn chính thức hoặc quy chuẩn chưa được ban hành',
  //     );
  //   }

  //   if (standard.officeApproved) {
  //     throw new BadRequestException(
  //       'Quy chuẩn đã được văn phòng duyệt trước đó',
  //     );
  //   }

  //   // Khoa có thể duyệt bất cứ lúc nào
  //   standard.facultyApproved = true;

  //   await this.standardRepository.save(standard);

  //   return { message: 'Khoa đã duyệt quy chuẩn thành công', id };
  // }

  // /**
  //  * Đào tạo duyệt quy chuẩn chính thức
  //  * Phải sau khi khoa đã duyệt
  //  */
  // async trainingApprove(
  //   id: string,
  //   approvalDto: ApprovalActionDto,
  // ): Promise<{ message: string; id: string }> {
  //   const standard = await this.standardRepository.findOne({
  //     where: { id, isOfficialStandard: true },
  //   });

  //   if (!standard) {
  //     throw new NotFoundException(
  //       'Không tìm thấy quy chuẩn chính thức hoặc quy chuẩn chưa được ban hành',
  //     );
  //   }

  //   if (standard.officeApproved) {
  //     throw new BadRequestException(
  //       'Quy chuẩn đã được văn phòng duyệt trước đó',
  //     );
  //   }

  //   // Chỉ được duyệt khi khoa đã duyệt
  //   if (!standard.facultyApproved) {
  //     throw new BadRequestException(
  //       'Chỉ có thể duyệt khi khoa đã duyệt trước đó',
  //     );
  //   }

  //   standard.trainingApproved = true;

  //   await this.standardRepository.save(standard);

  //   return { message: 'Đào tạo đã duyệt quy chuẩn thành công', id };
  // }

  // /**
  //  * Đào tạo bỏ duyệt của Khoa
  //  * Reset cả trạng thái duyệt của Đào tạo
  //  */
  // async trainingRejectFaculty(
  //   id: string,
  //   rejectionDto: RejectionActionDto,
  // ): Promise<{ message: string; id: string }> {
  //   const standard = await this.standardRepository.findOne({
  //     where: { id, isOfficialStandard: true },
  //   });

  //   if (!standard) {
  //     throw new NotFoundException(
  //       'Không tìm thấy quy chuẩn chính thức hoặc quy chuẩn chưa được ban hành',
  //     );
  //   }

  //   if (standard.officeApproved) {
  //     throw new BadRequestException(
  //       'Không thể bỏ duyệt vì quy chuẩn đã được văn phòng duyệt trước đó',
  //     );
  //   }

  //   // Chỉ có thể bỏ duyệt khi Khoa đã được duyệt
  //   if (!standard.facultyApproved) {
  //     throw new BadRequestException(
  //       'Không thể bỏ duyệt vì Khoa chưa được duyệt',
  //     );
  //   }

  //   // Đào tạo bỏ duyệt của Khoa
  //   standard.facultyApproved = false;
  //   // Khi bỏ duyệt Khoa thì reset tất cả các cấp sau
  //   standard.trainingApproved = false;
  //   standard.officeApproved = false;

  //   // Update notes with rejection reason
  //   standard.notes = rejectionDto.notes;

  //   await this.standardRepository.save(standard);

  //   return { message: 'Đào tạo đã bỏ duyệt Khoa', id };
  // }

  /**
   * Văn phòng duyệt hàng loạt quy chuẩn chính thức
   * Duyệt tất cả quy chuẩn đã được đào tạo duyệt theo filter
   */
  async officeApprove(dto: StandardBatchApprovalDto): Promise<{
    success: number;
    failed: number;
    errors: Array<{ standardId: string; className: string; error: string }>;
  }> {
    const results = {
      success: 0,
      failed: 0,
      errors: [] as Array<{
        standardId: string;
        className: string;
        error: string;
      }>,
    };

    return await this.dataSource.transaction(async (manager) => {
      // Build where conditions
      const whereConditions: any = {
        isOfficialStandard: true,
        facultyApproved: true,
        trainingApproved: true,
        officeApproved: false, // Chỉ duyệt những quy chuẩn chưa được văn phòng duyệt
      };

      if (dto.academicYearId) {
        whereConditions.academicYearId = dto.academicYearId;
      }

      if (dto.semester) {
        whereConditions.semester = dto.semester;
      }

      if (dto.facultyDepartmentId) {
        whereConditions.facultyDepartmentId = dto.facultyDepartmentId;
      }

      // Tìm tất cả quy chuẩn đáp ứng điều kiện
      const standards = await manager.find(StandardEntity, {
        where: whereConditions,
      });

      if (standards.length === 0) {
        return results;
      }

      try {
        // Cập nhật tất cả quy chuẩn (batch update)
        standards.forEach((standard) => {
          standard.officeApproved = true;
        });

        // Batch save tất cả quy chuẩn
        await manager.save(StandardEntity, standards);
        results.success = standards.length;
      } catch (error: any) {
        // Nếu batch update fail, fallback về save từng cái
        for (const standard of standards) {
          try {
            standard.officeApproved = true;

            await manager.save(StandardEntity, standard);
            results.success++;
          } catch (itemError: any) {
            results.failed++;
            results.errors.push({
              standardId: standard.id,
              className: standard.className,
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
    rejectionDto: RejectionActionDto,
  ): Promise<{ message: string; id: string }> {
    const standard = await this.standardRepository.findOne({
      where: { id, isOfficialStandard: true },
    });

    if (!standard) {
      throw new NotFoundException(
        'Không tìm thấy quy chuẩn chính thức hoặc quy chuẩn chưa được ban hành',
      );
    }

    // Chỉ có thể bỏ duyệt khi Đào tạo đã được duyệt
    if (!standard.trainingApproved) {
      throw new BadRequestException(
        'Không thể bỏ duyệt vì Đào tạo chưa được duyệt',
      );
    }

    // Văn phòng bỏ duyệt của Đào tạo
    standard.trainingApproved = false;
    // Khi bỏ duyệt Đào tạo thì cũng reset duyệt của Văn phòng
    standard.officeApproved = false;

    // Update notes with rejection reason
    standard.notes = rejectionDto.notes;

    await this.standardRepository.save(standard);

    return { message: 'Văn phòng đã bỏ duyệt Đào tạo', id };
  }
}
