import { ContractNumberEntity, ContractNumberType } from 'src/database/entities/contract-number.entity';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { LectureInvitationMoneyEntity } from 'src/database/entities/lecture-invitation-money.entity';
import { ProjectLecturerHoursEntity } from 'src/database/entities/project-lecturer-hours.entity';
import { ProjectEntity } from 'src/database/entities/project.entity';
import { SETTINGS_KEYS, SettingsEntity } from 'src/database/entities/settings.entity';
import { StandardEntity } from 'src/database/entities/standard.entity';
import { VisitingLecturerEntity } from 'src/database/entities/visiting-lecturer.entity';
import { round2 } from 'src/shared/utils/utils';
import { DataSource, SelectQueryBuilder } from 'typeorm';
import { buildMoneyLookupIndex } from './helpers/money-lookup.helper';
import {
  buildProjectLecturerHoursMap,
  calcTotalProjectHours,
  classifyProjects,
} from './helpers/project-hours.calculator';
import { calcTotalStandardHours, classifyStandards } from './helpers/standard-hours.calculator';
import {
  buildProjectsGroupByEducationalSystem,
  buildProjectsGroupByProjectBatch,
  buildStandardsGroupByEducationalSystem,
  buildStandardsGroupBySemester,
} from './helpers/summary.builder';
import {
  EducationalSystemInfo,
  LecturerBaseInfo,
  LecturerProjectsResult,
  LecturerStandardsResult,
  PaginatedResult,
  ProjectItemResult,
  ProjectsQueryOptions,
  QueryFilters,
  StandardHoursRatio,
  StandardItemResult,
  StandardsQueryOptions,
} from './types';

// Re-export helper cho mapStandardToResult / mapProjectToResult
import { findMoney as findMoneyFromIndex } from './helpers/money-lookup.helper';

/**
 * Service trung tâm xử lý visiting lecturer queries.
 *
 * Nguyên tắc:
 * - Fetch data từ DB bằng TypeORM đơn giản (không raw SQL phức tạp)
 * - Tất cả logic tính toán thực hiện bằng TypeScript thuần
 * - Dễ test: mỗi calculator helper là pure function
 */
export class VisitingLecturerQueryService {
  constructor(private readonly dataSource: DataSource) {}

  // ==================== PUBLIC METHODS ====================

