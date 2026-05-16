import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { AcademicYearEntity } from 'src/database/entities/academic-years.entity';
import { BuildingEntity } from 'src/database/entities/building.entity';
import { ClassroomEntity } from 'src/database/entities/classrooms.entity';
import { CourseEntity } from 'src/database/entities/course.entity';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { FacultyDepartmentEntity } from 'src/database/entities/faculty-department.entity';
import { SemesterEntity } from 'src/database/entities/semester.entity';
import { StandardEntity } from 'src/database/entities/standard.entity';
import { TimeSlotEntity } from 'src/database/entities/timeslot.entity';
import { WorkloadCalculationService } from 'src/modules/standard/services/workload-calculation.service';
import { DayOfWeek } from 'src/shared/enums/day-of-week.enum';
import { EducationLevels } from 'src/shared/enums/education-levels.enum';
import { EntityStatus } from 'src/shared/enums/entity-status';
import { Location } from 'src/shared/enums/location.enum';
import { StandardType } from 'src/shared/enums/standard-type';
import { extractEducationalSystem, normalizeToPgDate } from 'src/shared/utils/utils';
import { DataSource, In, Repository } from 'typeorm';
import { SettingsHelperService } from '../settings/settings-helper.service';
import {
  AddToStandardTimetableDto,
  CreateTimeTableDto,
  TimetableUploadDataDto,
  TimetableUploadDto,
} from './timetable.dto';

@Injectable()
export class TimetableService {
  constructor(
    @InjectRepository(AcademicYearEntity)
    private readonly academicYearRepository: Repository<AcademicYearEntity>,
    @InjectRepository(SemesterEntity)
    private readonly semesterRepository: Repository<SemesterEntity>,
    @InjectRepository(FacultyDepartmentEntity)
    private readonly facultyDepartmentRepository: Repository<FacultyDepartmentEntity>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly settingsHelperService: SettingsHelperService,
  ) {}

