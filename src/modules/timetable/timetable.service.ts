import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { parse } from 'date-fns';
import { AcademicYearEntity } from 'src/database/entities/academic-years.entity';
import { BuildingEntity } from 'src/database/entities/building.entity';
import { ClassroomEntity } from 'src/database/entities/classrooms.entity';
import { CourseEntity } from 'src/database/entities/course.entity';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { FacultyDepartmentEntity } from 'src/database/entities/faculty-department.entity';
import { StandardEntity } from 'src/database/entities/standard.entity';
import { TimeSlotEntity } from 'src/database/entities/timeslot.entity';
import { TimetableEntity } from 'src/database/entities/timetable.entity';
import { CreateStandardDto } from 'src/modules/standard/standard.dto';
import { DayOfWeek } from 'src/shared/enums/day-of-week.enum';
import { EducationLevels } from 'src/shared/enums/education-levels.enum';
import { Location } from 'src/shared/enums/location.enum';
import {
  calculateCrowdClassCoefficientWithConvention,
  extractEducationalSystem,
  normalizeToPgDate,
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
  AddToStandardTimetableDto,
  CreateTimetableDto,
  DeleteTimetableByFiltersDto,
  TimetableConflictCheckDto,
  TimetableQueryDto,
  TimetableUploadDataDto,
  TimetableUploadDto,
  UpdateTimetableDto,
} from './timetable.dto';

@Injectable()
export class TimetableService {
  constructor(
    @InjectRepository(TimetableEntity)
    private readonly timetableRepository: Repository<TimetableEntity>,
    @InjectRepository(CourseEntity)
    private readonly courseRepository: Repository<CourseEntity>,
    @InjectRepository(AcademicYearEntity)
    private readonly academicYearRepository: Repository<AcademicYearEntity>,
    @InjectRepository(FacultyDepartmentEntity)
    private readonly facultyDepartmentRepository: Repository<FacultyDepartmentEntity>,
    @InjectRepository(EducationalSystemEntity)
    private readonly educationalSystemRepository: Repository<EducationalSystemEntity>,
    @InjectRepository(StandardEntity)
    private readonly standardRepository: Repository<StandardEntity>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly settingsHelperService: SettingsHelperService,
  ) {}

