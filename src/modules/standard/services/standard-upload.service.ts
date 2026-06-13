import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { CourseEntity } from 'src/database/entities/course.entity';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { FacultyDepartmentEntity } from 'src/database/entities/faculty-department.entity';
import { SemesterEntity } from 'src/database/entities/semester.entity';
import { StandardEntity } from 'src/database/entities/standard.entity';
import { EntityStatus } from 'src/shared/enums/entity-status';
import { Location } from 'src/shared/enums/location.enum';
import { StandardType } from 'src/shared/enums/standard-type';
import { extractEducationalSystem } from 'src/shared/utils/utils';
import { DataSource, In } from 'typeorm';
import { SettingsHelperService } from '../../settings/settings-helper.service';
import { CreateStandardDto, StandardUploadDataDto, StandardUploadDto } from '../standard.dto';
import { StandardBasicService } from './standard-basic.service';
import { WorkloadCalculationService } from './workload-calculation.service';

@Injectable()
export class StandardUploadService {
  private readonly logger = new Logger(StandardUploadService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly settingsHelperService: SettingsHelperService,
    private readonly standardBasicService: StandardBasicService,
  ) {}

  async uploadFromWord(uploadDto: StandardUploadDto) {
    await this.dataSource.transaction(async (manager) => {
      // Kiểm tra năm học, kỳ học có bị khoá không
      const semester = await manager.findOne(SemesterEntity, {
        where: { id: uploadDto.semesterId },
        relations: { academicYear: true },
      });

      if (!semester) {
        throw new BadRequestException('Kỳ học không tồn tại');
      }

      if (semester.status === EntityStatus.LOCKED || semester.academicYear.status === EntityStatus.LOCKED) {
        throw new BadRequestException('Năm học hoặc kỳ học đã bị khoá, không thể upload quy chuẩn');
      }

      const courseCodeSet = new Set<string>();
      const courseNameSet = new Set<string>();
      const classNameSet = new Set<string>();

      for (const item of uploadDto.data) {
        if (item.courseCode) {
          courseCodeSet.add(item.courseCode);
        }
        classNameSet.add(item.className);
        courseNameSet.add(this.extractCourseName(item.className));
      }

      const [
        allEducationalSystems,
        allFacultyDepartments,
        crowdClassCoefficientConvention,
        existingCoursesByCodes,
        existingCoursesByNames,
        existingStandards,
      ] = await Promise.all([
        manager.find(EducationalSystemEntity),
        manager.find(FacultyDepartmentEntity),
        this.settingsHelperService.getCrowdedClassCoefficient(),
        courseCodeSet.size > 0
          ? manager.find(CourseEntity, {
              where: { courseCode: In(Array.from(courseCodeSet)) },
            })
          : Promise.resolve([]),
        courseNameSet.size > 0
          ? manager.find(CourseEntity, {
              where: { courseName: In(Array.from(courseNameSet)) },
            })
          : Promise.resolve([]),
        manager.find(StandardEntity, {
          where: {
            className: In(Array.from(classNameSet)),
            semesterId: uploadDto.semesterId,
            type: StandardType.Standard,
            isOfficial: false,
          },
        }),
      ]);

      const courseByCodeMap = new Map(existingCoursesByCodes.map((course) => [course.courseCode, course]));
      const courseByNameMap = new Map<string, CourseEntity[]>();
      existingCoursesByNames.forEach((course) => {
        const key = this.getCourseKey(course.courseName, course.semesterId, course.credits);
        if (!courseByNameMap.has(key)) {
          courseByNameMap.set(key, []);
        }
        courseByNameMap.get(key)!.push(course);
      });

      const educationalSystemMap = new Map<string, EducationalSystemEntity>();
      allEducationalSystems.forEach((system) => {
        system.code.forEach((code) => {
          educationalSystemMap.set(code.toUpperCase(), system);
        });
      });

      const existingStandardSet = new Set(existingStandards.map((standard) => standard.className));
      const branchDepartmentId = this.resolveBranchDepartmentId(uploadDto.location, allFacultyDepartments);
      const coursesToInsert: CourseEntity[] = [];
      const standardsToProcess: Array<{
        index: number;
        data: StandardUploadDataDto;
        dto: CreateStandardDto;
      }> = [];

      for (const [index, item] of uploadDto.data.entries()) {
        const educationalSystem = extractEducationalSystem(item.className, educationalSystemMap);
        const courseName = this.extractCourseName(item.className);
        const courseKey = this.getCourseKey(courseName, uploadDto.semesterId, item.credits);
        const coursesByName = courseByNameMap.get(courseKey);
        let course = coursesByName?.[0];

        const facultyDepartmentId = this.resolveFacultyDepartmentId(
          uploadDto.location,
          branchDepartmentId,
          item.department,
          allFacultyDepartments,
        );

        if (!course && item.courseCode) {
          course = courseByCodeMap.get(item.courseCode);
          if (!course) {
            course = manager.create(CourseEntity, {
              courseCode: item.courseCode,
              courseName,
              credits: item.credits || 0,
              semesterId: uploadDto.semesterId,
              facultyDepartmentId,
            });
            coursesToInsert.push(course);
            courseByCodeMap.set(item.courseCode, course);
            if (!courseByNameMap.has(courseKey)) {
              courseByNameMap.set(courseKey, []);
            }
            courseByNameMap.get(courseKey)!.push(course);
          }
        }

        const crowdClassCoefficient =
          item.studentCount && item.studentCount > 0
            ? WorkloadCalculationService.calculateCrowdClassCoefficientWithConvention(
                item.studentCount,
                crowdClassCoefficientConvention,
              )
            : undefined;

        const isOutsideOfficeHours = WorkloadCalculationService.inferIsOutsideOfficeHours(
          item.overtimeCoefficient,
          educationalSystem,
        );
        const overtimeCoefficient = WorkloadCalculationService.calculateOvertimeCoefficient(
          educationalSystem,
          isOutsideOfficeHours,
        );
        const standardHours =
          item.actualHours && item.actualHours > 0 && crowdClassCoefficient
            ? WorkloadCalculationService.calculateStandardHours({
                actualHours: item.actualHours,
                crowdClassCoefficient,
                overtimeCoefficient,
                educationalSystemCoefficient: educationalSystem?.coefficient ?? 1.0,
              })
            : undefined;

        standardsToProcess.push({
          index,
          data: item,
          dto: {
            className: item.className,
            semesterId: uploadDto.semesterId,
            classType: item.classType,
            studentCount: item.studentCount,
            crowdClassCoefficient,
            actualHours: item.actualHours,
            overtimeCoefficient,
            isOutsideOfficeHours,
            standardHours,
            lecturerName: item.lecturerName,
            startDate: item.startDate,
            endDate: item.endDate,
            courseId: course?.id,
            facultyDepartmentId,
            educationalSystemId: educationalSystem?.id || undefined,
          },
        });
        existingStandardSet.add(item.className);
      }

      if (coursesToInsert.length > 0) {
        const savedCourses = await manager.save(CourseEntity, coursesToInsert);
        savedCourses.forEach((course) => {
          if (course.courseCode) {
            courseByCodeMap.set(course.courseCode, course);
          }
          const key = this.getCourseKey(course.courseName, course.semesterId, course.credits);
          if (!courseByNameMap.has(key)) {
            courseByNameMap.set(key, []);
          }
          courseByNameMap.get(key)!.push(course);
        });
      }

      for (const { data, dto } of standardsToProcess) {
        if (data.courseCode) {
          const course = courseByCodeMap.get(data.courseCode);
          if (course) {
            dto.courseId = course.id;
          }
        }
      }

      for (const { index, dto } of standardsToProcess) {
        try {
          await this.standardBasicService.createWithManager(dto, manager, StandardType.Standard);
        } catch (error: any) {
          this.logger.error(`Lỗi tạo quy chuẩn cho dòng ${index + 1}: ${error.message}`, error.stack);
        }
      }
    });

    return { message: 'Upload quy chuẩn thành công' };
  }

  private extractCourseName(className: string): string {
    return className.replace(/(-\d+-\d+.*|\(.*)$/, '').trim();
  }

  private getCourseKey(courseName: string, semesterId: string | null, credits?: number | null): string {
    return `${courseName}|${semesterId}|${credits || 0}`;
  }

  private resolveBranchDepartmentId(location: Location, departments: FacultyDepartmentEntity[]): string | undefined {
    if (location !== Location.BRANCH) {
      return undefined;
    }

    const branchDepartment = departments.find((department) => department.symbol?.toUpperCase() === 'P');
    if (!branchDepartment) {
      throw new Error('Không tìm thấy khoa/phòng ban "Đào tạo tại phân hiệu" có ký hiệu là "P"');
    }

    return branchDepartment.id;
  }

  private resolveFacultyDepartmentId(
    location: Location,
    branchDepartmentId: string | undefined,
    departmentCode: string | undefined,
    departments: FacultyDepartmentEntity[],
  ): string | undefined {
    if (location === Location.BRANCH) {
      return branchDepartmentId;
    }

    if (!departmentCode) {
      return undefined;
    }

    return departments.find((department) => department.code?.toUpperCase() === departmentCode.toUpperCase())?.id;
  }
}