  async uploadFromExcel(
    uploadDto: TimetableUploadDto,
    type: StandardType,
  ): Promise<{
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

    await this.dataSource.transaction(async (manager) => {
      // PHASE 1: Collect all unique identifiers
      const courseCodeSet = new Set<string>();
      const buildingRoomMap = new Map<string, Set<string>>();
      const classNameSet = new Set<string>();

      const semester = await this.semesterRepository.findOne({
        where: { id: uploadDto.semesterId },
        relations: { academicYear: true },
      });

      if (!semester) {
        throw new NotFoundException('Kì học không tồn tại');
      }

      if (semester.status === EntityStatus.LOCKED || semester.academicYear.status === EntityStatus.LOCKED) {
        throw new NotFoundException('Không thể upload thời khóa biểu cho kì học hoặc năm học đã bị khóa');
      }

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
        manager.find(StandardEntity, {
          where: {
            className: In(Array.from(classNameSet)),
            semesterId: semester.id,
            academicYearId: semester.academicYear.id,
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
      const existingTimetableSet = new Set(existingTimetables.map((t) => t.className));

      // Build classroom lookup
      const classroomLookup = new Map<string, string>();
      existingBuildings.forEach((building) => {
        building.classrooms?.forEach((classroom) => {
          classroomLookup.set(`${building.name}:${classroom.name}`, classroom.id);
        });
      });

      // PHASE 4: Prepare branch department lookup
      let branchDepartmentId: string | undefined;
      if (uploadDto.location === Location.BRANCH) {
        const branchDepartment = allFacultyDepartments.find((fd) => fd.symbol?.toUpperCase() === 'P');
        if (!branchDepartment) {
          throw new Error('Không tìm thấy khoa/phòng ban "Đào tạo tại phân hiệu" có ký hiệu là "P"');
        }
        branchDepartmentId = branchDepartment.id;
      }

      // PHASE 5: Prepare entities for batch insert
      const coursesToInsert: CourseEntity[] = [];
      const buildingsToInsert: BuildingEntity[] = [];
      const classroomsToInsert: ClassroomEntity[] = [];
      const timetablesToInsert: StandardEntity[] = [];
      const timeSlotsToInsert: TimeSlotEntity[] = [];

      const validatedData: Array<{
        index: number;
        item: TimetableUploadDataDto;
        timetable: StandardEntity;
      }> = [];

      // PHASE 6: Process and validate all data
      for (const [index, item] of uploadDto.data.entries()) {
        try {
          const classType = item.classType.toUpperCase();

          // Check duplicate timetable (using className only since academicYear & semester are fixed from body)
          if (existingTimetableSet.has(item.className)) {
            throw new Error(
              `Thời khóa biểu đã tồn tại cho lớp "${item.className}" trong kì học ${semester.name} năm học ${semester.academicYear.yearCode}`,
            );
          }

          // Determine faculty department
          let facultyDepartmentId: string | undefined;
          if (uploadDto.location === Location.BRANCH) {
            facultyDepartmentId = branchDepartmentId;
          } else {
            facultyDepartmentId =
              this.getFacultyDepartmentIdFromCourseCode(item.courseCode, allFacultyDepartments) || undefined;
          }

          // Get or create course
          let course = courseMap.get(item.courseCode);
          if (!course) {
            course = manager.create(CourseEntity, {
              courseCode: item.courseCode,
              courseName: item.className.replace(/(-\d+-\d+.*|\(.*)$/, '').trim(),
              credits: item.credits,
              semesterId: semester.id,
              facultyDepartmentId,
            });
            coursesToInsert.push(course);
            courseMap.set(item.courseCode, course);
          }

          // Calculate coefficients
          const educationalSystem = extractEducationalSystem(item.className, educationalSystemMap);

          if (!item.detailTimeSlots || item.detailTimeSlots.length === 0) {
            throw new Error('Chi tiết lịch học không được để trống');
          }

          const firstTimeSlot = item.detailTimeSlots[0];
          const isWeekend = [DayOfWeek.SATURDAY, DayOfWeek.SUNDAY].includes(firstTimeSlot.dayOfWeek);
          const isOverTime = ['13', '14', '15', '16'].some((t) => firstTimeSlot.timeSlot.includes(t));

          const overtimeCoefficient = WorkloadCalculationService.calculateOverTimeCoefficientWithConvention(
            overtimeCoefficientConvention,
            educationalSystem?.educationLevels ?? EducationLevels.University,
            isWeekend,
            isOverTime,
          );

          const crowdClassCoefficient = WorkloadCalculationService.calculateCrowdClassCoefficientWithConvention(
            item.studentCount,
            crowdClassCoefficientConvention,
          );

          const educationalSystemCoefficient = educationalSystem?.coefficient ?? 1.0;

          const standardHours =
            item.actualHours * crowdClassCoefficient * overtimeCoefficient * educationalSystemCoefficient;

          // Create timetable entity
          const timetable = manager.create(StandardEntity, {
            className: item.className,
            classType,
            semesterId: semester.id,
            studentCount: item.studentCount,
            crowdClassCoefficient,
            actualHours: item.actualHours,
            overtimeCoefficient,
            standardHours,
            lecturerName: item.lecturerName,
            startDate: normalizeToPgDate(item.startDate),
            endDate: normalizeToPgDate(item.endDate),
            courseId: course.id,
            academicYearId: semester.academicYear.id,
            facultyDepartmentId,
            educationalSystemId: educationalSystem?.id || undefined,
            type,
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

        const existingRoomNames = new Set((building.classrooms || []).map((c) => c.name));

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
        const savedBuildings = await manager.save(BuildingEntity, buildingsToInsert);
        savedBuildings.forEach((b) => buildingMap.set(b.name, b));
      }

      // Update building references for classrooms
      classroomsToInsert.forEach((classroom) => {
        const building = buildingMap.get(classroom.building.name)!;
        classroom.buildingId = building.id;
      });

      // Batch insert classrooms
      if (classroomsToInsert.length > 0) {
        const savedClassrooms = await manager.save(ClassroomEntity, classroomsToInsert);
        savedClassrooms.forEach((classroom) => {
          const building = buildingMap.get(
            buildingsToInsert.find((b) => b.id === classroom.buildingId)?.name ||
              existingBuildings.find((b) => b.id === classroom.buildingId)?.name ||
              '',
          );
          if (building) {
            classroomLookup.set(`${building.name}:${classroom.name}`, classroom.id);
          }
        });
      }

      // PHASE 9: Update timetable course IDs (academicYearId is already set from body)
      for (const { item, timetable } of validatedData) {
        timetable.courseId = courseMap.get(item.courseCode)!.id;
      }

      // PHASE 10: Batch insert timetables
      if (timetablesToInsert.length > 0) {
        const savedTimetables = await manager.save(StandardEntity, timetablesToInsert);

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
              standardId: savedTimetable.id,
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

  async createOne(createDataDto: CreateTimeTableDto, type: StandardType) {
    let result = {};
    await this.dataSource.transaction(async (manager) => {
      const academicYear = await this.academicYearRepository.findOne({
        where: { id: createDataDto.academicYearId },
      });

      if (!academicYear) {
        throw new NotFoundException('Năm học không tồn tại');
      }

      const semester = await this.semesterRepository.findOne({
        where: { id: createDataDto.semesterId },
      });

      if (!semester) {
        throw new NotFoundException('Kì học không tồn tại');
      }

      const facultyDepartment = await this.facultyDepartmentRepository.findOne({
        where: { id: createDataDto.facultyDepartmentId },
      });

      if (!facultyDepartment) {
        throw new NotFoundException('Khoa/phòng ban không tồn tại');
      }

      const course = await manager.findOne(CourseEntity, {
        where: { id: createDataDto.courseId },
      });

      if (!course) {
        throw new NotFoundException('Học phần không tồn tại');
      }

      const educationalSystem = await manager.findOne(EducationalSystemEntity, {
        where: { id: createDataDto.educationalSystemId },
      });

      if (!educationalSystem) {
        throw new NotFoundException('Hệ đào tạo không tồn tại');
      }

      const [overtimeCoefficientConvention, crowdClassCoefficientConvention, existingTimetable] = await Promise.all([
        this.settingsHelperService.getOvertimeCoefficient(),
        this.settingsHelperService.getCrowdedClassCoefficient(),
        manager.findOne(StandardEntity, {
          where: {
            className: createDataDto.className,
            semesterId: semester.id,
            academicYearId: academicYear.id,
          },
        }),
      ]);

      const classType = createDataDto.classType.toUpperCase();
      if (existingTimetable) {
        throw new Error(
          `Thời khóa biểu đã tồn tại cho lớp "${createDataDto.className}" trong kì học ${semester.name} năm học ${academicYear.yearCode}`,
        );
      }

      const overtimeCoefficient = WorkloadCalculationService.calculateOverTimeCoefficientWithConvention(
        overtimeCoefficientConvention,
        educationalSystem?.educationLevels ?? EducationLevels.University,
        false,
        false,
      );

      const crowdClassCoefficient = WorkloadCalculationService.calculateCrowdClassCoefficientWithConvention(
        createDataDto.studentCount,
        crowdClassCoefficientConvention,
      );

      const educationalSystemCoefficient = educationalSystem?.coefficient ?? 1.0;

      const standardHours =
        createDataDto.actualHours * crowdClassCoefficient * overtimeCoefficient * educationalSystemCoefficient;

      const timetable = manager.create(StandardEntity, {
        className: createDataDto.className,
        classType,
        semesterId: createDataDto.semesterId,
        studentCount: createDataDto.studentCount,
        crowdClassCoefficient,
        actualHours: createDataDto.actualHours,
        overtimeCoefficient,
        standardHours,
        lecturerName: createDataDto.lecturerName,
        startDate: normalizeToPgDate(createDataDto.startDate),
        endDate: normalizeToPgDate(createDataDto.endDate),
        courseId: createDataDto.courseId,
        academicYearId: createDataDto.academicYearId,
        facultyDepartmentId: createDataDto.facultyDepartmentId,
        educationalSystemId: createDataDto.educationalSystemId,
        type,
      });

      const savedTimetable = await manager.save(StandardEntity, timetable);
      result = savedTimetable;
    });
    return result;
  }

  private ADD_TO_STANDARD_RULES: Array<{
    check: (t: StandardEntity) => boolean;
    reason: string;
  }> = [
    {
      check: (t) => !t.semester || !t.semester.academicYear,
      reason: 'Thời khóa biểu thiếu thông tin kì học hoặc năm học',
    },
    {
      check: (t) => t.semester.status === EntityStatus.LOCKED || t.semester.academicYear.status === EntityStatus.LOCKED,
      reason: 'Thời khóa biểu thuộc kì học hoặc năm học đã bị khóa',
    },
  ];

  async addToStandard({ ids }: AddToStandardTimetableDto) {
    return await this.dataSource.transaction(async (manager) => {
      const acceptedTimetables: StandardEntity[] = [];
      const rejectedTimetables: Array<{ id: string; reason: string }> = [];

      const timetables = await manager.find(StandardEntity, {
        where: { id: In(ids) },
        relations: { semester: { academicYear: true } },
      });

      const timetableMap = new Map(timetables.map((t) => [t.id, t]));

      for (const id of new Set(ids)) {
        const timetable = timetableMap.get(id);

        if (!timetable) {
          rejectedTimetables.push({ id, reason: 'Không tìm thấy thời khóa biểu' });
          continue;
        }

        const failedRule = this.ADD_TO_STANDARD_RULES.find(({ check }) => check(timetable));
        if (failedRule) {
          rejectedTimetables.push({ id, reason: failedRule.reason });
          continue;
        }

        timetable.type = StandardType.Standard;
        timetable.isOfficial = false;
        acceptedTimetables.push(timetable);
      }

      await manager.save(StandardEntity, acceptedTimetables);

      return {
        accepted: acceptedTimetables.map((t) => ({ id: t.id, className: t.className })),
        rejected: rejectedTimetables,
      };
    });
  }

  private getFacultyDepartmentIdFromCourseCode(
    courseCode: string,
    facultyDepartments: FacultyDepartmentEntity[],
  ): string {
    // lấy chữ cái đầu của course code
    const firstLetter = courseCode.charAt(0);

    // tìm faculty department có symbol bằng firstLetter
    const facultyDepartment = facultyDepartments.find((fd) => fd.symbol?.toUpperCase() === firstLetter.toUpperCase());

    return facultyDepartment?.id || '';
  }
}