  private async createWithManager(
    createTimetableDto: CreateTimetableDto,
    manager: EntityManager,
  ): Promise<TimetableEntity> {
    const { detailTimeSlots = [], ...timetableData } = createTimetableDto;

    // Check for duplicate combination of className, semester, academicYearId
    const existingTimetable = await manager.findOne(TimetableEntity, {
      where: {
        className: createTimetableDto.className,
        semester: createTimetableDto.semester,
        academicYearId: createTimetableDto.academicYearId,
      },
    });

    if (existingTimetable) {
      throw new ConflictException(
        `Thời khóa biểu đã tồn tại cho lớp "${createTimetableDto.className}" trong kì học ${createTimetableDto.semester} năm học này`,
      );
    }

    // Batch check conflicts for real rooms only
    const realRoomSlots = detailTimeSlots.filter((slot) =>
      /^[0-9]/.test(slot.roomName),
    );

    if (realRoomSlots.length > 0) {
      // Build a single query to check all conflicts at once
      const conflictConditions = realRoomSlots.map((slot) => ({
        ...slot,
        buildingName: slot.buildingName || 'Chung',
      }));

      const conflicts = await this.batchCheckConflicts(
        conflictConditions,
        manager,
      );
      if (conflicts.length > 0) {
        throw new ConflictException(
          `Phòng học đã có lịch trùng với thời gian này (Trùng với: ${conflicts.map((c) => c.timetable?.className).join(', ')})`,
        );
      }
    }

    // Save timetable first
    const timetable = manager.create(TimetableEntity, timetableData);
    const savedTimetable = await manager.save(TimetableEntity, timetable);

    if (detailTimeSlots.length === 0) {
      return savedTimetable;
    }

    // Prepare unique building and classroom names
    const buildingClassroomMap = new Map<string, Set<string>>();

    for (const slot of detailTimeSlots) {
      const buildingName =
        slot.buildingName && slot.buildingName.trim() !== ''
          ? slot.buildingName.trim()
          : 'Chung';
      const roomName = slot.roomName.trim();

      if (!buildingClassroomMap.has(buildingName)) {
        buildingClassroomMap.set(buildingName, new Set());
      }
      buildingClassroomMap.get(buildingName)!.add(roomName);
    }

    // Batch load all needed buildings with classrooms
    const buildingNames = Array.from(buildingClassroomMap.keys());
    const existingBuildings = await manager.find(BuildingEntity, {
      where: { name: In(buildingNames) },
      relations: { classrooms: true },
    });

    const buildingMap = new Map<string, BuildingEntity>();
    existingBuildings.forEach((b) => buildingMap.set(b.name, b));

    // Prepare buildings and classrooms to insert
    const buildingsToInsert: BuildingEntity[] = [];
    const newClassroomsPerBuilding: Array<{
      buildingName: string;
      roomNames: string[];
    }> = [];

    for (const [buildingName, roomNames] of buildingClassroomMap) {
      let building = buildingMap.get(buildingName);

      if (!building) {
        building = manager.create(BuildingEntity, { name: buildingName });
        buildingsToInsert.push(building);
        building.classrooms = [];
      }

      const existingRoomNames = new Set(
        (building.classrooms || []).map((c) => c.name),
      );

      const newRoomNames: string[] = [];
      for (const roomName of roomNames) {
        if (!existingRoomNames.has(roomName)) {
          newRoomNames.push(roomName);
        }
      }

      if (newRoomNames.length > 0) {
        newClassroomsPerBuilding.push({
          buildingName,
          roomNames: newRoomNames,
        });
      }

      buildingMap.set(buildingName, building);
    }

    // First, batch insert new buildings to get their IDs
    if (buildingsToInsert.length > 0) {
      const savedBuildings = await manager.save(
        BuildingEntity,
        buildingsToInsert,
      );
      savedBuildings.forEach((b) => buildingMap.set(b.name, b));
    }

    // Now create and insert classrooms with proper building IDs
    const classroomsToInsert: ClassroomEntity[] = [];
    for (const { buildingName, roomNames } of newClassroomsPerBuilding) {
      const building = buildingMap.get(buildingName)!;

      for (const roomName of roomNames) {
        const classroom = manager.create(ClassroomEntity, {
          name: roomName,
          type: buildingName === 'Chung' ? roomName : 'Phòng học',
          buildingId: building.id,
        });
        classroomsToInsert.push(classroom);

        if (!building.classrooms) {
          building.classrooms = [];
        }
        building.classrooms.push(classroom);
      }
    }

    if (classroomsToInsert.length > 0) {
      await manager.save(ClassroomEntity, classroomsToInsert);
    }

    // Create classroom lookup map for quick access
    const classroomLookup = new Map<string, string>();
    for (const building of buildingMap.values()) {
      for (const classroom of building.classrooms || []) {
        const key = `${building.name}:${classroom.name}`;
        classroomLookup.set(key, classroom.id);
      }
    }

    // Batch create all timeslots
    const timeSlotEntities = detailTimeSlots.map((slot) => {
      const buildingName =
        slot.buildingName && slot.buildingName.trim() !== ''
          ? slot.buildingName.trim()
          : 'Chung';
      const classroomKey = `${buildingName}:${slot.roomName}`;

      return manager.create(TimeSlotEntity, {
        dayOfWeek: slot.dayOfWeek,
        timeSlot: slot.timeSlot,
        classroomId: classroomLookup.get(classroomKey),
        startDate: new Date(slot.startDate),
        endDate: new Date(slot.endDate),
        timetableId: savedTimetable.id,
      });
    });

    // Batch insert all timeslots
    const savedTimeSlots = await manager.save(TimeSlotEntity, timeSlotEntities);
    savedTimetable.timeSlots = savedTimeSlots;

    return savedTimetable;
  }

  private async batchCheckConflicts(
    conflictChecks: TimetableConflictCheckDto[],
    manager: EntityManager,
  ): Promise<TimeSlotEntity[]> {
    if (conflictChecks.length === 0) return [];

    // Build a complex OR condition for all conflict checks
    const queryBuilder = manager
      .createQueryBuilder(TimeSlotEntity, 'timeSlot')
      .innerJoin('timeSlot.classroom', 'classroom')
      .innerJoin('classroom.building', 'building')
      .leftJoinAndSelect('timeSlot.timetable', 'timetable');

    const whereConditions: string[] = [];
    const parameters: any = {};

    conflictChecks.forEach((check, index) => {
      if (check.buildingName === 'Chung') {
        return;
      }

      const condition = `(
        classroom.name = :roomName${index} AND
        building.name = :buildingName${index} AND
        timeSlot.dayOfWeek = :dayOfWeek${index} AND
        timeSlot.timeSlot = :timeSlot${index} AND
        timeSlot.startDate <= :endDate${index} AND
        timeSlot.endDate >= :startDate${index}
      )`;

      whereConditions.push(condition);
      parameters[`roomName${index}`] = check.roomName;
      parameters[`buildingName${index}`] = check.buildingName;
      parameters[`dayOfWeek${index}`] = check.dayOfWeek;
      parameters[`timeSlot${index}`] = check.timeSlot;
      parameters[`startDate${index}`] = check.startDate;
      parameters[`endDate${index}`] = check.endDate;
    });

    if (whereConditions.length > 0) {
      queryBuilder.where(`(${whereConditions.join(' OR ')})`, parameters);
    }

    return await queryBuilder.getMany();
  }