  /**
   * Query giảng viên mời với dữ liệu standards
   * Hỗ trợ: groupBy educationalSystem/semester, chi tiết, contract numbers, v.v.
   */
  async queryWithStandards(
    filters: QueryFilters,
    options: StandardsQueryOptions = {},
  ): Promise<PaginatedResult<LecturerStandardsResult>> {
    // 1. Fetch lecturers cơ bản (có filter)
    const { data: lecturers, total } = await this.fetchLecturers(filters, {
      hasStandards: true,
      onlyTrainingApprovedStandards: options.onlyTrainingApproved,
      onlyOfficeApprovedStandards: options.onlyOfficeApproved,
    });

    if (lecturers.length === 0) {
      return { data: [], total };
    }

    const lecturerIds = lecturers.map((l) => l.id);

    // 2. Fetch tất cả data liên quan song song
    const [
      standards,
      ratio,
      moneyEntries,
      educationalSystems,
      contractNumbers,
      allStandardsForYear,
      allProjectsForYear,
      projectLecturerHours,
    ] = await Promise.all([
      this.fetchStandards(lecturerIds, filters),
      this.fetchStandardHoursRatio(),
      this.fetchMoneyTable(),
      this.fetchEducationalSystems(),
      options.includeContractNumbers
        ? this.fetchContractNumbers(lecturerIds, filters, ContractNumberType.INVITATION)
        : Promise.resolve([]),
      options.includeTotalHoursInYear ? this.fetchStandardsForYear(lecturerIds, filters) : Promise.resolve([]),
      options.includeTotalHoursInYear ? this.fetchProjectsForYear(lecturerIds, filters) : Promise.resolve([]),
      options.includeTotalHoursInYear ? this.fetchProjectLecturerHours() : Promise.resolve([]),
    ]);

    const moneyIndex = buildMoneyLookupIndex(moneyEntries);
    const plhMap = buildProjectLecturerHoursMap(projectLecturerHours);

    // 3. Nhóm standards theo lecturerId
    const standardsByLecturer = this.groupByLecturerId(standards, (s) => [
      s.firstVisitingLecturerId,
      s.secondVisitingLecturerId,
    ]);

    const yearStandardsByLecturer = options.includeTotalHoursInYear
      ? this.groupByLecturerId(allStandardsForYear, (s) => [s.firstVisitingLecturerId, s.secondVisitingLecturerId])
      : new Map();
    const yearProjectsByLecturer = options.includeTotalHoursInYear
      ? this.groupByLecturerId(allProjectsForYear, (p) => [p.firstVisitingLecturerId, p.secondVisitingLecturerId])
      : new Map();

    // 4. Process từng lecturer
    const results: LecturerStandardsResult[] = lecturers.map((lecturer) => {
      const lecturerStandards = standardsByLecturer.get(lecturer.id) || [];

      const baseInfo = this.buildLecturerBaseInfo(lecturer, filters);
      const totalStandardHours = calcTotalStandardHours(lecturerStandards, lecturer.id, ratio);

      const result: LecturerStandardsResult = {
        ...baseInfo,
        totalStandardHours,
      };

      // Detail fields (flat on result)
      if (options.includeDetailFields) {
        Object.assign(result, this.extractDetailInfo(lecturer));
      }

      // Profile file
      if (options.includeProfileFile) {
        result.profileFile = lecturer.profileFile;
      }

      // Total hours in year (standards + projects combined)
      if (options.includeTotalHoursInYear) {
        const yearStandards = yearStandardsByLecturer.get(lecturer.id) || [];
        const yearProjects = yearProjectsByLecturer.get(lecturer.id) || [];
        const yearStdHours = calcTotalStandardHours(yearStandards, lecturer.id, ratio);
        const yearProjHours = calcTotalProjectHours(yearProjects, lecturer.id, plhMap);
        result.totalStandardHoursInYear = round2(yearStdHours + yearProjHours);
      }

      // Start/End date
      if (options.includeStartEndDate) {
        const dates = this.calcStartEndDate(lecturerStandards);
        result.startDate = dates.startDate;
        result.endDate = dates.endDate;
      }

      // Group by educational system
      if (options.groupBy === 'educationalSystem' || !options.groupBy) {
        result.educationalSystems = buildStandardsGroupByEducationalSystem(
          lecturerStandards,
          lecturer.id,
          ratio,
          educationalSystems,
          moneyIndex,
          lecturer.academicCredentialId,
          Number(lecturer.salaryCoefficient),
          lecturer.professionalRankId,
          contractNumbers.length > 0 ? contractNumbers : undefined,
          filters,
        );
      }

      // Group by semester
      if (options.groupBy === 'semester') {
        result.standardsBySemester = buildStandardsGroupBySemester(
          lecturerStandards,
          lecturer.id,
          ratio,
          educationalSystems,
          moneyIndex,
          lecturer.academicCredentialId,
          Number(lecturer.salaryCoefficient),
          lecturer.professionalRankId,
        );
      }

      // Detail standards (first/second)
      if (options.includeDetail) {
        const classified = classifyStandards(lecturerStandards, lecturer.id, ratio);
        result.firstVisitingStandards = classified.firstVisiting.map((s) =>
          this.mapStandardToResult(s, lecturer, moneyIndex, contractNumbers, filters, educationalSystems),
        );
        result.secondVisitingStandards = classified.secondVisiting.map((s) =>
          this.mapStandardToResult(s, lecturer, moneyIndex, contractNumbers, filters, educationalSystems),
        );
      }

      return result;
    });

    // Sort theo totalStandardHoursInYear nếu có
    if (options.includeTotalHoursInYear) {
      results.sort((a, b) => (b.totalStandardHoursInYear || 0) - (a.totalStandardHoursInYear || 0));
    }

    return { data: results, total };
  }

