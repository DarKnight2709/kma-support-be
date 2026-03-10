import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ScientificResearchEntity } from 'src/database/entities/scientific-research.entity';
import { UserEntity } from 'src/database/entities/user.entity';
import { round2 } from 'src/shared/utils/utils';
import { Repository } from 'typeorm';
import { ScientificResearchQueryFilters, StandardHoursBreakdown } from './scientific-research-hours.interfaces';
import { StandardHoursCalculator } from './standard-hours.calculator';

@Injectable()
export class ScientificResearchHoursService {
  constructor(
    @InjectRepository(ScientificResearchEntity)
    private readonly scientificResearchRepo: Repository<ScientificResearchEntity>,
  ) {}

  // ================================================================
  // PUBLIC API
  // ================================================================

  /**
   * Trả về tất cả NCKH theo filter (thường là theo năm),
   * kèm tính toán giờ chuẩn cho từng giảng viên nội bộ và summary cho cả tập dữ liệu.
   *
   * Service này KHÔNG groupBy theo khoa / loại / user.
   */
  async getResearchHoursReport(filters: ScientificResearchQueryFilters = {}) {
    const qb = this.buildBaseQuery(filters);
    const researches = await qb.getMany();

    const computed = researches.map((sr) => {
      const { divideEqually, withFacultyDepartment, standardHours } = this.resolveTypeInfo(sr);

      const countMainAuthors = sr.mainAuthors.length + sr.externalMainAuthors.length;
      const countMembers = sr.members.length + sr.externalMembers.length;

      const yearsCount = sr.academicYears.length;

      const breakdown = StandardHoursCalculator.calc(
        standardHours,
        countMainAuthors,
        countMembers,
        yearsCount,
        divideEqually,
      );

      const detailItem = this.buildResearchDetailItem(sr, breakdown);

      return {
        ...detailItem,
        type: {
          id: sr.type.id,
          name: sr.type.name,
          standardHours,
          parent: sr.type.parent
            ? {
                id: sr.type.parent.id,
                name: sr.type.parent.name,
                divideEqually: sr.type.parent.divideEqually,
                withFacultyDepartment: sr.type.parent.withFacultyDepartment,
                fieldDefinitions: sr.type.parent.fieldDefinitions,
              }
            : null,
        },
        divideEqually,
        withFacultyDepartment,
        totalStandardHours: 0,
      };
    });

    // Tính tổng giờ chuẩn theo user trong năm (vì đã filter theo năm)
    const userTotals = new Map<string, number>();
    const internalLecturerIds = new Set<string>();
    let totalStandardHours = 0;

    for (const r of computed) {
      let researchTotalStandardHours = 0;
      for (const p of r.mainAuthors ?? []) {
        internalLecturerIds.add(p.id);
        userTotals.set(p.id, round2((userTotals.get(p.id) ?? 0) + p.standardHours));
        totalStandardHours = round2(totalStandardHours + p.standardHours);
        researchTotalStandardHours = round2(researchTotalStandardHours + p.standardHours);
      }
      for (const p of r.members ?? []) {
        internalLecturerIds.add(p.id);
        userTotals.set(p.id, round2((userTotals.get(p.id) ?? 0) + p.standardHours));
        totalStandardHours = round2(totalStandardHours + p.standardHours);
        researchTotalStandardHours = round2(researchTotalStandardHours + p.standardHours);
      }
      r.totalStandardHours = researchTotalStandardHours;
    }

    // Gán lại 2 trường mới cho từng participant
    for (const r of computed) {
      for (const p of r.mainAuthors ?? []) {
        p.totalStandardHoursPerYear = userTotals.get(p.id) ?? 0;
      }
      for (const p of r.members ?? []) {
        p.totalStandardHoursPerYear = userTotals.get(p.id) ?? 0;
      }
    }

    return {
      summary: {
        researchCount: computed.length,
        totalStandardHours,
        internalLecturerCount: internalLecturerIds.size,
      },
      researches: computed,
    };
  }