  async create(
    createTimetableDto: CreateTimetableDto,
  ): Promise<TimetableEntity> {
    return await this.dataSource.transaction(async (manager) => {
      return await this.createWithManager(createTimetableDto, manager);
    });
  }

  async findAll(query: TimetableQueryDto) {
    const { page = 1, limit = 20, ...filters } = query;
    const skip = (page - 1) * limit;

    const [data, total] = await this.timetableRepository.findAndCount({
      where: {
        className: filters.className
          ? ILike(`%${filters.className}%`)
          : undefined,
        courseId: filters.courseId || undefined,
        academicYearId: filters.academicYearId || undefined,
        semester: filters.semester || undefined,
        facultyDepartmentId: filters.facultyDepartmentId || undefined,
        educationalSystemId: filters.educationalSystemId || undefined,
        lecturerName: filters.lecturerName
          ? ILike(`%${filters.lecturerName}%`)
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
        educationalSystem: true,
      },
      skip,
      take: limit,
      order: {
        className: 'ASC',
      },
      select: {
        id: true,
        className: true,
        semester: true,
        studentCount: true,
        classType: true,
        crowdClassCoefficient: true,
        actualHours: true,
        overtimeCoefficient: true,
        standardHours: true,
        lecturerName: true,
        startDate: true,
        endDate: true,
        notes: true,
        facultyDepartmentId: true,
        educationalSystemId: true,
        facultyDepartment: {
          id: true,
          name: true,
          code: true,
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
        educationalSystem: {
          id: true,
          educationLevels: true,
          tuitions: true,
          countLecturer: true,
          studentCategory: true,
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

  async findOne(id: string): Promise<TimetableEntity> {
    const timetable = await this.timetableRepository.findOne({
      where: { id },
      relations: {
        course: true,
        academicYear: true,
        timeSlots: true,
      },
    });

    if (!timetable) {
      throw new NotFoundException('Không tìm thấy thời khóa biểu');
    }

    return timetable;
  }

  async update(
    id: string,
    updateTimetableDto: UpdateTimetableDto,
  ): Promise<TimetableEntity> {
    const timetable = await this.findOne(id);
    const {
      courseId,
      academicYearId,
      facultyDepartmentId,
      educationalSystemId,
      actualHours,
      studentCount,
      className,
      semester,
      overtimeCoefficient,
      lecturerName,
      ...rest
    } = updateTimetableDto;

    // Check for duplicate combination if className, semester, or academicYearId changes
    if (
      (className && className !== timetable.className) ||
      (semester && semester !== timetable.semester) ||
      (academicYearId && academicYearId !== timetable.academicYearId)
    ) {
      const duplicateCheckClassName = className || timetable.className;
      const duplicateCheckSemester = semester || timetable.semester;
      const duplicateCheckAcademicYearId =
        academicYearId || timetable.academicYearId;

      const existingTimetable = await this.timetableRepository.findOne({
        where: {
          className: duplicateCheckClassName,
          semester: duplicateCheckSemester,
          academicYearId: duplicateCheckAcademicYearId,
          id: Not(id), // Exclude current timetable
        },
      });

      if (existingTimetable) {
        throw new ConflictException(
          `Thời khóa biểu đã tồn tại cho lớp "${duplicateCheckClassName}" trong kì học ${duplicateCheckSemester} năm học này`,
        );
      }
    }

    // Update crowd class coefficient if student count changes
    if (studentCount && studentCount !== timetable.studentCount) {
      timetable.studentCount = studentCount;
      // Update HSLĐ based on student count
      const crowdClassCoefficientConvention =
        await this.settingsHelperService.getCrowdedClassCoefficient();
      timetable.crowdClassCoefficient =
        calculateCrowdClassCoefficientWithConvention(
          studentCount,
          crowdClassCoefficientConvention,
        );
    }

    // Batch check for academic year and course if needed
    const entitiesToCheck: Promise<any>[] = [];

    if (academicYearId && academicYearId !== timetable.academicYearId) {
      entitiesToCheck.push(
        this.academicYearRepository
          .findOne({ where: { id: academicYearId } })
          .then((year) => {
            if (!year) throw new NotFoundException('Năm học không tồn tại');
            timetable.academicYearId = year.id;
            timetable.academicYear = year;
          }),
      );
    }

    if (courseId && courseId !== timetable.courseId) {
      entitiesToCheck.push(
        this.courseRepository
          .findOne({ where: { id: courseId } })
          .then((course) => {
            if (!course) throw new NotFoundException('Học phần không tồn tại');
            timetable.courseId = course.id;
            timetable.course = course;
          }),
      );
    }

    if (
      facultyDepartmentId &&
      facultyDepartmentId !== timetable.facultyDepartmentId
    ) {
      entitiesToCheck.push(
        this.facultyDepartmentRepository
          .findOne({ where: { id: facultyDepartmentId } })
          .then((facultyDepartment) => {
            if (!facultyDepartment)
              throw new NotFoundException('Khoa/phòng ban không tồn tại');
            timetable.facultyDepartmentId = facultyDepartment.id;
            timetable.facultyDepartment = facultyDepartment;
          }),
      );
    }

    let educationalSystemChanged = false;
    if (
      educationalSystemId &&
      educationalSystemId !== timetable.educationalSystemId
    ) {
      educationalSystemChanged = true;
      entitiesToCheck.push(
        this.educationalSystemRepository
          .findOne({ where: { id: educationalSystemId } })
          .then((educationalSystem) => {
            if (!educationalSystem)
              throw new NotFoundException('Hệ đào tạo không tồn tại');
            timetable.educationalSystemId = educationalSystem.id;
            timetable.educationalSystem = educationalSystem;
          }),
      );
    }

    if (entitiesToCheck.length > 0) {
      await Promise.all(entitiesToCheck);
    }

    // Load educationalSystem if not already loaded and educationalSystemId exists
    if (!timetable.educationalSystem && timetable.educationalSystemId) {
      timetable.educationalSystem =
        await this.educationalSystemRepository.findOne({
          where: { id: timetable.educationalSystemId },
        });
    }

    // Recalculate overtimeCoefficient if educationalSystem changed AND has timeSlots
    const overtimeCoefficientChanged =
      overtimeCoefficient !== undefined &&
      overtimeCoefficient !== null &&
      overtimeCoefficient > 0 &&
      overtimeCoefficient !== timetable.overtimeCoefficient;

    if (educationalSystemChanged && timetable.educationalSystem) {
      // Get timeSlots to determine isWeekend and isOverTime
      const timeSlots = timetable.timeSlots || [];
      const firstTimeSlot = timeSlots.length > 0 ? timeSlots[0] : null;

      if (firstTimeSlot) {
        const isWeekend = [DayOfWeek.SATURDAY, DayOfWeek.SUNDAY].includes(
          firstTimeSlot.dayOfWeek,
        );
        const isOverTime = ['13', '14', '15', '16'].some((t) =>
          firstTimeSlot.timeSlot.includes(t),
        );

        if (overtimeCoefficientChanged) {
          timetable.overtimeCoefficient = overtimeCoefficient;
        } else {
          const overtimeCoefficientConvention =
            await this.settingsHelperService.getOvertimeCoefficient();
          timetable.overtimeCoefficient =
            this.calculateOverTimeCoefficientWithConvention(
              overtimeCoefficientConvention,
              timetable.educationalSystem.educationLevels,
              isWeekend,
              isOverTime,
            );
        }
      }
    }

    if (overtimeCoefficientChanged) {
      timetable.overtimeCoefficient = overtimeCoefficient;
    }

    // Update standard hours if needed
    if (
      (actualHours && actualHours !== timetable.actualHours) ||
      (studentCount && studentCount !== timetable.studentCount) ||
      educationalSystemChanged ||
      overtimeCoefficientChanged
    ) {
      timetable.actualHours = actualHours || timetable.actualHours;
      // Kiểm tra null/undefined trước khi tính toán
      if (
        timetable.actualHours &&
        timetable.crowdClassCoefficient &&
        timetable.overtimeCoefficient
      ) {
        const educationalSystemCoefficient =
          timetable.educationalSystem?.coefficient ?? 1.0;
        timetable.standardHours =
          timetable.actualHours *
          timetable.crowdClassCoefficient *
          timetable.overtimeCoefficient *
          educationalSystemCoefficient;
      }
    }

    // Update remaining fields
    if (className) timetable.className = className;
    if (semester) timetable.semester = semester;
    if (lecturerName) timetable.lecturerName = lecturerName;

    Object.assign(timetable, rest);
    return await this.timetableRepository.save(timetable);
  }

  async updateNotes(
    id: string,
    updateNotesDto: { notes?: string },
  ): Promise<TimetableEntity> {
    const timetable = await this.findOne(id);

    // Cập nhật ghi chú
    timetable.notes =
      updateNotesDto.notes !== undefined ? updateNotesDto.notes : '';

    return await this.timetableRepository.save(timetable);
  }

  async batchUpdateTimetables(dto: {
    facultyDepartmentId?: string;
    educationalSystemId?: string;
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
      educationalSystemId,
      courseId,
      academicYearId,
      semester,
      startDate,
      endDate,
    } = dto;

    // Kiểm tra ít nhất một trường cần cập nhật được cung cấp
    if (!startDate && !endDate) {
      throw new ConflictException(
        'Phải cung cấp ít nhất một trong hai trường: startDate hoặc endDate',
      );
    }

    // Build filter conditions
    const whereConditions: any = {};

    if (facultyDepartmentId) {
      whereConditions.facultyDepartmentId = facultyDepartmentId;
    }

    if (educationalSystemId) {
      whereConditions.educationalSystemId = educationalSystemId;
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

    // Tìm tất cả thời khóa biểu phù hợp với filter
    const timetables = await this.timetableRepository.find({
      where: whereConditions,
    });

    if (timetables.length === 0) {
      return {
        updatedCount: 0,
        message: 'Không tìm thấy thời khóa biểu nào phù hợp với điều kiện lọc',
      };
    }

    // Cập nhật các trường cho tất cả timetables tìm được
    for (const timetable of timetables) {
      if (startDate) {
        timetable.startDate = new Date(startDate);
      }
      if (endDate) {
        timetable.endDate = new Date(endDate);
      }
    }

    // Lưu tất cả thay đổi
    await this.timetableRepository.save(timetables);

    return {
      updatedCount: timetables.length,
      message: `Đã cập nhật thành công ${timetables.length} thời khóa biểu`,
    };
  }

  async remove(id: string): Promise<void> {
    const result = await this.timetableRepository.delete(id);
    if (result.affected === 0) {
      throw new NotFoundException('Không tìm thấy thời khóa biểu');
    }
  }

  async uploadFromExcel(uploadDto: TimetableUploadDto): Promise<{
    success: number;
    errors: Array<{ row: number; data: TimetableUploadDataDto; error: string }>;
  }> {
    const results = {
      success: 0,
      errors: [] as Array<{
        row: number;
        data: TimetableUploadDataDto;
        error: string;
      }>,
    };

    // Kiểm tra xem quy chuẩn của kì học này đã được học viện duyệt hết chưa
    const [standardsApproved, existingTimetables] = await Promise.all([
      this.standardRepository.exists({
        where: {
          academicYearId: uploadDto.academicYearId,
          semester: uploadDto.semester,
          officeApproved: false,
        },
      }),
      this.standardRepository.exists({
        where: {
          academicYearId: uploadDto.academicYearId,
          semester: uploadDto.semester,
        },
      }),
    ]);

    if (!standardsApproved && existingTimetables) {
      throw new BadRequestException(
        `Thời khoá biểu ${uploadDto.semester} đã được chuyển sang quy chuẩn chính thức và đã được học viện duyệt toàn bộ nên không thể thêm thời khóa biểu mới vào kì học này`,
      );
    }

    await this.dataSource.transaction(async (manager) => {
      // PHASE 1: Collect all unique identifiers
      const courseCodeSet = new Set<string>();
      const buildingRoomMap = new Map<string, Set<string>>();
      const classNameSet = new Set<string>();

      const academicYear = await this.academicYearRepository.findOne({
        where: { id: uploadDto.academicYearId },
      });

      if (!academicYear) {
        throw new NotFoundException('Năm học không tồn tại');
      }

      const semester = uploadDto.semester;

      for (const item of uploadDto.data) {
        courseCodeSet.add(item.courseCode);
        classNameSet.add(item.className);

        // Collect building and room names
        for (const slot of item.detailTimeSlots || []) {
          const buildingName = slot.buildingName?.trim() || 'Chung';
          const roomName = slot.roomName.trim();

          if (!buildingRoomMap.has(buildingName)) {
            buildingRoomMap.set(buildingName, new Set());
          }
          buildingRoomMap.get(buildingName)!.add(roomName);
        }
      }

      // PHASE 2: Batch load ALL needed data in parallel
      const [
        allEducationalSystems,
        allFacultyDepartments,
        overtimeCoefficientConvention,
        crowdClassCoefficientConvention,
        existingCourses,
        existingBuildings,
        existingTimetables,
      ] = await Promise.all([
        manager.find(EducationalSystemEntity),
        manager.find(FacultyDepartmentEntity),
        this.settingsHelperService.getOvertimeCoefficient(),
        this.settingsHelperService.getCrowdedClassCoefficient(),
        manager.find(CourseEntity, {
          where: { courseCode: In(Array.from(courseCodeSet)) },
        }),
        manager.find(BuildingEntity, {
          where: { name: In(Array.from(buildingRoomMap.keys())) },
          relations: { classrooms: true },
        }),
        // Query existing timetables for the same academicYear & semester
        manager.find(TimetableEntity, {
          where: {
            className: In(Array.from(classNameSet)),
            semester,
            academicYearId: academicYear.id,
          },
        }),
      ]);

      // PHASE 3: Build lookup maps
      const courseMap = new Map(existingCourses.map((c) => [c.courseCode, c]));
      const buildingMap = new Map(existingBuildings.map((b) => [b.name, b]));

      const educationalSystemMap = new Map<string, EducationalSystemEntity>();
      allEducationalSystems.forEach((sys) => {
        sys.code.forEach((code) => {
          educationalSystemMap.set(code.toUpperCase(), sys);
        });
      });

      // Build existing timetable set using className only (since academicYear & semester are fixed)
      const existingTimetableSet = new Set(
        existingTimetables.map((t) => t.className),
      );

      // Build classroom lookup
      const classroomLookup = new Map<string, string>();
      existingBuildings.forEach((building) => {
        building.classrooms?.forEach((classroom) => {
          classroomLookup.set(
            `${building.name}:${classroom.name}`,
            classroom.id,
          );
        });
      });

      // PHASE 4: Prepare branch department lookup
      let branchDepartmentId: string | undefined;
      if (uploadDto.location === Location.BRANCH) {
        const branchDepartment = allFacultyDepartments.find(
          (fd) => fd.symbol?.toUpperCase() === 'P',
        );
        if (!branchDepartment) {
          throw new Error(
            'Không tìm thấy khoa/phòng ban "Đào tạo tại phân hiệu" có ký hiệu là "P"',
          );
        }
        branchDepartmentId = branchDepartment.id;
      }

      // PHASE 5: Prepare entities for batch insert
      const coursesToInsert: CourseEntity[] = [];
      const buildingsToInsert: BuildingEntity[] = [];
      const classroomsToInsert: ClassroomEntity[] = [];
      const timetablesToInsert: TimetableEntity[] = [];
      const timeSlotsToInsert: TimeSlotEntity[] = [];

      const validatedData: Array<{
        index: number;
        item: TimetableUploadDataDto;
        timetable: TimetableEntity;
      }> = [];

      // PHASE 6: Process and validate all data
      for (const [index, item] of uploadDto.data.entries()) {
        try {
          const classType = item.classType.toUpperCase();

          // Check duplicate timetable (using className only since academicYear & semester are fixed from body)
          if (existingTimetableSet.has(item.className)) {
            throw new Error(
              `Thời khóa biểu đã tồn tại cho lớp "${item.className}" trong kì học ${semester} năm học ${academicYear.yearCode}`,
            );
          }

          // Determine faculty department
          let facultyDepartmentId: string | undefined;
          if (uploadDto.location === Location.BRANCH) {
            facultyDepartmentId = branchDepartmentId;
          } else {
            facultyDepartmentId =
              this.getFacultyDepartmentIdFromCourseCode(
                item.courseCode,
                allFacultyDepartments,
              ) || undefined;
          }

          // Get or create course
          let course = courseMap.get(item.courseCode);
          if (!course) {
            course = manager.create(CourseEntity, {
              courseCode: item.courseCode,
              courseName: item.className
                .replace(/(-\d+-\d+.*|\(.*)$/, '')
                .trim(),
              credits: item.credits,
              semester,
              facultyDepartmentId,
            });
            coursesToInsert.push(course);
            courseMap.set(item.courseCode, course);
          }

          // Calculate coefficients
          const educationalSystem = extractEducationalSystem(
            item.className,
            educationalSystemMap,
          );

          if (!item.detailTimeSlots || item.detailTimeSlots.length === 0) {
            throw new Error('Chi tiết lịch học không được để trống');
          }

          const firstTimeSlot = item.detailTimeSlots[0];
          const isWeekend = [DayOfWeek.SATURDAY, DayOfWeek.SUNDAY].includes(
            firstTimeSlot.dayOfWeek,
          );
          const isOverTime = ['13', '14', '15', '16'].some((t) =>
            firstTimeSlot.timeSlot.includes(t),
          );

          const overtimeCoefficient =
            this.calculateOverTimeCoefficientWithConvention(
              overtimeCoefficientConvention,
              educationalSystem?.educationLevels ?? EducationLevels.University,
              isWeekend,
              isOverTime,
            );

          const crowdClassCoefficient =
            calculateCrowdClassCoefficientWithConvention(
              item.studentCount,
              crowdClassCoefficientConvention,
            );

          const educationalSystemCoefficient =
            educationalSystem?.coefficient ?? 1.0;

          const standardHours =
            item.actualHours *
            crowdClassCoefficient *
            overtimeCoefficient *
            educationalSystemCoefficient;

          // Create timetable entity
          const timetable = manager.create(TimetableEntity, {
            className: item.className,
            classType,
            semester,
            studentCount: item.studentCount,
            crowdClassCoefficient,
            actualHours: item.actualHours,
            overtimeCoefficient,
            standardHours,
            lecturerName: item.lecturerName,
            startDate: normalizeToPgDate(item.startDate),
            endDate: normalizeToPgDate(item.endDate),
            courseId: course.id,
            academicYearId: academicYear.id,
            facultyDepartmentId,
            educationalSystemId: educationalSystem?.id || undefined,
          });

          timetablesToInsert.push(timetable);
          validatedData.push({ index, item, timetable });
          existingTimetableSet.add(item.className);
        } catch (error: any) {
          results.errors.push({
            row: index + 1,
            data: item,
            error: error.message,
          });
        }
      }

      // PHASE 7: Batch insert courses first
      if (coursesToInsert.length > 0) {
        const savedCourses = await manager.save(CourseEntity, coursesToInsert);
        savedCourses.forEach((c) => courseMap.set(c.courseCode, c));
      }

      // PHASE 8: Prepare buildings and classrooms
      for (const [buildingName, roomNames] of buildingRoomMap) {
        let building = buildingMap.get(buildingName);

        if (!building) {
          building = manager.create(BuildingEntity, { name: buildingName });
          buildingsToInsert.push(building);
          building.classrooms = [];
          buildingMap.set(buildingName, building);
        }

        const existingRoomNames = new Set(
          (building.classrooms || []).map((c) => c.name),
        );

        for (const roomName of roomNames) {
          if (!existingRoomNames.has(roomName)) {
            const key = `${buildingName}:${roomName}`;
            if (!classroomLookup.has(key)) {
              const classroom = manager.create(ClassroomEntity, {
                name: roomName,
                type: buildingName === 'Chung' ? roomName : 'Phòng học',
                building,
              });
              classroomsToInsert.push(classroom);
            }
          }
        }
      }

      // Batch insert buildings
      if (buildingsToInsert.length > 0) {
        const savedBuildings = await manager.save(
          BuildingEntity,
          buildingsToInsert,
        );
        savedBuildings.forEach((b) => buildingMap.set(b.name, b));
      }

      // Update building references for classrooms
      classroomsToInsert.forEach((classroom) => {
        const building = buildingMap.get(classroom.building.name)!;
        classroom.buildingId = building.id;
      });

      // Batch insert classrooms
      if (classroomsToInsert.length > 0) {
        const savedClassrooms = await manager.save(
          ClassroomEntity,
          classroomsToInsert,
        );
        savedClassrooms.forEach((classroom) => {
          const building = buildingMap.get(
            buildingsToInsert.find((b) => b.id === classroom.buildingId)
              ?.name ||
              existingBuildings.find((b) => b.id === classroom.buildingId)
                ?.name ||
              '',
          );
          if (building) {
            classroomLookup.set(
              `${building.name}:${classroom.name}`,
              classroom.id,
            );
          }
        });
      }

      // PHASE 9: Update timetable course IDs (academicYearId is already set from body)
      for (const { item, timetable } of validatedData) {
        timetable.courseId = courseMap.get(item.courseCode)!.id;
      }

      // PHASE 10: Batch insert timetables
      if (timetablesToInsert.length > 0) {
        const savedTimetables = await manager.save(
          TimetableEntity,
          timetablesToInsert,
        );

        // PHASE 11: Create all timeslots
        for (let i = 0; i < validatedData.length; i++) {
          const { item } = validatedData[i];
          const savedTimetable = savedTimetables[i];

          for (const slot of item.detailTimeSlots) {
            const buildingName = slot.buildingName?.trim() || 'Chung';
            const classroomKey = `${buildingName}:${slot.roomName}`;
            const classroomId = classroomLookup.get(classroomKey);

            const timeSlot = manager.create(TimeSlotEntity, {
              dayOfWeek: slot.dayOfWeek,
              timeSlot: slot.timeSlot,
              classroomId,
              startDate: normalizeToPgDate(slot.startDate),
              endDate: normalizeToPgDate(slot.endDate),
              timetableId: savedTimetable.id,
            });
            timeSlotsToInsert.push(timeSlot);
          }
        }

        // PHASE 12: Batch insert all timeslots
        if (timeSlotsToInsert.length > 0) {
          await manager.save(TimeSlotEntity, timeSlotsToInsert);
        }

        results.success = savedTimetables.length;
      }
    });

    return results;
  }

  private getFacultyDepartmentIdFromCourseCode(
    courseCode: string,
    facultyDepartments: FacultyDepartmentEntity[],
  ): string {
    // lấy chữ cái đầu của course code
    const firstLetter = courseCode.charAt(0);

    // tìm faculty department có symbol bằng firstLetter
    const facultyDepartment = facultyDepartments.find(
      (fd) => fd.symbol?.toUpperCase() === firstLetter.toUpperCase(),
    );

    return facultyDepartment?.id || '';
  }

  private calculateOverTimeCoefficientWithConvention(
    overTimeCoefficientConvention: any,
    educationLevels: EducationLevels,
    isWeekend: boolean,
    isOverTime: boolean,
  ): number {
    let overtimeCoefficient = 0.0;
    if (isWeekend || isOverTime) {
      overtimeCoefficient =
        overTimeCoefficientConvention[educationLevels].outsideOfficeHours;
    } else {
      overtimeCoefficient =
        overTimeCoefficientConvention[educationLevels].officeHours;
    }

    // if (isWeekend && isOverTime) {
    //   overtimeCoefficient *= overtimeCoefficient;
    // }
    return overtimeCoefficient;
  }

  private extractSchoolYear(startDate: string): string {
    const date = parse(startDate, 'dd/MM/yyyy', new Date());
    if (isNaN(date.getTime())) {
      throw new Error(`Invalid date format: ${startDate}`);
    }

    const year = date.getFullYear();
    const month = date.getMonth() + 1;

    let startYear: number;
    let endYear: number;

    if (month >= 8 && month <= 12) {
      startYear = year;
      endYear = year + 1;
    } else {
      startYear = year - 1;
      endYear = year;
    }

    return `${startYear}-${endYear}`;
  }

  async deleteByFilters(filters: DeleteTimetableByFiltersDto): Promise<void> {
    try {
      await this.dataSource.transaction(async (manager) => {
        const timetables = await manager.find(TimetableEntity, {
          where: {
            courseId: filters.courseId || undefined,
            academicYearId: filters.academicYearId || undefined,
            semester: filters.semester || undefined,
            facultyDepartmentId: filters.facultyDepartmentId || undefined,
            educationalSystemId: filters.educationalSystemId || undefined,
          },
        });

        if (timetables.length === 0) {
          throw new NotFoundException('Không tìm thấy thời khóa biểu nào');
        }

        await manager.remove(TimetableEntity, timetables);
      });
    } catch (error) {
      Logger.error('Lỗi xóa thời khóa biểu', error);
      throw new BadRequestException('Lỗi xóa thời khóa biểu');
    }
  }

  async addToStandard(addToStandardDto: AddToStandardTimetableDto): Promise<{
    success: number;
    skipped: number;
    errors: Array<{ timetableId: string; className: string; error: string }>;
  }> {
    const results = {
      success: 0,
      skipped: 0,
      errors: [] as Array<{
        timetableId: string;
        className: string;
        error: string;
      }>,
    };

    return await this.dataSource.transaction(async (manager) => {
      const {
        academicYearId,
        semester,
        facultyDepartmentId,
        educationalSystemId,
      } = addToStandardDto;

      const whereConditions: FindOptionsWhere<TimetableEntity> = {
        isStandard: false,
      };

      if (academicYearId) {
        whereConditions.academicYearId = academicYearId;
      }

      if (semester) {
        whereConditions.semester = semester;
      }

      if (facultyDepartmentId) {
        whereConditions.facultyDepartmentId = facultyDepartmentId;
      }

      if (educationalSystemId) {
        whereConditions.educationalSystemId = educationalSystemId;
      }

      // Tìm tất cả timetables chưa được thêm vào standard
      const timetables = await manager.find(TimetableEntity, {
        where: whereConditions,
        relations: {
          facultyDepartment: true,
          course: {
            facultyDepartment: true,
          },
        },
      });

      for (const timetable of timetables) {
        try {
          // Kiểm tra xem standard đã tồn tại chưa
          const existingStandard = await manager.findOne(StandardEntity, {
            where: {
              className: timetable.className,
              semester: timetable.semester,
              academicYearId: timetable.academicYearId || undefined,
            },
          });

          if (existingStandard) {
            // Nếu đã tồn tại, bỏ qua và đánh dấu isStandard = true
            timetable.isStandard = true;
            await manager.save(TimetableEntity, timetable);
            results.skipped++;
            continue;
          }

          // Tạo CreateStandardDto từ timetable
          const createStandardDto: CreateStandardDto = {
            className: timetable.className,
            semester: timetable.semester,
            classType: timetable.classType,
            studentCount: timetable.studentCount,
            crowdClassCoefficient: timetable.crowdClassCoefficient,
            actualHours: timetable.actualHours,
            overtimeCoefficient: timetable.overtimeCoefficient,
            standardHours: timetable.standardHours,
            startDate: timetable.startDate,
            endDate: timetable.endDate,
            lecturerName: timetable.lecturerName,
            courseId: timetable.courseId || undefined,
            academicYearId: timetable.academicYearId || undefined,
            facultyDepartmentId:
              timetable.facultyDepartmentId ||
              timetable.course.facultyDepartmentId ||
              undefined,
            educationalSystemId: timetable.educationalSystemId || undefined,
          };

          // Tạo standard entity
          const standard = manager.create(StandardEntity, createStandardDto);
          await manager.save(StandardEntity, standard);

          // Đánh dấu timetable đã được thêm vào standard
          timetable.isStandard = true;
          await manager.save(TimetableEntity, timetable);

          results.success++;
        } catch (error: any) {
          results.errors.push({
            timetableId: timetable.id,
            className: timetable.className,
            error: error.message || 'Lỗi không xác định',
          });
        }
      }

      return results;
    });
  }
}
