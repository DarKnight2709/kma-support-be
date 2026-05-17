import { ContractNumberEntity, ContractNumberType } from 'src/database/entities/contract-number.entity';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { ProjectEntity } from 'src/database/entities/project.entity';
import { StandardEntity } from 'src/database/entities/standard.entity';
import { VisitingLecturerEntity } from 'src/database/entities/visiting-lecturer.entity';
import { round2 } from 'src/shared/utils/utils';
import { DataSource, ObjectLiteral, SelectQueryBuilder } from 'typeorm';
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
  getTeachingAssignmentIds,
  groupByLecturerId,
  type MoneyLookupIndex,
  type ProjectLecturerHoursMap,
  type SummaryBuilderContext,
} from '../helpers';
import { fetchTaxSettings } from '../helpers/data-fetchers';
import { BaseQueryFilters, EducationalSystemInfo, ProjectItemResult, Result, StandardItemResult } from '../types';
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
 * - Fetch data từ DB bằng TypeORM (parameterized queries — KHÔNG raw SQL)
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
      onlyTrainingApproved: options.onlyTrainingApproved ? 'standard' : undefined,
      onlyOfficeApproved: options.onlyOfficeApproved ? 'standard' : undefined,
    });

    if (lecturers.length === 0) {
      return { data: [], total };
    }

    const lecturerIds = lecturers.map((l) => l.id);

    const [standards, ratio, taxSettings, moneyEntries, educationalSystems, contractNumbers, yearData, plhEntries] =
      await Promise.all([
        this.fetchStandards(lecturerIds, filters),
        fetchStandardHoursRatio(this.dataSource),
        fetchTaxSettings(this.dataSource),
        fetchMoneyTable(this.dataSource),
        fetchEducationalSystems(this.dataSource),
        options.includeContractNumbers
          ? this.fetchContractNumbers(lecturerIds, filters, ContractNumberType.INVITATION)
          : Promise.resolve([]),
        options.includeTotalHoursInYear
          ? this.fetchYearData(lecturerIds, filters)
          : Promise.resolve({ standards: [] as StandardEntity[], projects: [] as ProjectEntity[] }),
        options.includeTotalHoursInYear ? fetchProjectLecturerHours(this.dataSource) : Promise.resolve([]),
      ]);

    const moneyIndex = buildMoneyLookupIndex(moneyEntries);
    const plhMap = buildProjectLecturerHoursMap(plhEntries);

    const standardsByLecturer = groupByLecturerId(standards, (s) => getTeachingAssignmentIds(s, 'VISITING'));
    const { stdMap: yearStdByLecturer, prjMap: yearPrjByLecturer } = this.buildYearMaps(
      yearData,
      options.includeTotalHoursInYear,
    );

    const results: LecturerStandardsResult[] = [];

    for (const lecturer of lecturers) {
      const lecturerStandards = standardsByLecturer.get(lecturer.id) || [];

      // Bảo vệ: chỉ giữ các giảng viên thực sự có standards sau khi áp dụng đầy đủ filter
      if (lecturerStandards.length === 0) {
        continue;
      }

      const baseInfo = this.buildLecturerBaseInfo(lecturer, filters);
      const totalStandardHours = calcTotalStandardHours(lecturerStandards, lecturer.id, ratio, 'VISITING');

      const result: LecturerStandardsResult = { ...baseInfo, totalStandardHours };

      this.applyCommonOptionalFields(result, lecturer, options, yearStdByLecturer, yearPrjByLecturer, ratio, plhMap);

      if (options.includeStartEndDate) {
        const dates = calcStartEndDate(lecturerStandards);
        result.startDate = dates.startDate;
        result.endDate = dates.endDate ? new Date(new Date(dates.endDate).getTime() + 86400000) : null;
      }

      if (options.includeDetail) {
        const classified = classifyStandards(lecturerStandards, lecturer.id, ratio, 'VISITING');
        result.firstVisitingStandards = classified.firstLecturer.map((s) =>
          this.mapStandardToResult(s, lecturer, moneyIndex, contractNumbers, educationalSystems),
        );
        result.secondVisitingStandards = classified.secondLecturer.map((s) =>
          this.mapStandardToResult(s, lecturer, moneyIndex, contractNumbers, educationalSystems),
        );
      }

      const ctx = this.buildSummaryContext(lecturer, contractNumbers, filters);

      if (options.groupBy === 'educationalSystem') {
        const eds = buildStandardsGroupByEducationalSystem(
          lecturerStandards,
          ratio,
          educationalSystems,
          moneyIndex,
          ctx,
          taxSettings,
        );
        eds.map((ed) => results.push({ ...result, educationalSystem: ed }));
      } else if (options.groupBy === 'semester') {
        const semesters = buildStandardsGroupBySemester(
          lecturerStandards,
          ratio,
          educationalSystems,
          moneyIndex,
          ctx,
          taxSettings,
        );
        semesters.map((semester) => results.push({ ...result, standardsBySemester: semester }));
      } else {
        results.push(result);
      }
    }

    if (options.includeTotalHoursInYear) {
      results.sort((a, b) => (Number(b.totalStandardHoursInYear) || 0) - (Number(a.totalStandardHoursInYear) || 0));
    }

    // total phản ánh đúng số giảng viên có ít nhất 1 standard theo filter
    return { data: results, total: results.length };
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
      onlyTrainingApproved: options.onlyTrainingApproved ? 'project' : undefined,
      onlyOfficeApproved: options.onlyOfficeApproved ? 'project' : undefined,
    });

    if (lecturers.length === 0) {
      return { data: [], total };
    }

    const lecturerIds = lecturers.map((l) => l.id);

    const [projects, ratio, taxSettings, moneyEntries, educationalSystems, plhEntries, contractNumbers, yearData] =
      await Promise.all([
        this.fetchProjects(lecturerIds, filters),
        fetchStandardHoursRatio(this.dataSource),
        fetchTaxSettings(this.dataSource),
        fetchMoneyTable(this.dataSource),
        fetchEducationalSystems(this.dataSource),
        fetchProjectLecturerHours(this.dataSource),
        options.includeContractNumbers
          ? this.fetchContractNumbers(lecturerIds, filters, ContractNumberType.PROJECT)
          : Promise.resolve([]),
        options.includeTotalHoursInYear
          ? this.fetchYearData(lecturerIds, filters)
          : Promise.resolve({ standards: [] as StandardEntity[], projects: [] as ProjectEntity[] }),
      ]);

    const moneyIndex = buildMoneyLookupIndex(moneyEntries);
    const plhMap = buildProjectLecturerHoursMap(plhEntries);

    const projectsByLecturer = groupByLecturerId(projects, (p) => getTeachingAssignmentIds(p, 'VISITING'));
    const { stdMap: yearStdByLecturer, prjMap: yearPrjByLecturer } = this.buildYearMaps(
      yearData,
      options.includeTotalHoursInYear,
    );

    const results: LecturerProjectsResult[] = [];

    for (const lecturer of lecturers) {
      const lecturerProjects = projectsByLecturer.get(lecturer.id) || [];
      const baseInfo = this.buildLecturerBaseInfo(lecturer, filters);
      const totalProjectHours = calcTotalProjectHours(lecturerProjects, lecturer.id, plhMap, 'VISITING');

      const result: LecturerProjectsResult = { ...baseInfo, totalProjectHours };

      this.applyCommonOptionalFields(result, lecturer, options, yearStdByLecturer, yearPrjByLecturer, ratio, plhMap);

      if (options.includeStartEndDate) {
        const dates = calcStartEndDate(lecturerProjects);
        result.startDate = dates.startDate;
        result.endDate = dates.endDate ? new Date(new Date(dates.endDate).getTime() + 86400000) : null;
      }

      if (options.includeDetail) {
        const classified = classifyProjects(lecturerProjects, lecturer.id, plhMap, 'VISITING');
        result.firstVisitingProjects = classified.firstLecturer.map((p) =>
          this.mapProjectToResult(p, lecturer, moneyIndex, contractNumbers, educationalSystems),
        );
        result.secondVisitingProjects = classified.secondLecturer.map((p) =>
          this.mapProjectToResult(p, lecturer, moneyIndex, contractNumbers, educationalSystems),
        );
      }

      const ctx = this.buildSummaryContext(lecturer, contractNumbers, filters);

      if (options.groupBy === 'educationalSystem') {
        const eds = buildProjectsGroupByEducationalSystem(
          lecturerProjects,
          plhMap,
          educationalSystems,
          moneyIndex,
          ctx,
          taxSettings,
        );
        eds.map((ed) => results.push({ ...result, educationalSystem: ed }));
      } else if (options.groupBy === 'projectBatch') {
        const batches = buildProjectsGroupByProjectBatch(
          lecturerProjects,
          plhMap,
          educationalSystems,
          moneyIndex,
          ctx,
          taxSettings,
        );
        batches.map((batch) => results.push({ ...result, projectsByBatch: batch }));
      } else {
        results.push(result);
      }
    }

    if (options.includeTotalHoursInYear) {
      results.sort((a, b) => (Number(b.totalStandardHoursInYear) || 0) - (Number(a.totalStandardHoursInYear) || 0));
    }

    return { data: results, total };
  }

  // ==================== SHARED HELPERS ====================

  /**
   * Apply optional fields chung giữa queryWithStandards và queryWithProjects
   * (includeDetailFields, includeProfileFile, includeTotalHoursInYear)
   */
  private applyCommonOptionalFields(
    result: LecturerStandardsResult | LecturerProjectsResult,
    lecturer: VisitingLecturerEntity,
    options: { includeDetailFields?: boolean; includeProfileFile?: boolean; includeTotalHoursInYear?: boolean },
    yearStdByLecturer: Map<string, StandardEntity[]>,
    yearPrjByLecturer: Map<string, ProjectEntity[]>,
    ratio: { numerator: number; denominator: number },
    plhMap: ProjectLecturerHoursMap,
  ): void {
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
  }

  /**
   * Build year data maps cho totalHoursInYear calculation
   */
  private buildYearMaps(
    yearData: { standards: StandardEntity[]; projects: ProjectEntity[] },
    include?: boolean,
  ): { stdMap: Map<string, StandardEntity[]>; prjMap: Map<string, ProjectEntity[]> } {
    if (!include) {
      return { stdMap: new Map(), prjMap: new Map() };
    }
    return {
      stdMap: groupByLecturerId(yearData.standards, (s) => getTeachingAssignmentIds(s, 'VISITING')),
      prjMap: groupByLecturerId(yearData.projects, (p) => getTeachingAssignmentIds(p, 'VISITING')),
    };
  }

  // ==================== DATA FETCHING (private) ====================

  private async fetchLecturers(
    filters: QueryFilters,
    options: {
      hasStandards?: boolean;
      hasProjects?: boolean;
      onlyTrainingApproved?: 'standard' | 'project';
      onlyOfficeApproved?: 'standard' | 'project';
    },
  ): Promise<Result<VisitingLecturerEntity>> {
    const repo = this.dataSource.getRepository(VisitingLecturerEntity);
    const qb = repo
      .createQueryBuilder('vl')
      .leftJoinAndSelect('vl.facultyDepartment', 'fd')
      .leftJoinAndSelect('vl.academicCredential', 'ac')
      .leftJoinAndSelect('vl.professionalRank', 'pr')
      .leftJoinAndSelect('vl.approvalWorkflowInstance', 'vlApprovalInstance');

    this.applyLecturerFilters(qb, filters);

    if (options.hasStandards) {
      const sub = this.buildStandardExistsSubquery(filters);
      qb.andWhere(`EXISTS (${sub.getQuery()})`, sub.getParameters());
    }

    if (options.hasProjects) {
      const sub = this.buildProjectExistsSubquery(filters);
      qb.andWhere(`EXISTS (${sub.getQuery()})`, sub.getParameters());
    }

    if (options.onlyTrainingApproved) {
      this.applyAllApprovedCondition(qb, options.onlyTrainingApproved, 2, filters);
    }
    if (options.onlyOfficeApproved) {
      this.applyAllApprovedCondition(qb, options.onlyOfficeApproved, 3, filters);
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
      .leftJoinAndSelect('s.semester', 'sem')
      .leftJoinAndSelect('s.facultyDepartment', 'fd')
      .leftJoinAndSelect('s.course', 'c')
      .leftJoinAndSelect('s.teachingAssignments', 'sta')
      .leftJoinAndSelect('s.approvalWorkflowInstance', 'sWorkflowInstance')
      .where('sta.visiting_lecturer_id IN (:...lecturerIds)', { lecturerIds });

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
      .leftJoinAndSelect('p.projectBatch', 'pb')
      .leftJoinAndSelect('p.teachingAssignments', 'pta')
      .leftJoinAndSelect('p.approvalWorkflowInstance', 'pWorkflowInstance')
      .where('pta.visiting_lecturer_id IN (:...lecturerIds)', { lecturerIds });

    applyProjectFilters(qb, filters);
    return qb.getMany();
  }

  /**
   * Fetch cả standards và projects cho cả năm (dùng cho tính totalHoursInYear).
   * Tái sử dụng applyStandardFilters/applyProjectFilters với year-only filters
   * thay vì viết lại filter logic.
   */
  private async fetchYearData(
    lecturerIds: string[],
    filters: QueryFilters,
  ): Promise<{ standards: StandardEntity[]; projects: ProjectEntity[] }> {
    if (lecturerIds.length === 0 || !filters.academicYearId) {
      return { standards: [], projects: [] };
    }

    // Year-only filters — chỉ giữ fields cần cho year query
    const yearFilters: BaseQueryFilters = {
      academicYearId: filters.academicYearId,
      isApproved: filters.isApproved,
      isStandardPublished: filters.isStandardPublished,
      isProjectPublished: filters.isProjectPublished,
    };

    const stdRepo = this.dataSource.getRepository(StandardEntity);
    const stdQb = stdRepo
      .createQueryBuilder('s')
      .leftJoinAndSelect('s.teachingAssignments', 'sta')
      .where('sta.visiting_lecturer_id IN (:...lecturerIds)', { lecturerIds });
    applyStandardFilters(stdQb, yearFilters);

    const prjRepo = this.dataSource.getRepository(ProjectEntity);
    const prjQb = prjRepo
      .createQueryBuilder('p')
      .leftJoinAndSelect('p.teachingAssignments', 'pta')
      .where('pta.visiting_lecturer_id IN (:...lecturerIds)', { lecturerIds });
    applyProjectFilters(prjQb, yearFilters);

    const [standards, projects] = await Promise.all([stdQb.getMany(), prjQb.getMany()]);

    return { standards, projects };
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
    if (filters.semesterId) {
      if (Array.isArray(filters.semesterId)) {
        qb.andWhere('cn.semester_id IN (:...semesterIds)', { semesterIds: filters.semesterId });
      } else {
        qb.andWhere('cn.semester_id = :semesterId', { semesterId: filters.semesterId });
      }
    }
    if (filters.projectBatchId) {
      qb.andWhere('cn.project_batch_id = :projectBatchId', { projectBatchId: filters.projectBatchId });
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
    // Thuộc quân đội
    if (filters.isMilitary !== undefined) {
      qb.andWhere('vl.is_military = :isMilitary', { isMilitary: filters.isMilitary });
    }
    // Đã nghỉ hưu
    if (filters.isRetired !== undefined) {
      qb.andWhere('vl.is_retired = :isRetired', { isRetired: filters.isRetired });
    }
    if (filters.isVisitingLecturerApproved !== undefined) {
      filters.isVisitingLecturerApproved
        ? qb.andWhere(`vlApprovalInstance.currentLevel >= :minApproval`, { minApproval: 3 })
        : qb.andWhere(`(vlApprovalInstance.id IS NULL OR vlApprovalInstance.currentLevel < :minApproval)`, {
            minApproval: 3,
          });
    }
  }

  /**
   * Apply common filters cho subquery (reusable giữa standard/project subqueries)
   */
  private applyCommonSubqueryFilters(
    sub: SelectQueryBuilder<ObjectLiteral>,
    alias: string,
    filters: QueryFilters,
  ): void {
    if (filters.academicYearId) {
      sub.andWhere(`${alias}.academic_year_id = :academicYearId`, { academicYearId: filters.academicYearId });
    }
    if (filters.educationalSystemId) {
      sub.andWhere(`${alias}.educational_system_id = :educationalSystemId`, {
        educationalSystemId: filters.educationalSystemId,
      });
    }
    if (filters.isApproved !== undefined) {
      const approvalAlias = `${alias}_approval_instance`;
      const resourceType = alias === 'std' ? 'standard' : 'project';
      sub.leftJoin(
        'tbl_approval_workflow_instances',
        approvalAlias,
        `${approvalAlias}.resource_id = ${alias}.id AND ${approvalAlias}.resource_type = :${approvalAlias}ResourceType`,
        { [`${approvalAlias}ResourceType`]: resourceType },
      );
      filters.isApproved
        ? sub.andWhere(`${approvalAlias}.current_level >= :minApproval`, { minApproval: 3 })
        : sub.andWhere(`(${approvalAlias}.id IS NULL OR ${approvalAlias}.current_level < :minApproval)`, {
            minApproval: 3,
          });
    }
  }

  private buildStandardExistsSubquery(filters: QueryFilters): SelectQueryBuilder<StandardEntity> {
    const repo = this.dataSource.getRepository(StandardEntity);
    const sub = repo
      .createQueryBuilder('std')
      .select('1')
      .innerJoin('std.teachingAssignments', 'std_ta')
      .where('std_ta.visiting_lecturer_id = vl.id');

    this.applyCommonSubqueryFilters(sub, 'std', filters);

    if (filters.semesterId) {
      if (Array.isArray(filters.semesterId)) {
        sub.andWhere('std.semester_id IN (:...semesterIds)', { semesterIds: filters.semesterId });
      } else {
        sub.andWhere('std.semester_id = :semesterId', { semesterId: filters.semesterId });
      }
    }
    if (filters.isStandardPublished !== undefined) {
      sub.andWhere('std.is_official = :isStandardPublished', {
        isStandardPublished: filters.isStandardPublished,
      });
    }

    return sub;
  }

  private buildProjectExistsSubquery(filters: QueryFilters): SelectQueryBuilder<ProjectEntity> {
    const repo = this.dataSource.getRepository(ProjectEntity);
    const sub = repo
      .createQueryBuilder('prj')
      .select('1')
      .innerJoin('prj.teachingAssignments', 'prj_ta')
      .where('prj_ta.visiting_lecturer_id = vl.id');

    this.applyCommonSubqueryFilters(sub, 'prj', filters);

    if (filters.projectBatchId) {
      sub.andWhere('prj.project_batch_id = :projectBatchId', { projectBatchId: filters.projectBatchId });
    }
    if (filters.isProjectPublished !== undefined) {
      sub.andWhere('prj.is_published = :isPublished', { isPublished: filters.isProjectPublished });
    }

    return sub;
  }

  /**
   * ✅ Thay thế buildAllApprovedCondition + buildItemFilterSql cũ (SQL injection risk)
   * Dùng TypeORM QueryBuilder với parameterized queries — an toàn trước SQL injection
   */
  private applyAllApprovedCondition(
    qb: SelectQueryBuilder<VisitingLecturerEntity>,
    type: 'standard' | 'project',
    approval: number,
    filters: QueryFilters,
  ): void {
    const suffix = `${type}_${approval}`;
    const table = type === 'standard' ? 'tbl_standards' : 'tbl_projects';

    // NOT EXISTS subquery cho first-lecturer
    const sub1 = this.dataSource
      .createQueryBuilder()
      .select('1')
      .from(table, `chk1_${suffix}`)
      .innerJoin(
        'tbl_teaching_assignments',
        `chk1_${suffix}_ta`,
        `chk1_${suffix}_ta.${type}_id = chk1_${suffix}.id AND chk1_${suffix}_ta.visiting_lecturer_id = vl.id AND chk1_${suffix}_ta.role = 'main'`,
      )
      .leftJoin(
        'tbl_approval_workflow_instances',
        `chk1_${suffix}_approval_instance`,
        `chk1_${suffix}_approval_instance.resource_id = chk1_${suffix}.id AND chk1_${suffix}_approval_instance.resource_type = :chk1_${suffix}_resource_type`,
        { [`chk1_${suffix}_resource_type`]: type },
      )
      .andWhere(
        `(chk1_${suffix}_approval_instance.id IS NULL OR chk1_${suffix}_approval_instance.current_level < :approval_${suffix})`,
        { [`approval_${suffix}`]: approval },
      );
    this.applyItemCheckFilters(sub1, `chk1_${suffix}`, type, filters, `_a_${suffix}`);

    // NOT EXISTS subquery cho second-lecturer
    const sub2 = this.dataSource
      .createQueryBuilder()
      .select('1')
      .from(table, `chk2_${suffix}`)
      .innerJoin(
        'tbl_teaching_assignments',
        `chk2_${suffix}_ta`,
        `chk2_${suffix}_ta.${type}_id = chk2_${suffix}.id AND chk2_${suffix}_ta.visiting_lecturer_id = vl.id AND chk2_${suffix}_ta.role = 'assistant'`,
      )
      .leftJoin(
        'tbl_approval_workflow_instances',
        `chk2_${suffix}_approval_instance`,
        `chk2_${suffix}_approval_instance.resource_id = chk2_${suffix}.id AND chk2_${suffix}_approval_instance.resource_type = :chk2_${suffix}_resource_type`,
        { [`chk2_${suffix}_resource_type`]: type },
      )
      .andWhere(
        `(chk2_${suffix}_approval_instance.id IS NULL OR chk2_${suffix}_approval_instance.current_level < :approval2_${suffix})`,
        { [`approval2_${suffix}`]: approval },
      );
    this.applyItemCheckFilters(sub2, `chk2_${suffix}`, type, filters, `_b_${suffix}`);

    qb.andWhere(`NOT EXISTS (${sub1.getQuery()})`, sub1.getParameters());
    qb.andWhere(`NOT EXISTS (${sub2.getQuery()})`, sub2.getParameters());
  }

  /**
   * ✅ Apply filters cho item check subquery — parameterized thay thế buildItemFilterSql cũ
   * Dùng unique paramSuffix để tránh parameter collision khi có nhiều subqueries
   */
  private applyItemCheckFilters(
    sub: SelectQueryBuilder<ObjectLiteral>,
    alias: string,
    type: 'standard' | 'project',
    filters: QueryFilters,
    paramSuffix: string,
  ): void {
    if (filters.academicYearId) {
      sub.andWhere(`${alias}.academic_year_id = :ayId${paramSuffix}`, {
        [`ayId${paramSuffix}`]: filters.academicYearId,
      });
    }
    if (filters.semesterId) {
      if (Array.isArray(filters.semesterId)) {
        sub.andWhere(`${alias}.semester_id IN (:...semIds${paramSuffix})`, {
          [`semIds${paramSuffix}`]: filters.semesterId,
        });
      } else {
        sub.andWhere(`${alias}.semester_id = :semId${paramSuffix}`, {
          [`semId${paramSuffix}`]: filters.semesterId,
        });
      }
    }
    if (filters.projectBatchId && type === 'project') {
      sub.andWhere(`${alias}.project_batch_id = :pb${paramSuffix}`, {
        [`pb${paramSuffix}`]: filters.projectBatchId,
      });
    }
    if (filters.educationalSystemId) {
      sub.andWhere(`${alias}.educational_system_id = :esId${paramSuffix}`, {
        [`esId${paramSuffix}`]: filters.educationalSystemId,
      });
    }
    if (filters.isStandardPublished !== undefined && type === 'standard') {
      sub.andWhere(`${alias}.is_official = :stdPub${paramSuffix}`, {
        [`stdPub${paramSuffix}`]: filters.isStandardPublished,
      });
    }
    if (filters.isProjectPublished !== undefined && type === 'project') {
      sub.andWhere(`${alias}.is_published = :prjPub${paramSuffix}`, {
        [`prjPub${paramSuffix}`]: filters.isProjectPublished,
      });
    }
    if (filters.isApproved !== undefined) {
      const approvalAlias = `${alias}_approval_instance${paramSuffix}`;
      const resourceType = type === 'standard' ? 'standard' : 'project';
      sub.leftJoin(
        'tbl_approval_workflow_instances',
        approvalAlias,
        `${approvalAlias}.resource_id = ${alias}.id AND ${approvalAlias}.resource_type = :approvalResourceType${paramSuffix}`,
        { [`approvalResourceType${paramSuffix}`]: resourceType },
      );
      filters.isApproved
        ? sub.andWhere(`${approvalAlias}.current_level >= :minApp${paramSuffix}`, {
            [`minApp${paramSuffix}`]: 3,
          })
        : sub.andWhere(`(${approvalAlias}.id IS NULL OR ${approvalAlias}.current_level < :minApp${paramSuffix})`, {
            [`minApp${paramSuffix}`]: 3,
          });
    }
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

  private buildLecturerBaseInfo(lecturer: VisitingLecturerEntity, _filters: QueryFilters): LecturerBaseInfo {
    return {
      id: lecturer.id,
      fullName: lecturer.fullName,
      code: lecturer.code,
      gender: lecturer.gender,
      areTeaching: lecturer.areTeaching,
      salaryCoefficient: Number(lecturer.salaryCoefficient),
      approval: lecturer.approvalWorkflowInstance?.currentLevel ?? 0,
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
  }

  /**
   * Build EducationalSystemInfo — DRY helper dùng chung cho cả standards và projects.
   * Gộp logic trùng lặp giữa mapStandardToResult / mapProjectToResult.
   */
  private buildEducationalSystemInfo(
    educationalSystemId: string | null | undefined,
    lecturer: VisitingLecturerEntity,
    moneyIndex: MoneyLookupIndex,
    contractNumbers: ContractNumberEntity[],
    educationalSystems: EducationalSystemEntity[],
    contractType: ContractNumberType,
    esEntity?: EducationalSystemEntity | null,
  ): EducationalSystemInfo {
    const es = esEntity || educationalSystems.find((e) => e.id === educationalSystemId);

    const esInfo: EducationalSystemInfo = {
      id: es?.id || '',
      educationLevels: es?.educationLevels || '',
      tuitions: es?.tuitions || '',
      countLecturer: es?.countLecturer || 1,
      studentCategory: es?.studentCategory || '',
      money: educationalSystemId
        ? findMoneyFromIndex(
            moneyIndex,
            educationalSystemId,
            lecturer.academicCredentialId,
            Number(lecturer.salaryCoefficient),
            lecturer.professionalRankId,
          )
        : 0,
    };

    if (contractNumbers.length > 0 && educationalSystemId) {
      const cn = contractNumbers.find(
        (c) =>
          c.visitingLecturerId === lecturer.id &&
          c.educationalSystemId === educationalSystemId &&
          c.type === contractType,
      );
      if (cn) {
        esInfo.contractNumber = cn.contractNumber;
        esInfo.liquidationNumber = cn.liquidationNumber;
        esInfo.firstCharacter = cn.firstCharacter;
        esInfo.lastCharacter = cn.lastCharacter;
      }
      esInfo.contractForm = es?.contractForm;
    }

    return esInfo;
  }

  private mapStandardToResult(
    standard: StandardEntity & { calculatedHours: number },
    lecturer: VisitingLecturerEntity,
    moneyIndex: MoneyLookupIndex,
    contractNumbers: ContractNumberEntity[],
    educationalSystems: EducationalSystemEntity[],
  ): StandardItemResult {
    const esInfo = this.buildEducationalSystemInfo(
      standard.educationalSystemId,
      lecturer,
      moneyIndex,
      contractNumbers,
      educationalSystems,
      ContractNumberType.INVITATION,
      standard.educationalSystem,
    );

    return {
      id: standard.id,
      className: standard.className,
      standardHours: standard.calculatedHours,
      startDate: standard.startDate ?? null,
      endDate: standard.endDate ?? null,
      semester: {
        id: standard.semester ? standard.semester.id : '',
        name: standard.semester ? standard.semester.name : '',
      },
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
    moneyIndex: MoneyLookupIndex,
    contractNumbers: ContractNumberEntity[],
    educationalSystems: EducationalSystemEntity[],
  ): ProjectItemResult {
    const esInfo = this.buildEducationalSystemInfo(
      project.educationalSystemId,
      lecturer,
      moneyIndex,
      contractNumbers,
      educationalSystems,
      ContractNumberType.PROJECT,
      project.educationalSystem,
    );

    return {
      id: project.id,
      topicName: project.topicName,
      studentName: project.studentName,
      studentCode: project.studentCode,
      startDate: project.startDate,
      endDate: project.endDate,
      standardHours: project.calculatedHours,
      projectBatch: project.projectBatch
        ? { id: project.projectBatch.id, name: project.projectBatch.name }
        : { id: '', name: '' },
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