  /**
   * Query giảng viên mời với dữ liệu projects
   */
  async queryWithProjects(
    filters: QueryFilters,
    options: ProjectsQueryOptions = {},
  ): Promise<PaginatedResult<LecturerProjectsResult>> {
    // 1. Fetch lecturers
    const { data: lecturers, total } = await this.fetchLecturers(filters, {
      hasProjects: true,
      onlyTrainingApprovedProjects: options.onlyTrainingApproved,
      onlyOfficeApprovedProjects: options.onlyOfficeApproved,
    });

    if (lecturers.length === 0) {
      return { data: [], total };
    }

    const lecturerIds = lecturers.map((l) => l.id);

    // 2. Fetch data liên quan
    const [
      projects,
      ratio,
      moneyEntries,
      educationalSystems,
      projectLecturerHours,
      contractNumbers,
      allStandardsForYear,
      allProjectsForYear,
    ] = await Promise.all([
      this.fetchProjects(lecturerIds, filters),
      this.fetchStandardHoursRatio(),
      this.fetchMoneyTable(),
      this.fetchEducationalSystems(),
      this.fetchProjectLecturerHours(),
      options.includeContractNumbers
        ? this.fetchContractNumbers(lecturerIds, filters, ContractNumberType.PROJECT)
        : Promise.resolve([]),
      options.includeTotalHoursInYear ? this.fetchStandardsForYear(lecturerIds, filters) : Promise.resolve([]),
      options.includeTotalHoursInYear ? this.fetchProjectsForYear(lecturerIds, filters) : Promise.resolve([]),
    ]);

    const moneyIndex = buildMoneyLookupIndex(moneyEntries);
    const plhMap = buildProjectLecturerHoursMap(projectLecturerHours);

    // 3. Nhóm projects theo lecturerId
    const projectsByLecturer = this.groupByLecturerId(projects, (p) => [
      p.firstVisitingLecturerId,
      p.secondVisitingLecturerId,
    ]);

    const yearStandardsByLecturer = options.includeTotalHoursInYear
      ? this.groupByLecturerId(allStandardsForYear, (s) => [s.firstVisitingLecturerId, s.secondVisitingLecturerId])
      : new Map();
    const yearProjectsByLecturer = options.includeTotalHoursInYear
      ? this.groupByLecturerId(allProjectsForYear, (p) => [p.firstVisitingLecturerId, p.secondVisitingLecturerId])
      : new Map();

    // 4. Process từng lecturer
    const results: LecturerProjectsResult[] = lecturers.map((lecturer) => {
      const lecturerProjects = projectsByLecturer.get(lecturer.id) || [];

      const baseInfo = this.buildLecturerBaseInfo(lecturer, filters);
      const totalProjectHours = calcTotalProjectHours(lecturerProjects, lecturer.id, plhMap);

      const result: LecturerProjectsResult = {
        ...baseInfo,
        totalProjectHours,
      };

      // Detail fields (flat on result)
      if (options.includeDetailFields) {
        Object.assign(result, this.extractDetailInfo(lecturer));
      }

      // Profile file
      if (options.includeProfileFile) {
        result.profileFile = lecturer.profileFile;
      }

      // Total hours in year
      if (options.includeTotalHoursInYear) {
        const yearStandards = yearStandardsByLecturer.get(lecturer.id) || [];
        const yearProjects = yearProjectsByLecturer.get(lecturer.id) || [];
        const yearStdHours = calcTotalStandardHours(yearStandards, lecturer.id, ratio);
        const yearProjHours = calcTotalProjectHours(yearProjects, lecturer.id, plhMap);
        result.totalStandardHoursInYear = round2(yearStdHours + yearProjHours);
      }

      // Start/End date
      if (options.includeStartEndDate) {
        const dates = this.calcStartEndDate(lecturerProjects);
        result.startDate = dates.startDate;
        // projects: endDate + 1 day (giống logic cũ)
        result.endDate = dates.endDate ? new Date(new Date(dates.endDate).getTime() + 86400000) : null;
      }

      // Group by educational system
      if (options.groupBy === 'educationalSystem' || !options.groupBy) {
        result.educationalSystems = buildProjectsGroupByEducationalSystem(
          lecturerProjects,
          lecturer.id,
          plhMap,
          educationalSystems,
          moneyIndex,
          lecturer.academicCredentialId,
          Number(lecturer.salaryCoefficient),
          lecturer.professionalRankId,
          contractNumbers.length > 0 ? contractNumbers : undefined,
          filters,
        );
      }

      // Group by project batch
      if (options.groupBy === 'projectBatch') {
        result.projectsByBatch = buildProjectsGroupByProjectBatch(
          lecturerProjects,
          lecturer.id,
          plhMap,
          educationalSystems,
          moneyIndex,
          lecturer.academicCredentialId,
          Number(lecturer.salaryCoefficient),
          lecturer.professionalRankId,
        );
      }

      // Detail projects (first/second)
      if (options.includeDetail) {
        const classified = classifyProjects(lecturerProjects, lecturer.id, plhMap);
        result.firstVisitingProjects = classified.firstVisiting.map((p) =>
          this.mapProjectToResult(p, lecturer, moneyIndex, contractNumbers, filters, educationalSystems, plhMap),
        );
        result.secondVisitingProjects = classified.secondVisiting.map((p) =>
          this.mapProjectToResult(p, lecturer, moneyIndex, contractNumbers, filters, educationalSystems, plhMap),
        );
      }

      return result;
    });

    // Sort theo totalStandardHoursInYear nếu có
    if (options.includeTotalHoursInYear) {
      results.sort((a, b) => (b.totalStandardHoursInYear || 0) - (a.totalStandardHoursInYear || 0));
    }

    return { data: results, total };
  }

  // ==================== DATA FETCHING (private) ====================

