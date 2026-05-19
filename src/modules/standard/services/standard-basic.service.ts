import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AcademicYearEntity } from 'src/database/entities/academic-years.entity';
import { CourseEntity } from 'src/database/entities/course.entity';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { SemesterEntity } from 'src/database/entities/semester.entity';
import { StandardEntity } from 'src/database/entities/standard.entity';
import { DayOfWeek } from 'src/shared/enums/day-of-week.enum';
import { EntityStatus } from 'src/shared/enums/entity-status';
import { StandardType } from 'src/shared/enums/standard-type';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { SettingsHelperService } from '../../settings/settings-helper.service';
import {
  BatchDeleteStandardsDto,
  BatchUpdateStandardNotesDto,
  CreateStandardDto,
  UpdateStandardDto,
  UpdateStandardsDto,
} from '../standard.dto';
import { WorkloadCalculationService } from './workload-calculation.service';

@Injectable()
export class StandardBasicService {
  constructor(
    @InjectRepository(StandardEntity)
    private readonly standardRepository: Repository<StandardEntity>,
    @InjectRepository(EducationalSystemEntity)
    private readonly educationalSystemRepository: Repository<EducationalSystemEntity>,
    private readonly dataSource: DataSource,
    private readonly settingsHelperService: SettingsHelperService,
  ) {}

  async batchDelete(filters: BatchDeleteStandardsDto, type: StandardType): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const standards = await manager.find(StandardEntity, {
        where: { id: In(Array.from(new Set(filters.ids))), type },
      });

      if (standards.length === 0) {
        throw new NotFoundException('Không tìm thấy quy chuẩn nào');
      }

