import { ProjectEntity } from 'src/database/entities/project.entity';
import { StandardEntity } from 'src/database/entities/standard.entity';
import { UserEntity } from 'src/database/entities/user.entity';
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
  getTeachingAssignmentIds,
  groupByLecturerId,
  type SummaryBuilderContext,
} from '../helpers';
import { fetchTaxSettings } from '../helpers/data-fetchers';
import { EducationalSystemInfo, ProjectItemResult, Result, StandardItemResult } from '../types';
import {
  UserBaseInfo,
  UserProjectsQueryOptions,
  UserProjectsResult,
  UserQueryFilters,
  UserStandardsQueryOptions,
  UserStandardsResult,
} from './types';

/**
 * Service trung tâm xử lý user queries.
 */
export class UserQueryService {
  constructor(private readonly dataSource: DataSource) {}

  // ==================== PUBLIC METHODS ====================

  /**
   * Query user với dữ liệu standards
   */
  async queryWithStandards(
    filters: UserQueryFilters,
    options: UserStandardsQueryOptions = {},
  ): Promise<Result<UserStandardsResult>> {
    const { data: users, total } = await this.fetchUsers(filters, { hasStandards: true });

    if (users.length === 0) {
      return { data: [], total };
    }

    const userIds = users.map((u) => u.id);

    const [
      standards,
      ratio,
      taxSettings,
      moneyEntries,
      educationalSystems,
      allStandardsForYear,
      allProjectsForYear,
      plhEntries,
    ] = await Promise.all([
      this.fetchStandards(userIds, filters),
      fetchStandardHoursRatio(this.dataSource),
      fetchTaxSettings(this.dataSource),
      fetchMoneyTable(this.dataSource),
      fetchEducationalSystems(this.dataSource),
      options.includeTotalHoursInYear ? this.fetchStandardsForYear(userIds, filters) : Promise.resolve([]),
      options.includeTotalHoursInYear ? this.fetchProjectsForYear(userIds, filters) : Promise.resolve([]),
      options.includeTotalHoursInYear ? fetchProjectLecturerHours(this.dataSource) : Promise.resolve([]),
    ]);

    const moneyIndex = buildMoneyLookupIndex(moneyEntries);
    const plhMap = buildProjectLecturerHoursMap(plhEntries);

    const standardsByUser = groupByLecturerId(standards, (s) => getTeachingAssignmentIds(s, 'USER'));
    const yearStandardsByUser = options.includeTotalHoursInYear
      ? groupByLecturerId(allStandardsForYear, (s) => getTeachingAssignmentIds(s, 'USER'))
      : new Map();
    const yearProjectsByUser = options.includeTotalHoursInYear
      ? groupByLecturerId(allProjectsForYear, (p) => getTeachingAssignmentIds(p, 'USER'))
      : new Map();

    const results: UserStandardsResult[] = [];

    for (const user of users) {
      const userStandards = standardsByUser.get(user.id) || [];
      const baseInfo = this.buildUserBaseInfo(user, filters);
      const totalStandardHours = calcTotalStandardHours(userStandards, user.id, ratio, 'USER');

      const result: UserStandardsResult = { ...baseInfo, totalStandardHours };

      if (options.includeDetailFields) {
        Object.assign(result, extractDetailInfo(user));
      }
      if (options.includeProfileFile) {
        result.profileFile = user.profileFile;
      }
      if (options.includeTotalHoursInYear) {
        const yearStandards = yearStandardsByUser.get(user.id) || [];
        const yearProjects = yearProjectsByUser.get(user.id) || [];
        result.totalStandardHoursInYear = round2(
          calcTotalStandardHours(yearStandards, user.id, ratio, 'USER') +
            calcTotalProjectHours(yearProjects, user.id, plhMap, 'USER'),
        );
      }
      if (options.includeStartEndDate) {
        const dates = calcStartEndDate(userStandards);
        result.startDate = dates.startDate;
        result.endDate = dates.endDate;
      }

      const ctx = this.buildSummaryContext(user);
      if (options.includeDetail) {
        const classified = classifyStandards(userStandards, user.id, ratio, 'USER');
        result.firstLecturerStandards = classified.firstLecturer.map((s) =>
          this.mapStandardToResult(s, user, moneyIndex, educationalSystems),
        );
        result.secondLecturerStandards = classified.secondLecturer.map((s) =>
          this.mapStandardToResult(s, user, moneyIndex, educationalSystems),
        );
      }

      if (options.groupBy === 'educationalSystem' || !options.groupBy) {
        const eds = buildStandardsGroupByEducationalSystem(
          userStandards,
          ratio,
          educationalSystems,
          moneyIndex,
          ctx,
          taxSettings,
        );
        eds.map((ed) => results.push({ ...result, educationalSystem: ed }));
      } else if (options.groupBy === 'semester') {
        const semesters = buildStandardsGroupBySemester(
          userStandards,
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
      results.sort((a, b) => (b.totalStandardHoursInYear || 0) - (a.totalStandardHoursInYear || 0));
    }

    return { data: results, total };
  }

  /**
   * Query user với dữ liệu projects
   */
  async queryWithProjects(
    filters: UserQueryFilters,
    options: UserProjectsQueryOptions = {},
  ): Promise<Result<UserProjectsResult>> {
    const { data: users, total } = await this.fetchUsers(filters, { hasProjects: true });

    if (users.length === 0) {
      return { data: [], total };
    }

    const userIds = users.map((u) => u.id);

    const [
      projects,
      ratio,
      taxSettings,
      moneyEntries,
      educationalSystems,
      plhEntries,
      allStandardsForYear,
      allProjectsForYear,
    ] = await Promise.all([
      this.fetchProjects(userIds, filters),
      fetchStandardHoursRatio(this.dataSource),
      fetchTaxSettings(this.dataSource),
      fetchMoneyTable(this.dataSource),
      fetchEducationalSystems(this.dataSource),
      fetchProjectLecturerHours(this.dataSource),
      options.includeTotalHoursInYear ? this.fetchStandardsForYear(userIds, filters) : Promise.resolve([]),
      options.includeTotalHoursInYear ? this.fetchProjectsForYear(userIds, filters) : Promise.resolve([]),
    ]);

    const moneyIndex = buildMoneyLookupIndex(moneyEntries);
    const plhMap = buildProjectLecturerHoursMap(plhEntries);

    const projectsByUser = groupByLecturerId(projects, (p) => getTeachingAssignmentIds(p, 'USER'));
    const yearStandardsByUser = options.includeTotalHoursInYear
      ? groupByLecturerId(allStandardsForYear, (s) => getTeachingAssignmentIds(s, 'USER'))
      : new Map();
    const yearProjectsByUser = options.includeTotalHoursInYear
      ? groupByLecturerId(allProjectsForYear, (p) => getTeachingAssignmentIds(p, 'USER'))
      : new Map();

    const results: UserProjectsResult[] = [];

    for (const user of users) {
      const userProjects = projectsByUser.get(user.id) || [];
      const baseInfo = this.buildUserBaseInfo(user, filters);
      const totalProjectHours = calcTotalProjectHours(userProjects, user.id, plhMap, 'USER');

      const result: UserProjectsResult = { ...baseInfo, totalProjectHours };

      if (options.includeDetailFields) {
        Object.assign(result, extractDetailInfo(user));
      }
      if (options.includeProfileFile) {
        result.profileFile = user.profileFile;
      }
      if (options.includeTotalHoursInYear) {
        const yearStandards = yearStandardsByUser.get(user.id) || [];
        const yearProjects = yearProjectsByUser.get(user.id) || [];
        result.totalStandardHoursInYear = round2(
          calcTotalStandardHours(yearStandards, user.id, ratio, 'USER') +
            calcTotalProjectHours(yearProjects, user.id, plhMap, 'USER'),
        );
      }
      if (options.includeStartEndDate) {
        const dates = calcStartEndDate(userProjects);
        result.startDate = dates.startDate;
        result.endDate = dates.endDate ? new Date(new Date(dates.endDate).getTime() + 86400000) : null;
      }

      const ctx = this.buildSummaryContext(user);
      if (options.includeDetail) {
        const classified = classifyProjects(userProjects, user.id, plhMap, 'USER');
        result.firstLecturerProjects = classified.firstLecturer.map((p) =>
          this.mapProjectToResult(p, user, moneyIndex, educationalSystems),
        );
        result.secondLecturerProjects = classified.secondLecturer.map((p) =>
          this.mapProjectToResult(p, user, moneyIndex, educationalSystems),
        );
      }

      if (options.groupBy === 'educationalSystem' || !options.groupBy) {
        const eds = buildProjectsGroupByEducationalSystem(
          userProjects,
          plhMap,
          educationalSystems,
          moneyIndex,
          ctx,
          taxSettings,
        );
        eds.map((ed) => results.push({ ...result, educationalSystem: ed }));
      } else if (options.groupBy === 'projectBatch') {
        const batches = buildProjectsGroupByProjectBatch(
          userProjects,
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
      results.sort((a, b) => (b.totalStandardHoursInYear || 0) - (a.totalStandardHoursInYear || 0));
    }

    return { data: results, total };
  }

  // ==================== DATA FETCHING (private) ====================

  private async fetchUsers(
    filters: UserQueryFilters,
    options: { hasStandards?: boolean; hasProjects?: boolean },
  ): Promise<Result<UserEntity>> {
    const repo = this.dataSource.getRepository(UserEntity);
    const qb = repo
      .createQueryBuilder('u')
      .leftJoinAndSelect('u.facultyDepartment', 'fd')
      .leftJoinAndSelect('u.academicCredential', 'ac');

    this.applyUserFilters(qb, filters);

    if (options.hasStandards) {
      qb.andWhere(`EXISTS (${this.buildStandardExistsSubquery(filters)})`);
    }
    if (options.hasProjects) {
      qb.andWhere(`EXISTS (${this.buildProjectExistsSubquery(filters)})`);
    }

    const total = await qb.getCount();
    const data = await qb.getMany();
    return { data, total };
  }

  private async fetchStandards(userIds: string[], filters: UserQueryFilters): Promise<StandardEntity[]> {
    if (userIds.length === 0) return [];

    const repo = this.dataSource.getRepository(StandardEntity);
    const qb = repo
      .createQueryBuilder('s')
      .leftJoinAndSelect('s.educationalSystem', 'es')
      .leftJoinAndSelect('s.academicYear', 'ay')
      .leftJoinAndSelect('s.facultyDepartment', 'fd')
      .leftJoinAndSelect('s.course', 'c')
      .leftJoinAndSelect('s.teachingAssignments', 'sta')
      .leftJoinAndSelect('s.approvalWorkflowInstance', 'sWorkflowInstance')
      .where('sta.lecturer_id IN (:...userIds)', { userIds });

    applyStandardFilters(qb, filters);
    return qb.getMany();
  }

  private async fetchProjects(userIds: string[], filters: UserQueryFilters): Promise<ProjectEntity[]> {
    if (userIds.length === 0) return [];

    const repo = this.dataSource.getRepository(ProjectEntity);
    const qb = repo
      .createQueryBuilder('p')
      .leftJoinAndSelect('p.educationalSystem', 'es')
      .leftJoinAndSelect('p.academicYear', 'ay')
      .leftJoinAndSelect('p.facultyDepartment', 'fd')
      .leftJoinAndSelect('p.projectBatch', 'pb')
      .leftJoinAndSelect('p.teachingAssignments', 'pta')
      .leftJoinAndSelect('p.approvalWorkflowInstance', 'pWorkflowInstance')
      .where('pta.lecturer_id IN (:...userIds)', { userIds });

    applyProjectFilters(qb, filters);
    return qb.getMany();
  }

  private async fetchStandardsForYear(userIds: string[], filters: UserQueryFilters): Promise<StandardEntity[]> {
    if (userIds.length === 0 || !filters.academicYearId) return [];

    const repo = this.dataSource.getRepository(StandardEntity);
    const qb = repo
      .createQueryBuilder('s')
      .leftJoinAndSelect('s.teachingAssignments', 'sta')
      .leftJoinAndSelect('s.approvalWorkflowInstance', 'sWorkflowInstance')
      .where('sta.lecturer_id IN (:...userIds)', { userIds })
      .andWhere('s.academic_year_id = :academicYearId', { academicYearId: filters.academicYearId });

    if (filters.isStandardPublished !== undefined) {
      qb.andWhere('s.is_official = :isStandardPublished', {
        isStandardPublished: filters.isStandardPublished,
      });
    }
    if (filters.isApproved !== undefined) {
      qb.leftJoin(
        'tbl_approval_workflow_instances',
        'sApprovalInstance',
        "sApprovalInstance.resource_id = s.id AND sApprovalInstance.resource_type = 'standard'",
      );
      filters.isApproved
        ? qb.andWhere('sApprovalInstance.current_level >= :approval', { approval: 3 })
        : qb.andWhere('(sApprovalInstance.id IS NULL OR sApprovalInstance.current_level < :approval)', {
            approval: 3,
          });
    }

    return qb.getMany();
  }

  private async fetchProjectsForYear(userIds: string[], filters: UserQueryFilters): Promise<ProjectEntity[]> {
    if (userIds.length === 0 || !filters.academicYearId) return [];

    const repo = this.dataSource.getRepository(ProjectEntity);
    const qb = repo
      .createQueryBuilder('p')
      .leftJoinAndSelect('p.teachingAssignments', 'pta')
      .leftJoinAndSelect('p.approvalWorkflowInstance', 'pWorkflowInstance')
      .where('pta.lecturer_id IN (:...userIds)', { userIds })
      .andWhere('p.academic_year_id = :academicYearId', { academicYearId: filters.academicYearId });

    if (filters.isProjectPublished !== undefined) {
      qb.andWhere('p.is_published = :isPublished', { isPublished: filters.isProjectPublished });
    }
    if (filters.isApproved !== undefined) {
      qb.leftJoin(
        'tbl_approval_workflow_instances',
        'pApprovalInstance',
        "pApprovalInstance.resource_id = p.id AND pApprovalInstance.resource_type = 'project'",
      );
      filters.isApproved
        ? qb.andWhere('pApprovalInstance.current_level >= :approval', { approval: 3 })
        : qb.andWhere('(pApprovalInstance.id IS NULL OR pApprovalInstance.current_level < :approval)', {
            approval: 3,
          });
    }

    return qb.getMany();
  }

  // ==================== FILTER BUILDERS (private) ====================

  private applyUserFilters(qb: SelectQueryBuilder<UserEntity>, filters: UserQueryFilters): void {
    if (filters.userId) {
      qb.andWhere('u.id = :userId', { userId: filters.userId });
    }
    if (filters.facultyDepartmentId) {
      const ids = Array.isArray(filters.facultyDepartmentId)
        ? filters.facultyDepartmentId
        : [filters.facultyDepartmentId];
      qb.andWhere('u.faculty_department_id IN (:...facultyDepartmentIds)', { facultyDepartmentIds: ids });
    }
    if (filters.isMilitary !== undefined) {
      qb.andWhere('u.is_military = :isMilitary', { isMilitary: filters.isMilitary });
    } else {
      qb.andWhere('u.is_military = :isMilitary', { isMilitary: false });
    }
    if (filters.isRetired !== undefined) {
      qb.andWhere('u.is_retired = :isRetired', { isRetired: filters.isRetired });
    } else {
      qb.andWhere('u.is_retired = :isRetired', { isRetired: false });
    }
  }

  private buildStandardExistsSubquery(filters: UserQueryFilters): string {
    let sql = `SELECT 1 FROM tbl_standards std INNER JOIN tbl_teaching_assignments std_ta ON std_ta.standard_id = std.id WHERE std_ta.lecturer_id = u.id`;
    if (filters.academicYearId) sql += ` AND std.academic_year_id = '${filters.academicYearId}'`;
    if (filters.semesterId) sql += ` AND std.semester_id = '${filters.semesterId}'`;
    if (filters.educationalSystemId) sql += ` AND std.educational_system_id = '${filters.educationalSystemId}'`;
    if (filters.isStandardPublished !== undefined) sql += ` AND std.is_official = ${filters.isStandardPublished}`;
    if (filters.isApproved !== undefined) {
      sql += filters.isApproved
        ? ` AND EXISTS (
        SELECT 1 FROM tbl_approval_workflow_instances awi
        WHERE awi.resource_id = std.id
          AND awi.resource_type = 'standard'
          AND awi.current_level >= 3
      )`
        : ` AND NOT EXISTS (
        SELECT 1 FROM tbl_approval_workflow_instances awi
        WHERE awi.resource_id = std.id
          AND awi.resource_type = 'standard'
          AND awi.current_level >= 3
      )`;
    }
    return sql;
  }

  private buildProjectExistsSubquery(filters: UserQueryFilters): string {
    let sql = `SELECT 1 FROM tbl_projects prj INNER JOIN tbl_teaching_assignments prj_ta ON prj_ta.project_id = prj.id WHERE prj_ta.lecturer_id = u.id`;
    if (filters.academicYearId) sql += ` AND prj.academic_year_id = '${filters.academicYearId}'`;
    if (filters.projectBatchId) sql += ` AND prj.project_batch_id = '${filters.projectBatchId}'`;
    if (filters.educationalSystemId) sql += ` AND prj.educational_system_id = '${filters.educationalSystemId}'`;
    if (filters.isProjectPublished !== undefined) sql += ` AND prj.is_published = ${filters.isProjectPublished}`;
    if (filters.isApproved !== undefined) {
      sql += filters.isApproved
        ? ` AND EXISTS (
        SELECT 1 FROM tbl_approval_workflow_instances awi
        WHERE awi.resource_id = prj.id
          AND awi.resource_type = 'project'
          AND awi.current_level >= 3
      )`
        : ` AND NOT EXISTS (
        SELECT 1 FROM tbl_approval_workflow_instances awi
        WHERE awi.resource_id = prj.id
          AND awi.resource_type = 'project'
          AND awi.current_level >= 3
      )`;
    }
    return sql;
  }

  // ==================== MAPPING HELPERS (private) ====================

  private buildSummaryContext(user: UserEntity): SummaryBuilderContext {
    return {
      lecturerId: user.id,
      mode: 'USER',
      academicCredentialId: user.academicCredentialId,
      salaryCoefficient: Number(user.salaryCoefficient),
      professionalRankId: null,
    };
  }

  private buildUserBaseInfo(user: UserEntity, filters: UserQueryFilters): UserBaseInfo {
    // if (filters.academicYearId) base.academicYear = undefined;
    // if (filters.semesterId) base.semester = { id: '', name: '' }; // name sẽ được điền khi map standards/projects
    // if (filters.projectBatch) base.projectBatch = filters.projectBatch;

    return {
      id: user.id,
      fullName: user.fullName,
      code: user.code,
      gender: user.gender,
      areTeaching: user.areTeaching,
      salaryCoefficient: Number(user.salaryCoefficient),
      facultyDepartmentId: user.facultyDepartmentId,
      academicCredentialId: user.academicCredentialId,
      facultyDepartment: user.facultyDepartment
        ? { id: user.facultyDepartment.id, name: user.facultyDepartment.name, code: user.facultyDepartment.code }
        : { id: '', name: '', code: '' },
      academicCredential: user.academicCredential
        ? { id: user.academicCredential.id, name: user.academicCredential.name }
        : { id: '', name: '' },
    };
  }

  private mapStandardToResult(
    standard: StandardEntity & { calculatedHours: number },
    user: UserEntity,
    moneyIndex: ReturnType<typeof buildMoneyLookupIndex>,
    educationalSystems: {
      id: string;
      educationLevels: string;
      tuitions: string;
      countLecturer: number;
      studentCategory: string;
    }[],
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
            user.academicCredentialId,
            Number(user.salaryCoefficient),
            null,
          )
        : 0,
    };

    return {
      id: standard.id,
      className: standard.className,
      standardHours: standard.calculatedHours,
      semester: {
        id: standard.semester ? standard.semester.id : '',
        name: standard.semester ? standard.semester.name : '',
      },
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
    user: UserEntity,
    moneyIndex: ReturnType<typeof buildMoneyLookupIndex>,
    educationalSystems: {
      id: string;
      educationLevels: string;
      tuitions: string;
      countLecturer: number;
      studentCategory: string;
    }[],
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
            user.academicCredentialId,
            Number(user.salaryCoefficient),
            null,
          )
        : 0,
    };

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