  /**
   * Xây dựng ResearchDetailItem từ raw data và breakdown đã tính.
   */
  private buildResearchDetailItem(sr: ScientificResearchEntity, breakdown: StandardHoursBreakdown) {
    const buildParticipants = (users: UserEntity[], isMainAuthor: boolean) =>
      users.map((u) => {
        const standardHours = isMainAuthor ? breakdown.leaderHoursPerPerson : breakdown.memberHoursPerPerson;

        return {
          id: u.id,
          fullName: u.fullName,
          code: u.code,
          email: u.email ?? '',
          facultyDepartment: u.facultyDepartment
            ? { id: u.facultyDepartment.id, name: u.facultyDepartment.name, code: u.facultyDepartment.code }
            : null,
          isMainAuthor,
          standardHours,
          totalStandardHoursPerYear: 0,
        };
      });

    return {
      id: sr.id,
      name: sr.name,
      fieldValues: sr.fieldValues ?? {},
      facultyDepartment: sr.facultyDepartment
        ? {
            id: sr.facultyDepartment.id,
            name: sr.facultyDepartment.name,
            code: sr.facultyDepartment.code,
          }
        : null,
      academicYears: sr.academicYears.map((ay) => ({
        id: ay.id,
        yearCode: ay.yearCode,
      })),
      mainAuthors: buildParticipants(sr.mainAuthors ?? [], true),
      externalMainAuthors: sr.externalMainAuthors ?? [],
      members: buildParticipants(sr.members ?? [], false),
      externalMembers: sr.externalMembers ?? [],
    };
  }

  /**
   * Xây dựng TypeORM query builder với đầy đủ joins và filters cơ bản.
   * KHÔNG tính toán gì trong SQL — chỉ lấy data.
   */
  private buildBaseQuery(filters: ScientificResearchQueryFilters) {
    const qb = this.scientificResearchRepo
      .createQueryBuilder('sr')
      .leftJoinAndSelect('sr.type', 'srt')
      .leftJoinAndSelect('srt.parent', 'srtp')
      .leftJoinAndSelect('sr.facultyDepartment', 'fd')
      .leftJoinAndSelect('sr.academicYears', 'ay')
      .leftJoinAndSelect('sr.mainAuthors', 'ma')
      .leftJoinAndSelect('ma.facultyDepartment', 'mafd')
      .leftJoinAndSelect('sr.members', 'mem')
      .leftJoinAndSelect('mem.facultyDepartment', 'memfd');

    // Filter: scientificResearchId
    if (filters.scientificResearchId) {
      qb.andWhere('sr.id = :scientificResearchId', { scientificResearchId: filters.scientificResearchId });
    }

    // Filter: facultyDepartmentId (theo khoa của NCKH)
    if (filters.facultyDepartmentId) {
      const ids = Array.isArray(filters.facultyDepartmentId)
        ? filters.facultyDepartmentId
        : [filters.facultyDepartmentId];
      qb.andWhere('sr.faculty_department_id IN (:...facultyDepartmentIds)', { facultyDepartmentIds: ids });
    }

    // Filter: academicYearId
    if (filters.academicYearId) {
      qb.andWhere(
        `EXISTS (
          SELECT 1 FROM tbl_scientific_research_academic_years sray
          WHERE sray.scientific_research_id = sr.id
          AND sray.academic_year_id = :academicYearId
        )`,
        { academicYearId: filters.academicYearId },
      );
    }

    // Filter: typeId (có thể là parent hoặc child)
    if (filters.typeId) {
      qb.andWhere('(sr.type_id = :typeId OR srt.parent_id = :typeId)', { typeId: filters.typeId });
    }

    return qb;
  }

  // ================================================================
  // PRIVATE — Computation helpers
  // ================================================================

  /**
   * Lấy thông tin type đã resolve (ưu tiên parent cho divideEqually / withFacultyDepartment).
   */
  private resolveTypeInfo(sr: ScientificResearchEntity): {
    standardHours: number;
    name: string;
    divideEqually: boolean;
    withFacultyDepartment: boolean;
  } {
    const parent = sr.type?.parent;
    return {
      standardHours: sr.type?.standardHours ?? 0,
      name: sr.type?.name ?? '',
      divideEqually: parent?.divideEqually ?? false,
      withFacultyDepartment: parent?.withFacultyDepartment ?? false,
    };
  }
}
