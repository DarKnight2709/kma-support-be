import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ScientificResearchHoursService } from 'src/shared/queries/scientific-research-query/scientific-research-hours.service';
import {
  DetailedStatsByType,
  ResearchHoursResearchItem,
  ScientificResearchQueryFilters,
} from 'src/shared/queries/scientific-research-query/scientific-research-hours.interfaces';
import { StandardHoursCalculator } from 'src/shared/queries/scientific-research-query/standard-hours.calculator';
import { round2 } from 'src/shared/utils/utils';
import { GetStatsScientificResearchDto, StatsScientificResearchType } from './dto/scientific-research.dto';

@Injectable()
export class ScientificResearchStatsService {
  private readonly logger = new Logger(ScientificResearchStatsService.name);

  constructor(private readonly hoursService: ScientificResearchHoursService) {}

  /**
   * Thống kê NCKH
   */
  async getStats(queryDto: GetStatsScientificResearchDto) {
    const { statsType } = queryDto;

    switch (statsType) {
      case StatsScientificResearchType.TYPE:
        return this.getStatsByType(queryDto);
      case StatsScientificResearchType.FACULTY_DEPARTMENT:
        return this.getStatsByFacultyDepartment(queryDto);
      case StatsScientificResearchType.USER:
        return this.getStatsByUser(queryDto);
      default:
        throw new BadRequestException('Loại thống kê không hợp lệ');
    }
  }

  /**
   * Build filters từ DTO
   */
  private buildFilters(queryDto: GetStatsScientificResearchDto): ScientificResearchQueryFilters {
    return {
      academicYearId: queryDto.academicYearId,
      facultyDepartmentId: queryDto.facultyDepartmentId,
      typeId: queryDto.typeId,
    };
  }

  private async getStatsByFacultyDepartment(queryDto: GetStatsScientificResearchDto) {
    try {
      const report = await this.hoursService.getResearchHoursReport(this.buildFilters(queryDto));
      const researches = report.researches;
      const facultyMap = new Map<
        string,
        {
          id: string;
          name: string;
          code: string;
          totalStandardHours: number;
          researchDetailMap: Map<string, ResearchHoursResearchItem>;
        }
      >();

      const addContribution = (
        faculty: { id: string; name: string; code: string },
        research: ResearchHoursResearchItem,
        hours: number,
      ) => {
        const key = faculty.id;
        const existing = facultyMap.get(key);
        if (existing) {
          existing.totalStandardHours = StandardHoursCalculator.round2(existing.totalStandardHours + hours);
          existing.researchDetailMap.set(research.id, research);
        } else {
          facultyMap.set(key, {
            id: faculty.id,
            name: faculty.name,
            code: faculty.code,
            totalStandardHours: hours,
            researchDetailMap: new Map([[research.id, research]]),
          });
        }
      };

      for (const r of researches) {
        // withFacultyDepartment = true → gán theo khoa của NCKH
        if (r.withFacultyDepartment) {
          const faculty = r.facultyDepartment;
          if (!faculty) continue;
          for (const p of r.mainAuthors ?? []) addContribution(faculty, r, p.standardHours);
          for (const p of r.members ?? []) addContribution(faculty, r, p.standardHours);
          continue;
        }

        // withFacultyDepartment = false → gán theo khoa của từng giảng viên nội bộ
        for (const p of r.mainAuthors ?? []) {
          if (p.facultyDepartment) addContribution(p.facultyDepartment, r, p.standardHours);
        }
        for (const p of r.members ?? []) {
          if (p.facultyDepartment) addContribution(p.facultyDepartment, r, p.standardHours);
        }
      }

      return {
        data: [...facultyMap.values()]
          .map((f) => ({
            id: f.id,
            name: f.name,
            code: f.code,
            totalStandardHours: f.totalStandardHours,
            researches: [...f.researchDetailMap.values()].sort((a, b) => b.totalStandardHours - a.totalStandardHours),
          }))
          .sort((a, b) => b.totalStandardHours - a.totalStandardHours),
        summary: report.summary,
      };
    } catch (error) {
      this.logger.error('Lỗi thống kê NCKH', error);
      throw new BadRequestException('Không thể thống kê NCKH');
    }
  }