  private async fetchLecturers(
    filters: QueryFilters,
    options: {
      hasStandards?: boolean;
      hasProjects?: boolean;
      onlyTrainingApprovedStandards?: boolean;
      onlyOfficeApprovedStandards?: boolean;
      onlyTrainingApprovedProjects?: boolean;
      onlyOfficeApprovedProjects?: boolean;
    },
  ): Promise<PaginatedResult<VisitingLecturerEntity>> {
    const repo = this.dataSource.getRepository(VisitingLecturerEntity);
    const qb = repo
      .createQueryBuilder('vl')
      .leftJoinAndSelect('vl.facultyDepartment', 'fd')
      .leftJoinAndSelect('vl.academicCredential', 'ac')
      .leftJoinAndSelect('vl.professionalRank', 'pr');

    // Basic filters trên visiting_lecturer
    this.applyLecturerFilters(qb, filters);

    // Filter: phải có ít nhất 1 standard
    if (options.hasStandards) {
      const subQuery = this.buildStandardExistsSubquery(filters);
      qb.andWhere(`EXISTS (${subQuery})`);
    }

    // Filter: phải có ít nhất 1 project
    if (options.hasProjects) {
      const subQuery = this.buildProjectExistsSubquery(filters);
      qb.andWhere(`EXISTS (${subQuery})`);
    }

    // Filter: tất cả standards phải training_approved
    if (options.onlyTrainingApprovedStandards) {
      qb.andWhere(this.buildAllApprovedCondition('tbl_standards', 'training_approved', filters));
    }

    // Filter: tất cả standards phải office_approved
    if (options.onlyOfficeApprovedStandards) {
      qb.andWhere(this.buildAllApprovedCondition('tbl_standards', 'office_approved', filters));
    }

    // Filter: tất cả projects phải training_approved
    if (options.onlyTrainingApprovedProjects) {
      qb.andWhere(this.buildAllApprovedCondition('tbl_projects', 'training_approved', filters));
    }

    // Filter: tất cả projects phải office_approved
    if (options.onlyOfficeApprovedProjects) {
      qb.andWhere(this.buildAllApprovedCondition('tbl_projects', 'office_approved', filters));
    }

    // Count trước khi pagination
    const total = await qb.getCount();

    const data = await qb.getMany();
    return { data, total };
  }

  private async fetchStandards(lecturerIds: string[], filters: QueryFilters): Promise<StandardEntity[]> {
    if (lecturerIds.length === 0) return [];

    const repo = this.dataSource.getRepository(StandardEntity);
    const qb = repo
      .createQueryBuilder('s')
      .leftJoinAndSelect('s.educationalSystem', 'es')
      .leftJoinAndSelect('s.academicYear', 'ay')
      .leftJoinAndSelect('s.facultyDepartment', 'fd')
      .leftJoinAndSelect('s.course', 'c')
      .where(
        '(s.first_visiting_lecturer_id IN (:...lecturerIds) OR s.second_visiting_lecturer_id IN (:...lecturerIds))',
        { lecturerIds },
      );

    this.applyStandardFilters(qb, filters);
    return qb.getMany();
  }

  private async fetchProjects(lecturerIds: string[], filters: QueryFilters): Promise<ProjectEntity[]> {
    if (lecturerIds.length === 0) return [];

    const repo = this.dataSource.getRepository(ProjectEntity);
    const qb = repo
      .createQueryBuilder('p')
      .leftJoinAndSelect('p.educationalSystem', 'es')
      .leftJoinAndSelect('p.academicYear', 'ay')
      .leftJoinAndSelect('p.facultyDepartment', 'fd')
      .where(
        '(p.first_visiting_lecturer_id IN (:...lecturerIds) OR p.second_visiting_lecturer_id IN (:...lecturerIds))',
        { lecturerIds },
      );

    this.applyProjectFilters(qb, filters);
    return qb.getMany();
  }

  /**
   * Fetch standards cho tính totalStandardHoursInYear (chỉ filter theo academicYearId, không filter semester/educationalSystem)
   */
  private async fetchStandardsForYear(lecturerIds: string[], filters: QueryFilters): Promise<StandardEntity[]> {
    if (lecturerIds.length === 0 || !filters.academicYearId) return [];

    const repo = this.dataSource.getRepository(StandardEntity);
    const qb = repo
      .createQueryBuilder('s')
      .where(
        '(s.first_visiting_lecturer_id IN (:...lecturerIds) OR s.second_visiting_lecturer_id IN (:...lecturerIds))',
        { lecturerIds },
      )
      .andWhere('s.academic_year_id = :academicYearId', { academicYearId: filters.academicYearId });

    if (filters.isStandardPublished !== undefined) {
      qb.andWhere('s.is_official_standard = :isStandardPublished', {
        isStandardPublished: filters.isStandardPublished,
      });
    }
    if (filters.isApproved !== undefined) {
      qb.andWhere('s.office_approved = :isApproved', { isApproved: filters.isApproved });
    }

    return qb.getMany();
  }

