import { ContractNumberEntity, ContractNumberType } from 'src/database/entities/contract-number.entity';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { ProjectEntity } from 'src/database/entities/project.entity';
import { StandardEntity } from 'src/database/entities/standard.entity';
import { VisitingLecturerEntity } from 'src/database/entities/visiting-lecturer.entity';
import { round2 } from 'src/shared/utils/utils';
import { DataSource, SelectQueryBuilder } from 'typeorm';
import {
  applyProjectFilters,
  applyStandardFilters,
  buildMoneyLookupIndex,
  buildProjectLecturerHoursMap,
  buildProjectsGroupByEducationalSystem,
  buildProjectsGroupByProjectBatch,
  buildStandardsGroupByEducationalSystem,
  buildStandardsGroupBySemester,
  calcStartEndDate,
  calcTotalProjectHours,
  calcTotalStandardHours,
  classifyProjects,
  classifyStandards,
  extractDetailInfo,
  fetchEducationalSystems,
  fetchMoneyTable,
  fetchProjectLecturerHours,
  fetchStandardHoursRatio,
  findMoney as findMoneyFromIndex,
  groupByLecturerId,
  type SummaryBuilderContext,
} from '../helpers';
import { EducationalSystemInfo, ProjectItemResult, Result, StandardItemResult } from '../types';
import {
  LecturerBaseInfo,
  LecturerProjectsResult,
  LecturerStandardsResult,
  ProjectsQueryOptions,
  QueryFilters,
  StandardsQueryOptions,
} from './types';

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
   */
  async queryWithStandards(
    filters: QueryFilters,
    options: StandardsQueryOptions = {},
  ): Promise<Result<LecturerStandardsResult>> {
    const { data: lecturers, total } = await this.fetchLecturers(filters, {
      hasStandards: true,
      onlyTrainingApprovedStandards: options.onlyTrainingApproved,
      onlyOfficeApprovedStandards: options.onlyOfficeApproved,
    });

    if (lecturers.length === 0) {
      return { data: [], total };
    }

    const lecturerIds = lecturers.map((l) => l.id);

    const [
      standards,
      ratio,
      moneyEntries,
      educationalSystems,
      contractNumbers,
      allStdsForYear,
      allPrjsForYear,
      plhEntries,
    ] = await Promise.all([
      this.fetchStandards(lecturerIds, filters),
      fetchStandardHoursRatio(this.dataSource),
      fetchMoneyTable(this.dataSource),
      fetchEducationalSystems(this.dataSource),
      options.includeContractNumbers
        ? this.fetchContractNumbers(lecturerIds, filters, ContractNumberType.INVITATION)
        : Promise.resolve([]),
      options.includeTotalHoursInYear ? this.fetchStandardsForYear(lecturerIds, filters) : Promise.resolve([]),
      options.includeTotalHoursInYear ? this.fetchProjectsForYear(lecturerIds, filters) : Promise.resolve([]),
      options.includeTotalHoursInYear ? fetchProjectLecturerHours(this.dataSource) : Promise.resolve([]),
    ]);

    const moneyIndex = buildMoneyLookupIndex(moneyEntries);
    const plhMap = buildProjectLecturerHoursMap(plhEntries);

    const standardsByLecturer = groupByLecturerId(standards, (s) => [
      s.firstVisitingLecturerId,
      s.secondVisitingLecturerId,
    ]);
    const yearStdByLecturer = options.includeTotalHoursInYear
      ? groupByLecturerId(allStdsForYear, (s) => [s.firstVisitingLecturerId, s.secondVisitingLecturerId])
      : new Map();
    const yearPrjByLecturer = options.includeTotalHoursInYear
      ? groupByLecturerId(allPrjsForYear, (p) => [p.firstVisitingLecturerId, p.secondVisitingLecturerId])
      : new Map();

    const results: LecturerStandardsResult[] = lecturers.map((lecturer) => {
      const lecturerStandards = standardsByLecturer.get(lecturer.id) || [];
      const baseInfo = this.buildLecturerBaseInfo(lecturer, filters);
      const totalStandardHours = calcTotalStandardHours(lecturerStandards, lecturer.id, ratio, 'VISITING');

      const result: LecturerStandardsResult = { ...baseInfo, totalStandardHours };

      if (options.includeDetailFields) {
        Object.assign(result, extractDetailInfo(lecturer));
      }
      if (options.includeProfileFile) {
        result.profileFile = lecturer.profileFile;
      }
      if (options.includeTotalHoursInYear) {
        const yearStds = yearStdByLecturer.get(lecturer.id) || [];
        const yearPrjs = yearPrjByLecturer.get(lecturer.id) || [];
        result.totalStandardHoursInYear = round2(
          calcTotalStandardHours(yearStds, lecturer.id, ratio, 'VISITING') +
            calcTotalProjectHours(yearPrjs, lecturer.id, plhMap, 'VISITING'),
        );
      }
      if (options.includeStartEndDate) {
        const dates = calcStartEndDate(lecturerStandards);
        result.startDate = dates.startDate;
        result.endDate = dates.endDate;
      }

      const ctx = this.buildSummaryContext(lecturer, contractNumbers, filters);

      if (options.groupBy === 'educationalSystem' || !options.groupBy) {
        result.educationalSystems = buildStandardsGroupByEducationalSystem(
          lecturerStandards,
          ratio,
          educationalSystems,
          moneyIndex,
          ctx,
        );
      }
      if (options.groupBy === 'semester') {
        result.standardsBySemester = buildStandardsGroupBySemester(
          lecturerStandards,
          ratio,
          educationalSystems,
          moneyIndex,
          ctx,
        );
      }
      if (options.includeDetail) {
        const classified = classifyStandards(lecturerStandards, lecturer.id, ratio, 'VISITING');
        result.firstVisitingStandards = classified.firstLecturer.map((s) =>
          this.mapStandardToResult(s, lecturer, moneyIndex, contractNumbers, filters, educationalSystems),
        );
        result.secondVisitingStandards = classified.secondLecturer.map((s) =>
          this.mapStandardToResult(s, lecturer, moneyIndex, contractNumbers, filters, educationalSystems),
        );
      }

      return result;
    });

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
  ): Promise<Result<LecturerProjectsResult>> {
    const { data: lecturers, total } = await this.fetchLecturers(filters, {
      hasProjects: true,
      onlyTrainingApprovedProjects: options.onlyTrainingApproved,
      onlyOfficeApprovedProjects: options.onlyOfficeApproved,
    });

    if (lecturers.length === 0) {
      return { data: [], total };
    }

    const lecturerIds = lecturers.map((l) => l.id);

    const [
      projects,
      ratio,
      moneyEntries,
      educationalSystems,
      plhEntries,
      contractNumbers,
      allStdsForYear,
      allPrjsForYear,
    ] = await Promise.all([
      this.fetchProjects(lecturerIds, filters),
      fetchStandardHoursRatio(this.dataSource),
      fetchMoneyTable(this.dataSource),
      fetchEducationalSystems(this.dataSource),
      fetchProjectLecturerHours(this.dataSource),
      options.includeContractNumbers
        ? this.fetchContractNumbers(lecturerIds, filters, ContractNumberType.PROJECT)
        : Promise.resolve([]),
      options.includeTotalHoursInYear ? this.fetchStandardsForYear(lecturerIds, filters) : Promise.resolve([]),
      options.includeTotalHoursInYear ? this.fetchProjectsForYear(lecturerIds, filters) : Promise.resolve([]),
    ]);

    const moneyIndex = buildMoneyLookupIndex(moneyEntries);
    const plhMap = buildProjectLecturerHoursMap(plhEntries);

    const projectsByLecturer = groupByLecturerId(projects, (p) => [
      p.firstVisitingLecturerId,
      p.secondVisitingLecturerId,
    ]);
    const yearStdByLecturer = options.includeTotalHoursInYear
      ? groupByLecturerId(allStdsForYear, (s) => [s.firstVisitingLecturerId, s.secondVisitingLecturerId])
      : new Map();
    const yearPrjByLecturer = options.includeTotalHoursInYear
      ? groupByLecturerId(allPrjsForYear, (p) => [p.firstVisitingLecturerId, p.secondVisitingLecturerId])
      : new Map();

    const results: LecturerProjectsResult[] = lecturers.map((lecturer) => {
      const lecturerProjects = projectsByLecturer.get(lecturer.id) || [];
      const baseInfo = this.buildLecturerBaseInfo(lecturer, filters);
      const totalProjectHours = calcTotalProjectHours(lecturerProjects, lecturer.id, plhMap, 'VISITING');

      const result: LecturerProjectsResult = { ...baseInfo, totalProjectHours };

      if (options.includeDetailFields) {
        Object.assign(result, extractDetailInfo(lecturer));
      }
      if (options.includeProfileFile) {
        result.profileFile = lecturer.profileFile;
      }
      if (options.includeTotalHoursInYear) {
        const yearStds = yearStdByLecturer.get(lecturer.id) || [];
        const yearPrjs = yearPrjByLecturer.get(lecturer.id) || [];
        result.totalStandardHoursInYear = round2(
          calcTotalStandardHours(yearStds, lecturer.id, ratio, 'VISITING') +
            calcTotalProjectHours(yearPrjs, lecturer.id, plhMap, 'VISITING'),
        );
      }
      if (options.includeStartEndDate) {
        const dates = calcStartEndDate(lecturerProjects);
        result.startDate = dates.startDate;
        result.endDate = dates.endDate ? new Date(new Date(dates.endDate).getTime() + 86400000) : null;
      }

      const ctx = this.buildSummaryContext(lecturer, contractNumbers, filters);

      if (options.groupBy === 'educationalSystem' || !options.groupBy) {
        result.educationalSystems = buildProjectsGroupByEducationalSystem(
          lecturerProjects,
          plhMap,
          educationalSystems,
          moneyIndex,
          ctx,
        );
      }
      if (options.groupBy === 'projectBatch') {
        result.projectsByBatch = buildProjectsGroupByProjectBatch(
          lecturerProjects,
          plhMap,
          educationalSystems,
          moneyIndex,
          ctx,
        );
      }
      if (options.includeDetail) {
        const classified = classifyProjects(lecturerProjects, lecturer.id, plhMap, 'VISITING');
        result.firstVisitingProjects = classified.firstLecturer.map((p) =>
          this.mapProjectToResult(p, lecturer, moneyIndex, contractNumbers, filters, educationalSystems),
        );
        result.secondVisitingProjects = classified.secondLecturer.map((p) =>
          this.mapProjectToResult(p, lecturer, moneyIndex, contractNumbers, filters, educationalSystems),
        );
      }

      return result;
    });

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
  ): Promise<Result<VisitingLecturerEntity>> {
    const repo = this.dataSource.getRepository(VisitingLecturerEntity);
    const qb = repo
      .createQueryBuilder('vl')
      .leftJoinAndSelect('vl.facultyDepartment', 'fd')
      .leftJoinAndSelect('vl.academicCredential', 'ac')
      .leftJoinAndSelect('vl.professionalRank', 'pr');

    this.applyLecturerFilters(qb, filters);

    if (options.hasStandards) {
      qb.andWhere(`EXISTS (${this.buildStandardExistsSubquery(filters)})`);
    }
    if (options.hasProjects) {
      qb.andWhere(`EXISTS (${this.buildProjectExistsSubquery(filters)})`);
    }
    if (options.onlyTrainingApprovedStandards) {
      qb.andWhere(this.buildAllApprovedCondition('tbl_standards', 'training_approved', filters));
    }
    if (options.onlyOfficeApprovedStandards) {
      qb.andWhere(this.buildAllApprovedCondition('tbl_standards', 'office_approved', filters));
    }
    if (options.onlyTrainingApprovedProjects) {
      qb.andWhere(this.buildAllApprovedCondition('tbl_projects', 'training_approved', filters));
    }
    if (options.onlyOfficeApprovedProjects) {
      qb.andWhere(this.buildAllApprovedCondition('tbl_projects', 'office_approved', filters));
    }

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

    applyStandardFilters(qb, filters);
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

    applyProjectFilters(qb, filters);
    return qb.getMany();
  }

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
      qb.andWhere('vl.is_military = :isMilitary', { isMilitary: false });
    }
    if (filters.isRetired !== undefined) {
      qb.andWhere('vl.is_retired = :isRetired', { isRetired: filters.isRetired });
    } else {
      qb.andWhere('vl.is_retired = :isRetired', { isRetired: false });
    }
    if (filters.isVisitingLecturerApproved !== undefined) {
      qb.andWhere('vl.academy_approved = :isVisitingLecturerApproved', {
        isVisitingLecturerApproved: filters.isVisitingLecturerApproved,
      });
    }
  }

  private buildStandardExistsSubquery(filters: QueryFilters): string {
    let sql = `SELECT 1 FROM tbl_standards std WHERE (std.first_visiting_lecturer_id = vl.id OR std.second_visiting_lecturer_id = vl.id)`;
    if (filters.academicYearId) sql += ` AND std.academic_year_id = '${filters.academicYearId}'`;
    if (filters.semester) sql += ` AND std.semester = '${filters.semester}'`;
    if (filters.educationalSystemId) sql += ` AND std.educational_system_id = '${filters.educationalSystemId}'`;
    if (filters.isStandardPublished !== undefined)
      sql += ` AND std.is_official_standard = ${filters.isStandardPublished}`;
    if (filters.isApproved !== undefined) sql += ` AND std.office_approved = ${filters.isApproved}`;
    return sql;
  }

  private buildProjectExistsSubquery(filters: QueryFilters): string {
    let sql = `SELECT 1 FROM tbl_projects prj WHERE (prj.first_visiting_lecturer_id = vl.id AND prj.is_first_visiting_lecturer = true) OR (prj.second_visiting_lecturer_id = vl.id AND prj.is_second_visiting_lecturer = true)`;
    if (filters.academicYearId) sql += ` AND prj.academic_year_id = '${filters.academicYearId}'`;
    if (filters.projectBatch) sql += ` AND prj.project_batch = ${filters.projectBatch}`;
    if (filters.educationalSystemId) sql += ` AND prj.educational_system_id = '${filters.educationalSystemId}'`;
    if (filters.isPublished !== undefined) sql += ` AND prj.is_published = ${filters.isPublished}`;
    if (filters.isApproved !== undefined) sql += ` AND prj.office_approved = ${filters.isApproved}`;
    return sql;
  }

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

  private buildSummaryContext(
    lecturer: VisitingLecturerEntity,
    contractNumbers: ContractNumberEntity[],
    filters: QueryFilters,
  ): SummaryBuilderContext {
    return {
      lecturerId: lecturer.id,
      mode: 'VISITING',
      academicCredentialId: lecturer.academicCredentialId,
      salaryCoefficient: Number(lecturer.salaryCoefficient),
      professionalRankId: lecturer.professionalRankId,
      contractNumbers: contractNumbers.length > 0 ? contractNumbers : undefined,
      filters,
    };
  }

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

    if (filters.academicYearId) base.academicYear = undefined;
    if (filters.semester) base.semester = filters.semester;
    if (filters.projectBatch) base.projectBatch = filters.projectBatch;

    return base;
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
}