      await manager.remove(StandardEntity, standards);
    });
  }

  async update(id: string, updateStandardDto: UpdateStandardDto, type: StandardType): Promise<StandardEntity> {
    const standard = await this.standardRepository.findOne({
      where: { id, type },
      relations: {
        educationalSystem: true,
        timeSlots: true,
      },
    });

    if (!standard) {
      throw new NotFoundException('Không tìm thấy quy chuẩn');
    }

    const { actualHours, studentCount, educationalSystemId, ...rest } = updateStandardDto;

    if (studentCount !== undefined && studentCount !== standard.studentCount) {
      standard.studentCount = studentCount;
      const crowdClassCoefficientConvention = await this.settingsHelperService.getCrowdedClassCoefficient();
      standard.crowdClassCoefficient = WorkloadCalculationService.calculateCrowdClassCoefficientWithConvention(
        studentCount,
        crowdClassCoefficientConvention,
      );
    }

    if (educationalSystemId && educationalSystemId !== standard.educationalSystemId) {
      const educationalSystem = await this.educationalSystemRepository.findOne({ where: { id: educationalSystemId } });
      if (!educationalSystem) {
        throw new NotFoundException('Không tìm thấy hệ đào tạo');
      }

      standard.educationalSystemId = educationalSystem.id;
      standard.educationalSystem = educationalSystem;

      const firstTimeSlot = standard.timeSlots?.[0] ?? null;
      if (firstTimeSlot) {
        const isWeekend = [DayOfWeek.SATURDAY, DayOfWeek.SUNDAY].includes(firstTimeSlot.dayOfWeek);
        const isOverTime = ['13', '14', '15', '16'].some((t) => firstTimeSlot.timeSlot.includes(t));
        const overtimeCoefficientConvention = await this.settingsHelperService.getOvertimeCoefficient();

        standard.overtimeCoefficient = WorkloadCalculationService.calculateOverTimeCoefficientWithConvention(
          overtimeCoefficientConvention,
          educationalSystem.educationLevels,
          isWeekend,
          isOverTime,
        );
      }
    }

    standard.standardHours = WorkloadCalculationService.calculateStandardHours({
      actualHours: actualHours || standard.actualHours,
      overtimeCoefficient: standard.overtimeCoefficient,
      crowdClassCoefficient: standard.crowdClassCoefficient,
      educationalSystemCoefficient: standard.educationalSystem?.coefficient ?? 1.0,
    });

    this.standardRepository.merge(standard, rest);
    return await this.standardRepository.save(standard);
  }

  async batchUpdateNotes(dto: BatchUpdateStandardNotesDto, type: StandardType) {
    const ids = dto.data.map((item) => item.id);

    const standards = await this.standardRepository.find({
      where: { id: In(ids), type },
      select: { id: true, type: true, notes: true },
    });

    const standardMap = new Map(standards.map((s) => [s.id, s]));

    const updatedStandards = dto.data.map(({ id, ...updateDto }) => {
      const standard = standardMap.get(id);
      if (!standard) throw new NotFoundException(`Không tìm thấy bản ghi: ${id}`);

      standard.notes = updateDto.notes ?? '';
      return standard;
    });

    await this.standardRepository.save(updatedStandards);
    return;
  }

  async batchUpdate(dto: UpdateStandardsDto, type: StandardType) {
    return await this.dataSource.transaction(async (manager) => {
      const accepted: StandardEntity[] = [];
      const rejected: { id: string; reason: string }[] = [];

      // Lấy danh sách học kỳ để check học kỳ đó bị khoá hay chưa
      const semesterIds = new Set(dto.data.map((item) => item.semesterId));

      // Lấy danh sách hệ đào tạo để lấy hệ số của hệ đào tạo
      const educationalSystemIds = new Set(dto.data.map((item) => item.educationalSystemId));

      // Lấy danh sách bản ghi cần cập nhật
      const idSet = new Set(dto.data.map((item) => item.id));

      const [semesters, educationalSystems, standards, crowdClassCoefficientConvention] = await Promise.all([
        manager.find(SemesterEntity, {
          where: { id: In(Array.from(semesterIds)) },
          relations: {
            academicYear: true,
          },
        }),
        manager.find(EducationalSystemEntity, {
          where: {
            id: In(Array.from(educationalSystemIds)),
          },
        }),
        manager.find(StandardEntity, {
          where: { id: In(Array.from(idSet)), type, isOfficial: false },
          relations: {
            semester: {
              academicYear: true,
            },
          },
        }),
        this.settingsHelperService.getCrowdedClassCoefficient(),
      ]);

      const semestersMap = new Map(semesters.map((s) => [s.id, s]));
      const educationalSystemMap = new Map(educationalSystems.map((eds) => [eds.id, eds]));
      const standardsMap = new Map(standards.map((s) => [s.id, s]));

      // Cập nhật lần lượt các bản ghi trên ram
      for (const item of dto.data) {
        const standard = standardsMap.get(item.id);
        if (!standard) {
          rejected.push({ id: item.id, reason: 'Không tìm thấy quy chuẩn' });
          continue;
        }

        const nextSemester = semestersMap.get(item.semesterId);
        if (!nextSemester) {
          rejected.push({ id: item.id, reason: 'Không tìm thấy kỳ học' });
          continue;
        }

        if (
          standard.semester.status === EntityStatus.LOCKED ||
          standard.semester.academicYear.status === EntityStatus.LOCKED ||
          nextSemester.status === EntityStatus.LOCKED ||
          nextSemester.academicYear.status === EntityStatus.LOCKED
        ) {
          rejected.push({ id: item.id, reason: 'Kỳ học hoặc năm học đã bị khóa' });
          continue;
        }

        const educationalSystem = educationalSystemMap.get(item.educationalSystemId);
        if (!educationalSystem) {
          rejected.push({ id: item.id, reason: 'Không tìm thấy hệ đào tạo' });
          continue;
        }

        const crowdClassCoefficient = WorkloadCalculationService.calculateCrowdClassCoefficientWithConvention(
          item.studentCount,
          crowdClassCoefficientConvention,
        );

        const standardHours = WorkloadCalculationService.calculateStandardHours({
          actualHours: item.actualHours,
          overtimeCoefficient: standard.overtimeCoefficient,
          crowdClassCoefficient: crowdClassCoefficient,
          educationalSystemCoefficient: educationalSystem.coefficient,
        });

        manager.merge(StandardEntity, standard, {
          ...item,
          crowdClassCoefficient,
          standardHours,
          semester: nextSemester,
          semesterId: nextSemester.id,
        });
        accepted.push(standard);
      }

      // Lưu 1 loạt các bản ghi đã cập nhật
      if (accepted.length > 0) {
        await manager.save(StandardEntity, accepted);
      }

      return {
        accepted: accepted.map((s) => ({ id: s.id, className: s.className })),
        rejected,
      };
    });
  }

  async createWithManager(
    createStandardDto: CreateStandardDto,
    manager: EntityManager,
    type: StandardType,
  ): Promise<StandardEntity> {
    const { detailTimeSlots, ...standardData } = createStandardDto;

    const existingStandard = await manager.findOne(StandardEntity, {
      where: {
        className: createStandardDto.className,
        semesterId: createStandardDto.semesterId,
        academicYearId: createStandardDto.academicYearId,
      },
    });

    if (existingStandard) {
      throw new ConflictException(
        `Quy chuẩn đã tồn tại cho lớp "${createStandardDto.className}" trong kì học của năm học này`,
      );
    }

    if (standardData.courseId) {
      const course = await manager.findOne(CourseEntity, {
        where: { id: standardData.courseId },
      });
      if (!course) {
        standardData.courseId = undefined;
      }
    }

    if (standardData.academicYearId) {
      const academicYear = await manager.findOne(AcademicYearEntity, {
        where: { id: standardData.academicYearId },
      });
      if (!academicYear) {
        standardData.academicYearId = undefined;
      }
    }

    if (!standardData.crowdClassCoefficient && standardData.studentCount && standardData.studentCount > 0) {
      const crowdClassCoefficientConvention = await this.settingsHelperService.getCrowdedClassCoefficient();
      standardData.crowdClassCoefficient = WorkloadCalculationService.calculateCrowdClassCoefficientWithConvention(
        standardData.studentCount,
        crowdClassCoefficientConvention,
      );
    }

    let educationalSystem: EducationalSystemEntity | null = null;
    if (standardData.educationalSystemId) {
      educationalSystem = await manager.findOne(EducationalSystemEntity, {
        where: { id: standardData.educationalSystemId },
      });
    }

    if (
      standardData.actualHours &&
      standardData.actualHours > 0 &&
      standardData.crowdClassCoefficient &&
      standardData.overtimeCoefficient &&
      standardData.overtimeCoefficient > 0
    ) {
      const educationalSystemCoefficient = educationalSystem?.coefficient ?? 1.0;
      standardData.standardHours =
        standardData.actualHours *
        standardData.crowdClassCoefficient *
        standardData.overtimeCoefficient *
        educationalSystemCoefficient;
    }

    const standard = manager.create(StandardEntity, { ...standardData, type });
    return await manager.save(StandardEntity, standard);
  }
}