  private async getStatsByType(queryDto: GetStatsScientificResearchDto) {
    try {
      const report = await this.hoursService.getResearchHoursReport(this.buildFilters(queryDto));
      const researches = report.researches;
      const typeMap = new Map<string, DetailedStatsByType>();

      for (const r of researches) {
        const parent = r.type.parent;
        if (!parent) continue;
        const parentId = parent.id;
        const childTotal = r.totalStandardHours;
        const existingParent = typeMap.get(parentId);

        if (existingParent) {
          existingParent.totalStandardHours = round2(existingParent.totalStandardHours + childTotal);

          const child = existingParent.children.find((c) => c.id === r.type.id);
          if (child) {
            child.totalStandardHours = round2(child.totalStandardHours + childTotal);
            child.researches.push(r);
          } else {
            existingParent.children.push({
              id: r.type.id,
              name: r.type.name,
              totalStandardHours: childTotal,
              researches: [r],
            });
          }
        } else {
          typeMap.set(parentId, {
            id: parentId,
            name: parent.name,
            totalStandardHours: childTotal,
            children: [
              {
                id: r.type.id,
                name: r.type.name,
                totalStandardHours: childTotal,
                researches: [r],
              },
            ],
          });
        }
      }

      // sort children + researches
      for (const parent of typeMap.values()) {
        for (const child of parent.children) {
          child.researches.sort((a, b) => b.totalStandardHours - a.totalStandardHours);
        }
        parent.children.sort((a, b) => b.totalStandardHours - a.totalStandardHours);
      }

      return {
        data: [...typeMap.values()].sort((a, b) => b.totalStandardHours - a.totalStandardHours),
        summary: report.summary,
      };
    } catch (error) {
      this.logger.error('Lỗi thống kê NCKH theo loại', error);
      throw new BadRequestException('Không thể thống kê NCKH theo loại');
    }
  }

  private async getStatsByUser(queryDto: GetStatsScientificResearchDto) {
    try {
      const report = await this.hoursService.getResearchHoursReport(this.buildFilters(queryDto));
      const researches = report.researches;

      const userMap = new Map<
        string,
        {
          id: string;
          fullName: string;
          code: string;
          totalStandardHours: number;
          researches: ResearchHoursResearchItem[];
        }
      >();

      const addResearchToUser = (
        user: { id: string; fullName: string; code: string },
        r: ResearchHoursResearchItem,
      ) => {
        const totalStandardHoursForUser =
          r.mainAuthors.filter((p) => p.id === user.id).reduce((sum, p) => sum + p.standardHours, 0) +
          r.members.filter((p) => p.id === user.id).reduce((sum, p) => sum + p.standardHours, 0);
        const existing = userMap.get(user.id);
        if (existing) {
          existing.totalStandardHours = StandardHoursCalculator.round2(
            existing.totalStandardHours + totalStandardHoursForUser,
          );
          existing.researches.push(r);
        } else {
          userMap.set(user.id, {
            id: user.id,
            fullName: user.fullName,
            code: user.code,
            totalStandardHours: totalStandardHoursForUser,
            researches: [r],
          });
        }
      };

      for (const r of researches) {
        for (const p of r.mainAuthors ?? []) addResearchToUser(p, r);
        for (const p of r.members ?? []) addResearchToUser(p, r);
      }

      for (const u of userMap.values()) {
        u.researches.sort((a, b) => b.totalStandardHours - a.totalStandardHours);
      }

      return {
        data: [...userMap.values()].sort((a, b) => b.totalStandardHours - a.totalStandardHours),
        summary: report.summary,
      };
    } catch (error) {
      this.logger.error('Lỗi thống kê NCKH theo người dùng', error);
      throw new BadRequestException('Không thể thống kê NCKH theo người dùng');
    }
  }
}
