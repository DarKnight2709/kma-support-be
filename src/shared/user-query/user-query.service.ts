import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { LectureInvitationMoneyEntity } from 'src/database/entities/lecture-invitation-money.entity';
import { ProjectLecturerHoursEntity } from 'src/database/entities/project-lecturer-hours.entity';
import { ProjectEntity } from 'src/database/entities/project.entity';
import { SETTINGS_KEYS, SettingsEntity } from 'src/database/entities/settings.entity';
import { StandardEntity } from 'src/database/entities/standard.entity';
import { UserEntity } from 'src/database/entities/user.entity';
import { round2 } from 'src/shared/utils/utils';
import { DataSource, SelectQueryBuilder } from 'typeorm';
import {
  buildMoneyLookupIndex,
  findMoney as findMoneyFromIndex,
} from '../visiting-lecturer-query/helpers/money-lookup.helper';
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
  PaginatedResult,
  ProjectItemResult,
  StandardHoursRatio,
  StandardItemResult,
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
   * Hỗ trợ: groupBy educationalSystem/semester, chi tiết, v.v.
   */
  async queryWithStandards(
    filters: UserQueryFilters,
    options: UserStandardsQueryOptions = {},
  ): Promise<PaginatedResult<UserStandardsResult>> {
    // 1. Fetch users cơ bản (có filter)
    const { data: users, total } = await this.fetchUsers(filters, {
      hasStandards: true,
    });

    if (users.length === 0) {
      return { data: [], total };
    }

    const userIds = users.map((u) => u.id);

    // 2. Fetch tất cả data liên quan song song
    const [
      standards,
      ratio,
      moneyEntries,
      educationalSystems,
      allStandardsForYear,
      allProjectsForYear,
      projectLecturerHours,
    ] = await Promise.all([
      this.fetchStandards(userIds, filters),
      this.fetchStandardHoursRatio(),
      this.fetchMoneyTable(),
      this.fetchEducationalSystems(),
      options.includeTotalHoursInYear ? this.fetchStandardsForYear(userIds, filters) : Promise.resolve([]),
      options.includeTotalHoursInYear ? this.fetchProjectsForYear(userIds, filters) : Promise.resolve([]),
      options.includeTotalHoursInYear ? this.fetchProjectLecturerHours() : Promise.resolve([]),
    ]);

    const moneyIndex = buildMoneyLookupIndex(moneyEntries);
    const plhMap = buildProjectLecturerHoursMap(projectLecturerHours);

    // 3. Nhóm standards theo userId
    const standardsByUser = this.groupByUserId(standards, (s) => [s.firstLecturerId, s.secondLecturerId]);

    const yearStandardsByUser = options.includeTotalHoursInYear
      ? this.groupByUserId(allStandardsForYear, (s) => [s.firstLecturerId, s.secondLecturerId])
      : new Map();
    const yearProjectsByUser = options.includeTotalHoursInYear
      ? this.groupByUserId(allProjectsForYear, (p) => [p.firstLecturerId, p.secondLecturerId])
      : new Map();

    // 4. Process từng user
    const results: UserStandardsResult[] = users.map((user) => {
      const userStandards = standardsByUser.get(user.id) || [];

      const baseInfo = this.buildUserBaseInfo(user, filters);
      const totalStandardHours = calcTotalStandardHours(userStandards, user.id, ratio);

      const result: UserStandardsResult = {
        ...baseInfo,
        totalStandardHours,
      };

      // Detail fields (flat on result)
      if (options.includeDetailFields) {
        Object.assign(result, this.extractDetailInfo(user));
      }

      // Profile file
      if (options.includeProfileFile) {
        result.profileFile = user.profileFile;
      }

      // Total hours in year (standards + projects combined)
      if (options.includeTotalHoursInYear) {
        const yearStandards = yearStandardsByUser.get(user.id) || [];
        const yearProjects = yearProjectsByUser.get(user.id) || [];
        const yearStdHours = calcTotalStandardHours(yearStandards, user.id, ratio);
        const yearProjHours = calcTotalProjectHours(yearProjects, user.id, plhMap);
        result.totalStandardHoursInYear = round2(yearStdHours + yearProjHours);
      }

      // Start/End date
      if (options.includeStartEndDate) {
        const dates = this.calcStartEndDate(userStandards);
        result.startDate = dates.startDate;
        result.endDate = dates.endDate;
      }

      // Group by educational system
      if (options.groupBy === 'educationalSystem' || !options.groupBy) {
        result.educationalSystems = buildStandardsGroupByEducationalSystem(
          userStandards,
          user.id,
          ratio,
          educationalSystems,
          moneyIndex,
          user.academicCredentialId,
          Number(user.salaryCoefficient),
        );
      }

      // Group by semester
      if (options.groupBy === 'semester') {
        result.standardsBySemester = buildStandardsGroupBySemester(
          userStandards,
          user.id,
          ratio,
          educationalSystems,
          moneyIndex,
          user.academicCredentialId,
          Number(user.salaryCoefficient),
        );
      }

      // Detail standards (first/second)
      if (options.includeDetail) {
        const classified = classifyStandards(userStandards, user.id, ratio);
        result.firstLecturerStandards = classified.firstLecturer.map((s) =>
          this.mapStandardToResult(s, user, moneyIndex, educationalSystems),
        );
        result.secondLecturerStandards = classified.secondLecturer.map((s) =>
          this.mapStandardToResult(s, user, moneyIndex, educationalSystems),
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
   * Query user với dữ liệu projects
   */
  async queryWithProjects(
    filters: UserQueryFilters,
    options: UserProjectsQueryOptions = {},
  ): Promise<PaginatedResult<UserProjectsResult>> {
    // 1. Fetch users
    const { data: users, total } = await this.fetchUsers(filters, {
      hasProjects: true,
    });

    if (users.length === 0) {
      return { data: [], total };
    }

    const userIds = users.map((u) => u.id);

    // 2. Fetch data liên quan
    const [
      projects,
      ratio,
      moneyEntries,
      educationalSystems,
      projectLecturerHours,
      allStandardsForYear,
      allProjectsForYear,
    ] = await Promise.all([
      this.fetchProjects(userIds, filters),
      this.fetchStandardHoursRatio(),
      this.fetchMoneyTable(),
      this.fetchEducationalSystems(),
      this.fetchProjectLecturerHours(),
      options.includeTotalHoursInYear ? this.fetchStandardsForYear(userIds, filters) : Promise.resolve([]),
      options.includeTotalHoursInYear ? this.fetchProjectsForYear(userIds, filters) : Promise.resolve([]),
    ]);

    const moneyIndex = buildMoneyLookupIndex(moneyEntries);
    const plhMap = buildProjectLecturerHoursMap(projectLecturerHours);

    // 3. Nhóm projects theo userId
    const projectsByUser = this.groupByUserId(projects, (p) => [p.firstLecturerId, p.secondLecturerId]);

    const yearStandardsByUser = options.includeTotalHoursInYear
      ? this.groupByUserId(allStandardsForYear, (s) => [s.firstLecturerId, s.secondLecturerId])
      : new Map();
    const yearProjectsByUser = options.includeTotalHoursInYear
      ? this.groupByUserId(allProjectsForYear, (p) => [p.firstLecturerId, p.secondLecturerId])
      : new Map();

    // 4. Process từng user
    const results: UserProjectsResult[] = users.map((user) => {
      const userProjects = projectsByUser.get(user.id) || [];

      const baseInfo = this.buildUserBaseInfo(user, filters);
      const totalProjectHours = calcTotalProjectHours(userProjects, user.id, plhMap);

      const result: UserProjectsResult = {
        ...baseInfo,
        totalProjectHours,
      };

      // Detail fields (flat on result)
      if (options.includeDetailFields) {
        Object.assign(result, this.extractDetailInfo(user));
      }

      // Profile file
      if (options.includeProfileFile) {
        result.profileFile = user.profileFile;
      }

      // Total hours in year
      if (options.includeTotalHoursInYear) {
        const yearStandards = yearStandardsByUser.get(user.id) || [];
        const yearProjects = yearProjectsByUser.get(user.id) || [];
        const yearStdHours = calcTotalStandardHours(yearStandards, user.id, ratio);
        const yearProjHours = calcTotalProjectHours(yearProjects, user.id, plhMap);
        result.totalStandardHoursInYear = round2(yearStdHours + yearProjHours);
      }

      // Start/End date
      if (options.includeStartEndDate) {
        const dates = this.calcStartEndDate(userProjects);
        result.startDate = dates.startDate;
        // projects: endDate + 1 day (giống logic cũ)
        result.endDate = dates.endDate ? new Date(new Date(dates.endDate).getTime() + 86400000) : null;
      }

      // Group by educational system
      if (options.groupBy === 'educationalSystem' || !options.groupBy) {
        result.educationalSystems = buildProjectsGroupByEducationalSystem(
          userProjects,
          user.id,
          plhMap,
          educationalSystems,
          moneyIndex,
          user.academicCredentialId,
          Number(user.salaryCoefficient),
        );
      }

      // Group by project batch
      if (options.groupBy === 'projectBatch') {
        result.projectsByBatch = buildProjectsGroupByProjectBatch(
          userProjects,
          user.id,
          plhMap,
          educationalSystems,
          moneyIndex,
          user.academicCredentialId,
          Number(user.salaryCoefficient),
        );
      }

      // Detail projects (first/second)
      if (options.includeDetail) {
        const classified = classifyProjects(userProjects, user.id, plhMap);
        result.firstLecturerProjects = classified.firstLecturer.map((p) =>
          this.mapProjectToResult(p, user, moneyIndex, educationalSystems, plhMap),
        );
        result.secondLecturerProjects = classified.secondLecturer.map((p) =>
          this.mapProjectToResult(p, user, moneyIndex, educationalSystems, plhMap),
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

  private async fetchUsers(
    filters: UserQueryFilters,
    options: {
      hasStandards?: boolean;
      hasProjects?: boolean;
    },
  ): Promise<PaginatedResult<UserEntity>> {
    const repo = this.dataSource.getRepository(UserEntity);
    const qb = repo
      .createQueryBuilder('u')
      .leftJoinAndSelect('u.facultyDepartment', 'fd')
      .leftJoinAndSelect('u.academicCredential', 'ac');

    // Basic filters trên user
    this.applyUserFilters(qb, filters);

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

    // Count trước khi pagination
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
      .where('(s.first_lecturer_id IN (:...userIds) OR s.second_lecturer_id IN (:...userIds))', { userIds });

    this.applyStandardFilters(qb, filters);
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
      .where('(p.first_lecturer_id IN (:...userIds) OR p.second_lecturer_id IN (:...userIds))', { userIds });

    this.applyProjectFilters(qb, filters);
    return qb.getMany();
  }

  /**
   * Fetch standards cho tính totalStandardHoursInYear (chỉ filter theo academicYearId, không filter semester/educationalSystem)
   */
  private async fetchStandardsForYear(userIds: string[], filters: UserQueryFilters): Promise<StandardEntity[]> {
    if (userIds.length === 0 || !filters.academicYearId) return [];

    const repo = this.dataSource.getRepository(StandardEntity);
    const qb = repo
      .createQueryBuilder('s')
      .where('(s.first_lecturer_id IN (:...userIds) OR s.second_lecturer_id IN (:...userIds))', { userIds })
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
  private async fetchProjectsForYear(userIds: string[], filters: UserQueryFilters): Promise<ProjectEntity[]> {
    if (userIds.length === 0 || !filters.academicYearId) return [];

    const repo = this.dataSource.getRepository(ProjectEntity);
    const qb = repo
      .createQueryBuilder('p')
      .where('(p.first_lecturer_id IN (:...userIds) OR p.second_lecturer_id IN (:...userIds))', { userIds })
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
      // Default: không lấy quân đội
      qb.andWhere('u.is_military = :isMilitary', { isMilitary: false });
    }
    if (filters.isRetired !== undefined) {
      qb.andWhere('u.is_retired = :isRetired', { isRetired: filters.isRetired });
    } else {
      // Default: không lấy đã nghỉ hưu
      qb.andWhere('u.is_retired = :isRetired', { isRetired: false });
    }
  }

  private applyStandardFilters(qb: SelectQueryBuilder<StandardEntity>, filters: UserQueryFilters): void {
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

  private applyProjectFilters(qb: SelectQueryBuilder<ProjectEntity>, filters: UserQueryFilters): void {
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
   * Build EXISTS subquery cho standards (dùng first_lecturer_id / second_lecturer_id)
   */
  private buildStandardExistsSubquery(filters: UserQueryFilters): string {
    let sql = `
      SELECT 1 FROM tbl_standards std
      WHERE (std.first_lecturer_id = u.id OR std.second_lecturer_id = u.id)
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
   * Build EXISTS subquery cho projects (dùng first_lecturer_id / second_lecturer_id)
   */
  private buildProjectExistsSubquery(filters: UserQueryFilters): string {
    let sql = `
      SELECT 1 FROM tbl_projects prj
      WHERE (prj.first_lecturer_id = u.id OR prj.second_lecturer_id = u.id)
    `;
    if (filters.academicYearId) sql += ` AND prj.academic_year_id = '${filters.academicYearId}'`;
    if (filters.projectBatch) sql += ` AND prj.project_batch = ${filters.projectBatch}`;
    if (filters.educationalSystemId) sql += ` AND prj.educational_system_id = '${filters.educationalSystemId}'`;
    if (filters.isPublished !== undefined) sql += ` AND prj.is_published = ${filters.isPublished}`;
    if (filters.isApproved !== undefined) sql += ` AND prj.office_approved = ${filters.isApproved}`;
    return sql;
  }

  // ==================== MAPPING HELPERS (private) ====================

  private buildUserBaseInfo(user: UserEntity, filters: UserQueryFilters): UserBaseInfo {
    const base: UserBaseInfo = {
      id: user.id,
      fullName: user.fullName,
      code: user.code,
      gender: user.gender,
      areTeaching: user.areTeaching,
      salaryCoefficient: Number(user.salaryCoefficient),
      facultyDepartmentId: user.facultyDepartmentId,
      academicCredentialId: user.academicCredentialId,
      facultyDepartment: user.facultyDepartment
        ? {
            id: user.facultyDepartment.id,
            name: user.facultyDepartment.name,
            code: user.facultyDepartment.code,
          }
        : { id: '', name: '', code: '' },
      academicCredential: user.academicCredential
        ? { id: user.academicCredential.id, name: user.academicCredential.name }
        : { id: '', name: '' },
    };

    // Thêm academicYear nếu có filter
    if (filters.academicYearId) {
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

  private extractDetailInfo(user: UserEntity) {
    return {
      email: user.email,
      phone: user.phone,
      workPlace: user.workPlace,
      citizenId: user.citizenId,
      citizenIdAddress: user.citizenIdAddress,
      currentAddress: user.currentAddress,
      position: user.position,
      bankAccount: user.bankAccount,
      bankName: user.bankName,
      bankBranch: user.bankBranch,
      taxCode: user.taxCode,
      citizenIdIssueDate: user.citizenIdIssueDate,
      citizenIdIssuePlace: user.citizenIdIssuePlace,
    };
  }

  private mapStandardToResult(
    standard: StandardEntity & { calculatedHours: number },
    user: UserEntity,
    moneyIndex: ReturnType<typeof buildMoneyLookupIndex>,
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
            user.academicCredentialId,
            Number(user.salaryCoefficient),
            null, // User không có professionalRankId
          )
        : 0,
    };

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
    user: UserEntity,
    moneyIndex: ReturnType<typeof buildMoneyLookupIndex>,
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
            user.academicCredentialId,
            Number(user.salaryCoefficient),
            null, // User không có professionalRankId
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
   * Nhóm items theo userId (1 item có thể thuộc nhiều users)
   */
  private groupByUserId<T>(items: T[], getIds: (item: T) => (string | null | undefined)[]): Map<string, T[]> {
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