  /**
   * Fetch projects cho tính totalStandardHoursInYear
   */
  private async fetchProjectsForYear(lecturerIds: string[], filters: QueryFilters): Promise<ProjectEntity[]> {
    if (lecturerIds.length === 0 || !filters.academicYearId) return [];

    const repo = this.dataSource.getRepository(ProjectEntity);
    const qb = repo
      .createQueryBuilder('p')
      .where(
        '(p.first_visiting_lecturer_id IN (:...lecturerIds) OR p.second_visiting_lecturer_id IN (:...lecturerIds))',
        { lecturerIds },
      )
      .andWhere('p.academic_year_id = :academicYearId', { academicYearId: filters.academicYearId });

    if (filters.isPublished !== undefined) {
      qb.andWhere('p.is_published = :isPublished', { isPublished: filters.isPublished });
    }
    if (filters.isApproved !== undefined) {
      qb.andWhere('p.office_approved = :isApproved', { isApproved: filters.isApproved });
    }

    return qb.getMany();
  }

  private async fetchStandardHoursRatio(): Promise<StandardHoursRatio> {
    const repo = this.dataSource.getRepository(SettingsEntity);
    const setting = await repo.findOne({ where: { key: SETTINGS_KEYS.STANDARD_HOURS_RATIO } });

    if (!setting?.value) {
      return { numerator: 7, denominator: 3 }; // default ratio
    }

    return {
      numerator: Number(setting.value.numerator) || 7,
      denominator: Number(setting.value.denominator) || 3,
    };
  }

  private async fetchMoneyTable(): Promise<LectureInvitationMoneyEntity[]> {
    const repo = this.dataSource.getRepository(LectureInvitationMoneyEntity);
    return repo.find();
  }

  private async fetchEducationalSystems(): Promise<EducationalSystemEntity[]> {
    const repo = this.dataSource.getRepository(EducationalSystemEntity);
    return repo.find();
  }

  private async fetchProjectLecturerHours(): Promise<ProjectLecturerHoursEntity[]> {
    const repo = this.dataSource.getRepository(ProjectLecturerHoursEntity);
    return repo.find();
  }

  private async fetchContractNumbers(
    lecturerIds: string[],
    filters: QueryFilters,
    type: ContractNumberType,
  ): Promise<ContractNumberEntity[]> {
    if (lecturerIds.length === 0) return [];

    const repo = this.dataSource.getRepository(ContractNumberEntity);
    const qb = repo
      .createQueryBuilder('cn')
      .where('cn.visiting_lecturer_id IN (:...lecturerIds)', { lecturerIds })
      .andWhere('cn.type = :type', { type });

    if (filters.academicYearId) {
      qb.andWhere('cn.academic_year_id = :academicYearId', { academicYearId: filters.academicYearId });
    }
    if (filters.semester) {
      qb.andWhere('cn.semester = :semester', { semester: filters.semester });
    }
    if (filters.projectBatch) {
      qb.andWhere('cn.project_batch = :projectBatch', { projectBatch: filters.projectBatch });
    }

    return qb.getMany();
  }

  // ==================== FILTER BUILDERS (private) ====================

  private applyLecturerFilters(qb: SelectQueryBuilder<VisitingLecturerEntity>, filters: QueryFilters): void {
    if (filters.visitingLecturerId) {
      qb.andWhere('vl.id = :visitingLecturerId', { visitingLecturerId: filters.visitingLecturerId });
    }
    if (filters.facultyDepartmentId) {
      const ids = Array.isArray(filters.facultyDepartmentId)
        ? filters.facultyDepartmentId
        : [filters.facultyDepartmentId];
      qb.andWhere('vl.faculty_department_id IN (:...facultyDepartmentIds)', { facultyDepartmentIds: ids });
    }
    if (filters.isMilitary !== undefined) {
      qb.andWhere('vl.is_military = :isMilitary', { isMilitary: filters.isMilitary });
    } else {
      // Default: không lấy quân đội
      qb.andWhere('vl.is_military = :isMilitary', { isMilitary: false });
    }
    if (filters.isRetired !== undefined) {
      qb.andWhere('vl.is_retired = :isRetired', { isRetired: filters.isRetired });
    } else {
      // Default: không lấy đã nghỉ hưu
      qb.andWhere('vl.is_retired = :isRetired', { isRetired: false });
    }
    if (filters.isVisitingLecturerApproved !== undefined) {
      qb.andWhere('vl.academy_approved = :isVisitingLecturerApproved', {
        isVisitingLecturerApproved: filters.isVisitingLecturerApproved,
      });
    }
  }

  private applyStandardFilters(qb: SelectQueryBuilder<StandardEntity>, filters: QueryFilters): void {
    if (filters.academicYearId) {
      qb.andWhere('s.academic_year_id = :academicYearId', { academicYearId: filters.academicYearId });
    }
    if (filters.semester) {
      qb.andWhere('s.semester = :semester', { semester: filters.semester });
    }
    if (filters.educationalSystemId) {
      qb.andWhere('s.educational_system_id = :educationalSystemId', {
        educationalSystemId: filters.educationalSystemId,
      });
    }
    if (filters.isStandardPublished !== undefined) {
      qb.andWhere('s.is_official_standard = :isStandardPublished', {
        isStandardPublished: filters.isStandardPublished,
      });
    }
    if (filters.isApproved !== undefined) {
      qb.andWhere('s.office_approved = :isApproved', { isApproved: filters.isApproved });
    }
  }

  private applyProjectFilters(qb: SelectQueryBuilder<ProjectEntity>, filters: QueryFilters): void {
    if (filters.academicYearId) {
      qb.andWhere('p.academic_year_id = :academicYearId', { academicYearId: filters.academicYearId });
    }
    if (filters.projectBatch) {
      qb.andWhere('p.project_batch = :projectBatch', { projectBatch: filters.projectBatch });
    }
    if (filters.educationalSystemId) {
      qb.andWhere('p.educational_system_id = :educationalSystemId', {
        educationalSystemId: filters.educationalSystemId,
      });
    }
    if (filters.isPublished !== undefined) {
      qb.andWhere('p.is_published = :isPublished', { isPublished: filters.isPublished });
    }
    if (filters.isApproved !== undefined) {
      qb.andWhere('p.office_approved = :isApproved', { isApproved: filters.isApproved });
    }
  }

  /**
   * Build EXISTS subquery cho standards
   */
  private buildStandardExistsSubquery(filters: QueryFilters): string {
    let sql = `
      SELECT 1 FROM tbl_standards std
      WHERE (std.first_visiting_lecturer_id = vl.id OR std.second_visiting_lecturer_id = vl.id)
    `;
    if (filters.academicYearId) sql += ` AND std.academic_year_id = '${filters.academicYearId}'`;
    if (filters.semester) sql += ` AND std.semester = '${filters.semester}'`;
    if (filters.educationalSystemId) sql += ` AND std.educational_system_id = '${filters.educationalSystemId}'`;
    if (filters.isStandardPublished !== undefined)
      sql += ` AND std.is_official_standard = ${filters.isStandardPublished}`;
    if (filters.isApproved !== undefined) sql += ` AND std.office_approved = ${filters.isApproved}`;
    return sql;
  }

  /**
   * Build EXISTS subquery cho projects
   */
  private buildProjectExistsSubquery(filters: QueryFilters): string {
    let sql = `
      SELECT 1 FROM tbl_projects prj
      WHERE (prj.first_visiting_lecturer_id = vl.id AND prj.is_first_visiting_lecturer = true)
          OR (prj.second_visiting_lecturer_id = vl.id AND prj.is_second_visiting_lecturer = true)
    `;
    if (filters.academicYearId) sql += ` AND prj.academic_year_id = '${filters.academicYearId}'`;
    if (filters.projectBatch) sql += ` AND prj.project_batch = ${filters.projectBatch}`;
    if (filters.educationalSystemId) sql += ` AND prj.educational_system_id = '${filters.educationalSystemId}'`;
    if (filters.isPublished !== undefined) sql += ` AND prj.is_published = ${filters.isPublished}`;
    if (filters.isApproved !== undefined) sql += ` AND prj.office_approved = ${filters.isApproved}`;
    return sql;
  }

  /**
   * Build điều kiện "tất cả records đều approved" cho cả first và second
   */
  private buildAllApprovedCondition(table: string, column: string, filters: QueryFilters): string {
    return `
      NOT EXISTS (
        SELECT 1 FROM ${table} item_check
        WHERE item_check.first_visiting_lecturer_id = vl.id
        AND item_check.${column} = FALSE
        ${this.buildItemFilterSql(table, 'item_check', filters)}
      )
      AND NOT EXISTS (
        SELECT 1 FROM ${table} item_check2
        WHERE item_check2.second_visiting_lecturer_id = vl.id
        AND item_check2.${column} = FALSE
        ${this.buildItemFilterSql(table, 'item_check2', filters)}
      )
    `;
  }

  private buildItemFilterSql(table: string, alias: string, filters: QueryFilters): string {
    let sql = '';
    if (filters.academicYearId) sql += ` AND ${alias}.academic_year_id = '${filters.academicYearId}'`;
    if (filters.semester && table === 'tbl_standards') sql += ` AND ${alias}.semester = '${filters.semester}'`;
    if (filters.projectBatch && table === 'tbl_projects')
      sql += ` AND ${alias}.project_batch = ${filters.projectBatch}`;
    if (filters.educationalSystemId) sql += ` AND ${alias}.educational_system_id = '${filters.educationalSystemId}'`;
    if (filters.isStandardPublished !== undefined && table === 'tbl_standards') {
      sql += ` AND ${alias}.is_official_standard = ${filters.isStandardPublished}`;
    }
    if (filters.isPublished !== undefined && table === 'tbl_projects') {
      sql += ` AND ${alias}.is_published = ${filters.isPublished}`;
    }
    if (filters.isApproved !== undefined) {
      sql += ` AND ${alias}.office_approved = ${filters.isApproved}`;
    }
    return sql;
  }

  // ==================== MAPPING HELPERS (private) ====================

  private buildLecturerBaseInfo(lecturer: VisitingLecturerEntity, filters: QueryFilters): LecturerBaseInfo {
    const base: LecturerBaseInfo = {
      id: lecturer.id,
      fullName: lecturer.fullName,
      code: lecturer.code,
      gender: lecturer.gender,
      areTeaching: lecturer.areTeaching,
      salaryCoefficient: Number(lecturer.salaryCoefficient),
      academyApproved: lecturer.academyApproved,
      facultyDepartmentId: lecturer.facultyDepartmentId,
      academicCredentialId: lecturer.academicCredentialId,
      professionalRankId: lecturer.professionalRankId,
      facultyDepartment: lecturer.facultyDepartment
        ? {
            id: lecturer.facultyDepartment.id,
            name: lecturer.facultyDepartment.name,
            code: lecturer.facultyDepartment.code,
          }
        : { id: '', name: '', code: '' },
      academicCredential: lecturer.academicCredential
        ? { id: lecturer.academicCredential.id, name: lecturer.academicCredential.name }
        : { id: '', name: '' },
      professionalRank: lecturer.professionalRank
        ? { id: lecturer.professionalRank.id, name: lecturer.professionalRank.name }
        : { id: '', name: '' },
    };

    // Thêm academicYear nếu có filter
    if (filters.academicYearId) {
      // academicYear sẽ được lấy từ standards/projects nếu cần
      base.academicYear = undefined; // sẽ fill ở nơi sử dụng nếu cần
    }
    if (filters.semester) {
      base.semester = filters.semester;
    }
    if (filters.projectBatch) {
      base.projectBatch = filters.projectBatch;
    }

    return base;
  }

  private extractDetailInfo(lecturer: VisitingLecturerEntity) {
    return {
      email: lecturer.email,
      phone: lecturer.phone,
      workPlace: lecturer.workPlace,
      citizenId: lecturer.citizenId,
      citizenIdAddress: lecturer.citizenIdAddress,
      currentAddress: lecturer.currentAddress,
      position: lecturer.position,
      bankAccount: lecturer.bankAccount,
      bankName: lecturer.bankName,
      bankBranch: lecturer.bankBranch,
      taxCode: lecturer.taxCode,
      citizenIdIssueDate: lecturer.citizenIdIssueDate,
      citizenIdIssuePlace: lecturer.citizenIdIssuePlace,
    };
  }

  private mapStandardToResult(
    standard: StandardEntity & { calculatedHours: number },
    lecturer: VisitingLecturerEntity,
    moneyIndex: ReturnType<typeof buildMoneyLookupIndex>,
    contractNumbers: ContractNumberEntity[],
    filters: QueryFilters,
    educationalSystems: EducationalSystemEntity[],
  ): StandardItemResult {
    const esEntity =
      standard.educationalSystem || educationalSystems.find((e) => e.id === standard.educationalSystemId);

    const esInfo: EducationalSystemInfo = {
      id: esEntity?.id || '',
      educationLevels: esEntity?.educationLevels || '',
      tuitions: esEntity?.tuitions || '',
      countLecturer: esEntity?.countLecturer || 1,
      studentCategory: esEntity?.studentCategory || '',
      money: standard.educationalSystemId
        ? findMoneyFromIndex(
            moneyIndex,
            standard.educationalSystemId,
            lecturer.academicCredentialId,
            Number(lecturer.salaryCoefficient),
            lecturer.professionalRankId,
          )
        : 0,
    };

    // Add contract number info
    if (contractNumbers.length > 0 && standard.educationalSystemId) {
      const cn = contractNumbers.find(
        (c) =>
          c.visitingLecturerId === lecturer.id &&
          c.educationalSystemId === standard.educationalSystemId &&
          c.type === ContractNumberType.INVITATION,
      );
      if (cn) {
        esInfo.contractNumber = cn.contractNumber;
        esInfo.liquidationNumber = cn.liquidationNumber;
        esInfo.firstCharacter = cn.firstCharacter;
        esInfo.lastCharacter = cn.lastCharacter;
      }
      esInfo.contractForm = esEntity?.contractForm;
    }

    return {
      id: standard.id,
      className: standard.className,
      standardHours: standard.calculatedHours,
      semester: standard.semester,
      startDate: standard.startDate ?? null,
      endDate: standard.endDate ?? null,
      academicYear: standard.academicYear
        ? { id: standard.academicYear.id, yearCode: standard.academicYear.yearCode }
        : { id: '', yearCode: '' },
      course: standard.course
        ? {
            id: standard.course.id,
            courseCode: standard.course.courseCode,
            courseName: standard.course.courseName,
            credits: standard.course.credits,
          }
        : { id: '', courseCode: '', courseName: '', credits: 0 },
      facultyDepartment: standard.facultyDepartment
        ? {
            id: standard.facultyDepartment.id,
            name: standard.facultyDepartment.name,
            code: standard.facultyDepartment.code,
          }
        : { id: '', name: '', code: '' },
      educationalSystem: esInfo,
    };
  }

  private mapProjectToResult(
    project: ProjectEntity & { calculatedHours: number },
    lecturer: VisitingLecturerEntity,
    moneyIndex: ReturnType<typeof buildMoneyLookupIndex>,
    contractNumbers: ContractNumberEntity[],
    filters: QueryFilters,
    educationalSystems: EducationalSystemEntity[],
    plhMap: ReturnType<typeof buildProjectLecturerHoursMap>,
  ): ProjectItemResult {
    const esEntity = project.educationalSystem || educationalSystems.find((e) => e.id === project.educationalSystemId);

    const esInfo: EducationalSystemInfo = {
      id: esEntity?.id || '',
      educationLevels: esEntity?.educationLevels || '',
      tuitions: esEntity?.tuitions || '',
      countLecturer: esEntity?.countLecturer || 1,
      studentCategory: esEntity?.studentCategory || '',
      money: project.educationalSystemId
        ? findMoneyFromIndex(
            moneyIndex,
            project.educationalSystemId,
            lecturer.academicCredentialId,
            Number(lecturer.salaryCoefficient),
            lecturer.professionalRankId,
          )
        : 0,
    };

    // Add contract number info
    if (contractNumbers.length > 0 && project.educationalSystemId) {
      const cn = contractNumbers.find(
        (c) =>
          c.visitingLecturerId === lecturer.id &&
          c.educationalSystemId === project.educationalSystemId &&
          c.type === ContractNumberType.PROJECT,
      );
      if (cn) {
        esInfo.contractNumber = cn.contractNumber;
        esInfo.liquidationNumber = cn.liquidationNumber;
        esInfo.firstCharacter = cn.firstCharacter;
        esInfo.lastCharacter = cn.lastCharacter;
      }
      esInfo.contractForm = esEntity?.contractForm;
    }

    return {
      id: project.id,
      topicName: project.topicName,
      studentName: project.studentName,
      studentCode: project.studentCode,
      startDate: project.startDate,
      endDate: project.endDate,
      standardHours: project.calculatedHours,
      projectBatch: project.projectBatch,
      academicYear: project.academicYear
        ? { id: project.academicYear.id, yearCode: project.academicYear.yearCode }
        : { id: '', yearCode: '' },
      facultyDepartment: project.facultyDepartment
        ? {
            id: project.facultyDepartment.id,
            name: project.facultyDepartment.name,
            code: project.facultyDepartment.code,
          }
        : { id: '', name: '', code: '' },
      educationalSystem: esInfo,
    };
  }

  // ==================== UTILITY HELPERS (private) ====================

  /**
   * Nhóm items theo lecturerId (1 item có thể thuộc nhiều lecturers)
   */
  private groupByLecturerId<T>(items: T[], getIds: (item: T) => (string | null | undefined)[]): Map<string, T[]> {
    const map = new Map<string, T[]>();

    for (const item of items) {
      const ids = getIds(item).filter((id): id is string => !!id);
      for (const id of ids) {
        if (!map.has(id)) {
          map.set(id, []);
        }
        map.get(id)!.push(item);
      }
    }

    return map;
  }

  /**
   * Tính min start date và max end date từ danh sách items có startDate/endDate
   */
  private calcStartEndDate(items: Array<{ startDate?: Date | null; endDate?: Date | null }>): {
    startDate: Date | null;
    endDate: Date | null;
  } {
    let minStart: Date | null = null;
    let maxEnd: Date | null = null;

    for (const item of items) {
      if (item.startDate) {
        const d = new Date(item.startDate);
        if (!minStart || d < minStart) minStart = d;
      }
      if (item.endDate) {
        const d = new Date(item.endDate);
        if (!maxEnd || d > maxEnd) maxEnd = d;
      }
    }

    return { startDate: minStart, endDate: maxEnd };
  }
}
