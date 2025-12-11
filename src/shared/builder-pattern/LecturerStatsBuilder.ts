import { SETTINGS_KEYS } from 'src/database/entities/settings.entity';
import { DataSource } from 'typeorm';
import { KyHoc } from '../enums/semester.enum';

export interface StatsQueryFilters {
  academicYearId?: string;
  semester?: KyHoc;
  educationalSystemId?: string;
  facultyDepartmentId?: string | string[];
  projectBatch?: number;
  visitingLecturerId?: string; // Optional: để lọc theo giảng viên cụ thể
}

export interface StatsFilterResult {
  filterConditions: string[];
  whereParams: Record<string, any>;
}

/**
 * Builder class để thống kê số tiết giảng dạy của tất cả giảng viên
 * Không trả về thông tin chi tiết của giảng viên, chỉ tập trung vào số liệu thống kê
 */
export class LecturerStatsBuilder {
  private filters: StatsQueryFilters;

  // SQL fragments để tái sử dụng
  private static readonly SQL_FRAGMENTS = {
    // Tính giờ chuẩn cho giảng viên cơ hữu (Standards)
    STANDARD_HOURS_OFFICIAL: `
      CASE
        WHEN s.is_first_visiting_lecturer = FALSE AND s.first_lecturer_id IS NOT NULL THEN
          CASE
            WHEN s.is_second_visiting_lecturer = FALSE AND s.second_lecturer_id IS NOT NULL THEN
              ROUND(CAST(s.standard_hours AS DECIMAL) * 0.7, 2)
            ELSE
              CAST(s.standard_hours AS DECIMAL)
          END
        ELSE 0
      END +
      CASE
        WHEN s.is_second_visiting_lecturer = FALSE AND s.second_lecturer_id IS NOT NULL THEN
          CAST(s.standard_hours AS DECIMAL) - ROUND(CAST(s.standard_hours AS DECIMAL) * 0.7, 2)
        ELSE 0
      END
    `,

    // Tính giờ chuẩn cho giảng viên mời (Standards)
    STANDARD_HOURS_VISITING: `
      CASE
        WHEN s.is_first_visiting_lecturer = TRUE AND s.first_visiting_lecturer_id IS NOT NULL THEN
          CASE
            WHEN s.is_second_visiting_lecturer = TRUE AND s.second_visiting_lecturer_id IS NOT NULL THEN
              ROUND(CAST(s.standard_hours AS DECIMAL) * 0.7, 2)
            ELSE
              CAST(s.standard_hours AS DECIMAL)
          END
        ELSE 0
      END +
      CASE
        WHEN s.is_second_visiting_lecturer = TRUE AND s.second_visiting_lecturer_id IS NOT NULL THEN
          CAST(s.standard_hours AS DECIMAL) - ROUND(CAST(s.standard_hours AS DECIMAL) * 0.7, 2)
        ELSE 0
      END
    `,

    // Tính giờ đồ án cho giảng viên cơ hữu (Projects)
    PROJECT_HOURS_OFFICIAL: `
      CASE
        WHEN p.is_first_visiting_lecturer = FALSE AND p.first_lecturer_id IS NOT NULL THEN
          CASE
            WHEN p.is_second_visiting_lecturer = FALSE AND p.second_lecturer_id IS NOT NULL THEN
              (settings.value->(es.tuitions::text)->>'firstLecturer')::DECIMAL
            ELSE
              (settings.value->(es.tuitions::text)->>'total')::DECIMAL
          END
        ELSE 0
      END +
      CASE
        WHEN p.is_second_visiting_lecturer = FALSE AND p.second_lecturer_id IS NOT NULL THEN
          (settings.value->(es.tuitions::text)->>'secondLecturer')::DECIMAL
        ELSE 0
      END
    `,

    // Tính giờ đồ án cho giảng viên mời (Projects)
    PROJECT_HOURS_VISITING: `
      CASE
        WHEN p.is_first_visiting_lecturer = TRUE AND p.first_visiting_lecturer_id IS NOT NULL THEN
          CASE
            WHEN p.is_second_visiting_lecturer = TRUE AND p.second_visiting_lecturer_id IS NOT NULL THEN
              (settings.value->(es.tuitions::text)->>'firstLecturer')::DECIMAL
            ELSE
              (settings.value->(es.tuitions::text)->>'total')::DECIMAL
          END
        ELSE 0
      END +
      CASE
        WHEN p.is_second_visiting_lecturer = TRUE AND p.second_visiting_lecturer_id IS NOT NULL THEN
          (settings.value->(es.tuitions::text)->>'secondLecturer')::DECIMAL
        ELSE 0
      END
    `,
  };

  constructor(
    private readonly dataSource: DataSource,
    filters?: StatsQueryFilters,
  ) {
    this.filters = filters || {};
  }

  /**
   * Tạo filter where clause với cú pháp $1, $2, $3...
   */
  private getFilterWhereClause(filters?: {
    academicYearId?: string;
    semester?: KyHoc;
    educationalSystemId?: string;
    facultyDepartmentId?: string | string[];
    projectBatch?: number;
    visitingLecturerId?: string;
  }): StatsFilterResult {
    const filterConditions: string[] = [];
    const whereParams: Record<string, any> = {};
    let paramIndex = 1;

    if (filters?.academicYearId) {
      filterConditions.push(`academic_year_id = $${paramIndex}`);
      whereParams[paramIndex] = filters.academicYearId;
      paramIndex++;
    }
    if (filters?.semester) {
      filterConditions.push(`semester = $${paramIndex}`);
      whereParams[paramIndex] = filters.semester;
      paramIndex++;
    }
    if (filters?.educationalSystemId) {
      filterConditions.push(`educational_system_id = $${paramIndex}`);
      whereParams[paramIndex] = filters.educationalSystemId;
      paramIndex++;
    }
    if (filters?.facultyDepartmentId) {
      const ids = Array.isArray(filters.facultyDepartmentId)
        ? filters.facultyDepartmentId
        : [filters.facultyDepartmentId];
      filterConditions.push(`faculty_department_id = ANY($${paramIndex})`);
      whereParams[paramIndex] = ids;
      paramIndex++;
    }
    if (filters?.projectBatch) {
      filterConditions.push(`project_batch = $${paramIndex}`);
      whereParams[paramIndex] = filters.projectBatch;
      paramIndex++;
    }
    if (filters?.visitingLecturerId) {
      filterConditions.push(
        `(first_visiting_lecturer_id = $${paramIndex} OR second_visiting_lecturer_id = $${paramIndex})`,
      );
      whereParams[paramIndex] = filters.visitingLecturerId;
      paramIndex++;
    }

    return {
      filterConditions,
      whereParams,
    };
  }

  /**
   * Tạo subquery để đếm giảng viên cơ hữu (Standards)
   */
  private getOfficialLecturersCountSubquery(
    filterString: string,
    groupByField?: string,
  ): string {
    const groupCondition = groupByField
      ? `AND vs2.${groupByField} = s.${groupByField}`
      : '';

    return `
      (
        SELECT COUNT(DISTINCT lecturer_id)
        FROM (
          SELECT vs2.first_lecturer_id AS lecturer_id
          FROM tbl_standards vs2
          WHERE 1=1 ${filterString} ${groupCondition}
            AND vs2.is_first_visiting_lecturer = FALSE
            AND vs2.first_lecturer_id IS NOT NULL

          UNION
          SELECT vs2.second_lecturer_id
          FROM tbl_standards vs2
          WHERE 1=1 ${filterString} ${groupCondition}
            AND vs2.is_second_visiting_lecturer = FALSE
            AND vs2.second_lecturer_id IS NOT NULL
        ) AS official
      )
    `;
  }

  /**
   * Tạo subquery để đếm giảng viên mời (Standards)
   */
  private getVisitingLecturersCountSubquery(
    filterString: string,
    groupByField?: string,
  ): string {
    const groupCondition = groupByField
      ? `AND vs2.${groupByField} = s.${groupByField}`
      : '';

    return `
      (
        SELECT COUNT(DISTINCT visiting_lecturer_id)
        FROM (
          SELECT vs2.first_visiting_lecturer_id AS visiting_lecturer_id
          FROM tbl_standards vs2
          WHERE 1=1 ${filterString} ${groupCondition}
            AND vs2.is_first_visiting_lecturer = TRUE
            AND vs2.first_visiting_lecturer_id IS NOT NULL

          UNION
          SELECT vs2.second_visiting_lecturer_id
          FROM tbl_standards vs2
          WHERE 1=1 ${filterString} ${groupCondition}
            AND vs2.is_second_visiting_lecturer = TRUE
            AND vs2.second_visiting_lecturer_id IS NOT NULL
        ) AS visiting
      )
    `;
  }

  /**
   * Tạo subquery để đếm giảng viên cơ hữu (Projects)
   */
  private getProjectOfficialLecturersCountSubquery(
    filterString: string,
    groupByField?: string,
  ): string {
    const groupCondition = groupByField
      ? `AND pj1.${groupByField} = p.${groupByField}`
      : '';

    return `
      (
        SELECT COUNT(DISTINCT lecturer_id)
        FROM (
          SELECT pj1.first_lecturer_id AS lecturer_id
          FROM tbl_projects pj1
          WHERE 1=1 ${filterString} ${groupCondition}
            AND pj1.is_first_visiting_lecturer = FALSE
            AND pj1.first_lecturer_id IS NOT NULL

          UNION
          SELECT pj1.second_lecturer_id
          FROM tbl_projects pj1
          WHERE 1=1 ${filterString} ${groupCondition}
            AND pj1.is_second_visiting_lecturer = FALSE
            AND pj1.second_lecturer_id IS NOT NULL
        ) AS official
      )
    `;
  }

  /**
   * Tạo subquery để đếm giảng viên mời (Projects)
   */
  private getProjectVisitingLecturersCountSubquery(
    filterString: string,
    groupByField?: string,
  ): string {
    const groupCondition = groupByField
      ? `AND pj2.${groupByField} = p.${groupByField}`
      : '';

    return `
      (
        SELECT COUNT(DISTINCT visiting_lecturer_id)
        FROM (
          SELECT pj2.first_visiting_lecturer_id AS visiting_lecturer_id
          FROM tbl_projects pj2
          WHERE 1=1 ${filterString} ${groupCondition}
            AND pj2.is_first_visiting_lecturer = TRUE
            AND pj2.first_visiting_lecturer_id IS NOT NULL

          UNION
          SELECT pj2.second_visiting_lecturer_id
          FROM tbl_projects pj2
          WHERE 1=1 ${filterString} ${groupCondition}
            AND pj2.is_second_visiting_lecturer = TRUE
            AND pj2.second_visiting_lecturer_id IS NOT NULL
        ) AS visiting
      )
    `;
  }

  /**
   * Thống kê tổng hợp theo kỳ học (Standards)
   */
  async getStatsBySemester(): Promise<any[]> {
    const { filterConditions, whereParams } = this.getFilterWhereClause({
      academicYearId: this.filters.academicYearId,
      semester: this.filters.semester,
      educationalSystemId: this.filters.educationalSystemId,
      facultyDepartmentId: this.filters.facultyDepartmentId,
      visitingLecturerId: this.filters.visitingLecturerId,
    });

    const filterString =
      filterConditions.length > 0
        ? `AND ${filterConditions.join(' AND ')}`
        : '';

    const query = `
      SELECT 
        s.semester,
        ROUND(COALESCE(SUM(${LecturerStatsBuilder.SQL_FRAGMENTS.STANDARD_HOURS_OFFICIAL}), 0), 2) AS "totalStandardHoursOfficial",
        ROUND(COALESCE(SUM(${LecturerStatsBuilder.SQL_FRAGMENTS.STANDARD_HOURS_VISITING}), 0), 2) AS "totalStandardHoursVisiting",
        ${this.getOfficialLecturersCountSubquery(filterString, 'semester')} AS "totalLecturers",
        ${this.getVisitingLecturersCountSubquery(filterString, 'semester')} AS "totalVisitingLecturers"
      FROM tbl_standards s
      WHERE 1=1 ${filterString}
      GROUP BY s.semester
      ORDER BY s.semester;
    `;

    return this.dataSource.query(query, Object.values(whereParams));
  }

  /**
   * Thống kê tổng hợp theo hệ đào tạo (Standards)
   */
  async getStatsByEducationalSystem(): Promise<any[]> {
    const { filterConditions, whereParams } = this.getFilterWhereClause({
      academicYearId: this.filters.academicYearId,
      semester: this.filters.semester,
      educationalSystemId: this.filters.educationalSystemId,
      facultyDepartmentId: this.filters.facultyDepartmentId,
      visitingLecturerId: this.filters.visitingLecturerId,
    });

    const filterString =
      filterConditions.length > 0
        ? `AND ${filterConditions.join(' AND ')}`
        : '';

    const query = `
      SELECT 
        es.id AS "educationalSystemId",
        es.education_levels AS "educationLevels",
        es.tuitions,
        ROUND(COALESCE(SUM(${LecturerStatsBuilder.SQL_FRAGMENTS.STANDARD_HOURS_OFFICIAL}), 0), 2) AS "totalStandardHoursOfficial",
        ROUND(COALESCE(SUM(${LecturerStatsBuilder.SQL_FRAGMENTS.STANDARD_HOURS_VISITING}), 0), 2) AS "totalStandardHoursVisiting",
        ${this.getOfficialLecturersCountSubquery(filterString, 'educational_system_id').replace(/s\.educational_system_id/g, 'es.id')} AS "totalLecturers",
        ${this.getVisitingLecturersCountSubquery(filterString, 'educational_system_id').replace(/s\.educational_system_id/g, 'es.id')} AS "totalVisitingLecturers"
      FROM tbl_standards s
      LEFT JOIN tbl_educational_systems es ON s.educational_system_id = es.id
      WHERE 1=1 ${filterString}
      GROUP BY es.id, es.education_levels, es.tuitions
      ORDER BY es.education_levels, es.tuitions
    `;

    return this.dataSource.query(query, Object.values(whereParams));
  }

  /**
   * Thống kê tổng hợp theo khoa (Standards)
   */
  async getStatsByFacultyDepartment(): Promise<any[]> {
    const { filterConditions, whereParams } = this.getFilterWhereClause({
      academicYearId: this.filters.academicYearId,
      semester: this.filters.semester,
      educationalSystemId: this.filters.educationalSystemId,
      facultyDepartmentId: this.filters.facultyDepartmentId,
      visitingLecturerId: this.filters.visitingLecturerId,
    });

    const filterString =
      filterConditions.length > 0
        ? `AND ${filterConditions.join(' AND ')}`
        : '';

    const query = `
      SELECT 
        fd.id AS "facultyDepartmentId",
        fd.name AS "facultyDepartmentName",
        fd.code AS "facultyDepartmentCode",
        ROUND(COALESCE(SUM(${LecturerStatsBuilder.SQL_FRAGMENTS.STANDARD_HOURS_OFFICIAL}), 0), 2) AS "totalStandardHoursOfficial",
        ROUND(COALESCE(SUM(${LecturerStatsBuilder.SQL_FRAGMENTS.STANDARD_HOURS_VISITING}), 0), 2) AS "totalStandardHoursVisiting",
        ${this.getOfficialLecturersCountSubquery(filterString, 'faculty_department_id').replace(/s\.faculty_department_id/g, 'fd.id')} AS "totalLecturers",
        ${this.getVisitingLecturersCountSubquery(filterString, 'faculty_department_id').replace(/s\.faculty_department_id/g, 'fd.id')} AS "totalVisitingLecturers"
      FROM tbl_standards s
      LEFT JOIN tbl_faculty_departments fd ON s.faculty_department_id = fd.id
      WHERE 1=1 ${filterString}
      GROUP BY fd.id, fd.name, fd.code
      ORDER BY fd.code;
    `;

    return this.dataSource.query(query, Object.values(whereParams));
  }

  /**
   * Thống kê tổng hợp theo đợt đồ án (Projects)
   */
  async getStatsByProjectBatch(): Promise<any[]> {
    const { filterConditions, whereParams } = this.getFilterWhereClause({
      academicYearId: this.filters.academicYearId,
      educationalSystemId: this.filters.educationalSystemId,
      facultyDepartmentId: this.filters.facultyDepartmentId,
      projectBatch: this.filters.projectBatch,
      visitingLecturerId: this.filters.visitingLecturerId,
    });

    const filterString =
      filterConditions.length > 0
        ? `AND ${filterConditions.join(' AND ')}`
        : '';

    const query = `
      SELECT 
        p.project_batch AS "projectBatch",
        ROUND(COALESCE(SUM(${LecturerStatsBuilder.SQL_FRAGMENTS.PROJECT_HOURS_OFFICIAL}), 0), 2) AS "totalProjectHoursOfficial",
        ROUND(COALESCE(SUM(${LecturerStatsBuilder.SQL_FRAGMENTS.PROJECT_HOURS_VISITING}), 0), 2) AS "totalProjectHoursVisiting",
        ${this.getProjectOfficialLecturersCountSubquery(filterString, 'project_batch')} AS "totalLecturers",
        ${this.getProjectVisitingLecturersCountSubquery(filterString, 'project_batch')} AS "totalVisitingLecturers"
      FROM tbl_projects p
      LEFT JOIN tbl_educational_systems es ON p.educational_system_id = es.id
      LEFT JOIN tbl_settings settings 
        ON settings.key = '${SETTINGS_KEYS.PROJECT_STANDARD_HOURS}'
      WHERE 1=1 ${filterString}
      GROUP BY p.project_batch
      ORDER BY p.project_batch;
    `;

    return this.dataSource.query(query, Object.values(whereParams));
  }

  /**
   * Thống kê tổng hợp theo hệ đào tạo (Projects)
   */
  async getProjectStatsByEducationalSystem(): Promise<any[]> {
    const { filterConditions, whereParams } = this.getFilterWhereClause({
      academicYearId: this.filters.academicYearId,
      educationalSystemId: this.filters.educationalSystemId,
      facultyDepartmentId: this.filters.facultyDepartmentId,
      projectBatch: this.filters.projectBatch,
      visitingLecturerId: this.filters.visitingLecturerId,
    });

    const filterString =
      filterConditions.length > 0
        ? `AND ${filterConditions.join(' AND ')}`
        : '';

    const query = `
      SELECT 
        es.id AS "educationalSystemId",
        es.education_levels AS "educationLevels",
        es.tuitions,
        ROUND(COALESCE(SUM(${LecturerStatsBuilder.SQL_FRAGMENTS.PROJECT_HOURS_OFFICIAL}), 0), 2) AS "totalProjectHoursOfficial",
        ROUND(COALESCE(SUM(${LecturerStatsBuilder.SQL_FRAGMENTS.PROJECT_HOURS_VISITING}), 0), 2) AS "totalProjectHoursVisiting",
        ${this.getProjectOfficialLecturersCountSubquery(filterString, 'educational_system_id').replace(/p\.educational_system_id/g, 'es.id')} AS "totalLecturers",
        ${this.getProjectVisitingLecturersCountSubquery(filterString, 'educational_system_id').replace(/p\.educational_system_id/g, 'es.id')} AS "totalVisitingLecturers"
      FROM tbl_projects p
      LEFT JOIN tbl_educational_systems es ON p.educational_system_id = es.id
      LEFT JOIN tbl_settings settings 
        ON settings.key = '${SETTINGS_KEYS.PROJECT_STANDARD_HOURS}'
      WHERE 1=1 ${filterString}
      GROUP BY es.id, es.education_levels, es.tuitions
      ORDER BY es.education_levels, es.tuitions;
    `;

    return this.dataSource.query(query, Object.values(whereParams));
  }

  /**
   * Thống kê tổng hợp theo khoa (Projects)
   */
  async getProjectStatsByFacultyDepartment(): Promise<any[]> {
    const { filterConditions, whereParams } = this.getFilterWhereClause({
      academicYearId: this.filters.academicYearId,
      educationalSystemId: this.filters.educationalSystemId,
      facultyDepartmentId: this.filters.facultyDepartmentId,
      projectBatch: this.filters.projectBatch,
      visitingLecturerId: this.filters.visitingLecturerId,
    });

    const filterString =
      filterConditions.length > 0
        ? `AND ${filterConditions.join(' AND ')}`
        : '';

    const query = `
      WITH project_hours AS (
        SELECT 
          fd.id AS facultyDepartmentId,
          fd.name AS facultyDepartmentName,
          fd.code AS facultyDepartmentCode,
          (${LecturerStatsBuilder.SQL_FRAGMENTS.PROJECT_HOURS_OFFICIAL}) AS officialHours,
          (${LecturerStatsBuilder.SQL_FRAGMENTS.PROJECT_HOURS_VISITING}) AS visitingHours,
          p.first_lecturer_id AS lecturer1,
          p.second_lecturer_id AS lecturer2,
          p.first_visiting_lecturer_id AS visiting1,
          p.second_visiting_lecturer_id AS visiting2
        FROM tbl_projects p
        LEFT JOIN tbl_educational_systems es ON p.educational_system_id = es.id
        LEFT JOIN tbl_faculty_departments fd ON p.faculty_department_id = fd.id
        LEFT JOIN tbl_settings settings 
          ON settings.key = '${SETTINGS_KEYS.PROJECT_STANDARD_HOURS}'
        WHERE 1=1 ${filterString}
      )
      SELECT
        facultyDepartmentId,
        facultyDepartmentName,
        facultyDepartmentCode,
        ROUND(COALESCE(SUM(officialHours), 0), 2) AS "totalProjectHoursOfficial",
        ROUND(COALESCE(SUM(visitingHours), 0), 2) AS "totalProjectHoursVisiting",
        (COUNT(DISTINCT lecturer1) + COUNT(DISTINCT lecturer2)) AS "totalLecturers",
        (COUNT(DISTINCT visiting1) + COUNT(DISTINCT visiting2)) AS "totalVisitingLecturers"
      FROM project_hours
      GROUP BY facultyDepartmentId, facultyDepartmentName, facultyDepartmentCode
      HAVING SUM(officialHours) + SUM(visitingHours) > 0
      ORDER BY facultyDepartmentCode;
    `;

    return this.dataSource.query(query, Object.values(whereParams));
  }

  /**
   * Thống kê chi tiết theo nhiều chiều (Standards)
   */
  async getDetailedStandardsStats(): Promise<any[]> {
    const { filterConditions, whereParams } = this.getFilterWhereClause({
      academicYearId: this.filters.academicYearId,
      semester: this.filters.semester,
      educationalSystemId: this.filters.educationalSystemId,
      facultyDepartmentId: this.filters.facultyDepartmentId,
      visitingLecturerId: this.filters.visitingLecturerId,
    });

    const filterString =
      filterConditions.length > 0
        ? `AND ${filterConditions.join(' AND ')}`
        : '';

    const query = `
      WITH standard_hours AS (
        SELECT
          ay.id AS academicYearId,
          ay.year_code AS academicYearCode,
          s.semester,
          es.id AS educationalSystemId,
          es.education_levels AS educationLevels,
          es.tuitions,
          fd.id AS facultyDepartmentId,
          fd.name AS facultyDepartmentName,
          fd.code AS facultyDepartmentCode,
          (${LecturerStatsBuilder.SQL_FRAGMENTS.STANDARD_HOURS_VISITING}) AS visitingHours,
          s.first_visiting_lecturer_id AS visiting1,
          s.second_visiting_lecturer_id AS visiting2,
          s.id AS classId
        FROM tbl_standards s
        LEFT JOIN tbl_academic_years ay ON s.academic_year_id = ay.id
        LEFT JOIN tbl_educational_systems es ON s.educational_system_id = es.id
        LEFT JOIN tbl_faculty_departments fd ON s.faculty_department_id = fd.id
        WHERE 1=1 ${filterString}
      )
      SELECT
        academicYearId,
        academicYearCode,
        semester,
        educationalSystemId,
        educationLevels,
        tuitions,
        facultyDepartmentId,
        facultyDepartmentName,
        facultyDepartmentCode,
        ROUND(COALESCE(SUM(visitingHours), 0), 2) AS "totalStandardHours",
        (COUNT(DISTINCT visiting1) + COUNT(DISTINCT visiting2)) AS "totalLecturers",
        COUNT(DISTINCT classId) AS "totalClasses"
      FROM standard_hours
      GROUP BY 
        academicYearId, academicYearCode,
        semester,
        educationalSystemId, educationLevels, tuitions,
        facultyDepartmentId, facultyDepartmentName, facultyDepartmentCode
      HAVING SUM(visitingHours) > 0
      ORDER BY semester, educationLevels, tuitions, facultyDepartmentCode;
    `;

    return this.dataSource.query(query, Object.values(whereParams));
  }

  /**
   * Thống kê chi tiết theo nhiều chiều (Projects)
   */
  async getDetailedProjectsStats(): Promise<any[]> {
    const { filterConditions, whereParams } = this.getFilterWhereClause({
      academicYearId: this.filters.academicYearId,
      educationalSystemId: this.filters.educationalSystemId,
      facultyDepartmentId: this.filters.facultyDepartmentId,
      projectBatch: this.filters.projectBatch,
      visitingLecturerId: this.filters.visitingLecturerId,
    });

    const filterString =
      filterConditions.length > 0
        ? `AND ${filterConditions.join(' AND ')}`
        : '';

    const query = `
      WITH project_hours AS (
        SELECT 
          ay.id AS academicYearId,
          ay.year_code AS academicYearCode,
          p.project_batch AS projectBatch,
          es.id AS educationalSystemId,
          es.education_levels AS educationLevels,
          es.tuitions,
          fd.id AS facultyDepartmentId,
          fd.name AS facultyDepartmentName,
          fd.code AS facultyDepartmentCode,
          (${LecturerStatsBuilder.SQL_FRAGMENTS.PROJECT_HOURS_OFFICIAL}) AS officialHours,
          (${LecturerStatsBuilder.SQL_FRAGMENTS.PROJECT_HOURS_VISITING}) AS visitingHours,
          p.first_lecturer_id AS lecturer1,
          p.second_lecturer_id AS lecturer2,
          p.first_visiting_lecturer_id AS visiting1,
          p.second_visiting_lecturer_id AS visiting2,
          p.id AS projectId
        FROM tbl_projects p
        LEFT JOIN tbl_academic_years ay ON p.academic_year_id = ay.id
        LEFT JOIN tbl_educational_systems es ON p.educational_system_id = es.id
        LEFT JOIN tbl_faculty_departments fd ON p.faculty_department_id = fd.id
        LEFT JOIN tbl_settings settings 
          ON settings.key = '${SETTINGS_KEYS.PROJECT_STANDARD_HOURS}'
        WHERE 1=1 ${filterString}
      )
      SELECT
        academicYearId,
        academicYearCode,
        projectBatch,
        educationalSystemId,
        educationLevels,
        tuitions,
        facultyDepartmentId,
        facultyDepartmentName,
        facultyDepartmentCode,
        ROUND(COALESCE(SUM(officialHours), 0), 2) AS "totalProjectHoursOfficial",
        ROUND(COALESCE(SUM(visitingHours), 0), 2) AS "totalProjectHoursVisiting",
        (COUNT(DISTINCT lecturer1) + COUNT(DISTINCT lecturer2)) AS "totalLecturers",
        (COUNT(DISTINCT visiting1) + COUNT(DISTINCT visiting2)) AS "totalVisitingLecturers",
        COUNT(DISTINCT projectId) AS "totalProjects"
      FROM project_hours
      GROUP BY 
        academicYearId, academicYearCode,
        projectBatch,
        educationalSystemId, educationLevels, tuitions,
        facultyDepartmentId, facultyDepartmentName, facultyDepartmentCode
      HAVING SUM(officialHours) + SUM(visitingHours) > 0
      ORDER BY projectBatch, educationLevels, tuitions, facultyDepartmentCode;
    `;

    return this.dataSource.query(query, Object.values(whereParams));
  }

  /**
   * Thống kê tổng quan (Overview)
   * Trả về tổng số tiết, tổng giảng viên cho cả Standards và Projects
   */
  async getOverviewStats(): Promise<any> {
    const standardsStats = await this.getTotalStandardsStats();
    const projectsStats = await this.getTotalProjectsStats();

    return {
      standards: standardsStats,
      projects: projectsStats,
      total: {
        totalHours: (
          Number(standardsStats.totalStandardHours) +
          Number(projectsStats.totalProjectHours)
        ).toFixed(2),
        totalLecturers: Math.max(
          Number(standardsStats.totalLecturers) +
            Number(projectsStats.totalLecturers),
        ).toFixed(0),
      },
    };
  }

  /**
   * Tổng số tiết chuẩn (Standards)
   */
  private async getTotalStandardsStats(): Promise<any> {
    const { filterConditions, whereParams } = this.getFilterWhereClause({
      academicYearId: this.filters.academicYearId,
      semester: this.filters.semester,
      educationalSystemId: this.filters.educationalSystemId,
      facultyDepartmentId: this.filters.facultyDepartmentId,
      visitingLecturerId: this.filters.visitingLecturerId,
    });

    const filterString =
      filterConditions.length > 0
        ? `AND ${filterConditions.join(' AND ')}`
        : '';

    const query = `
        WITH filtered_standards AS (
          SELECT s.*
          FROM tbl_standards s
          WHERE 1=1 ${filterString}
        )
        SELECT 
          -- totalStandardHours
          ROUND(
            COALESCE(
              SUM(
                COALESCE(
                  CASE
                    WHEN fs.first_visiting_lecturer_id IS NOT NULL
                      OR fs.first_lecturer_id IS NOT NULL
                    THEN
                      CASE
                        WHEN fs.second_visiting_lecturer_id IS NOT NULL
                          OR fs.second_lecturer_id IS NOT NULL
                        THEN ROUND(CAST(fs.standard_hours AS DECIMAL) * 0.7, 2)
                        ELSE CAST(fs.standard_hours AS DECIMAL)
                      END
                    ELSE 0
                  END
                , 0)
                +
                COALESCE(
                  CASE
                    WHEN fs.second_visiting_lecturer_id IS NOT NULL
                      OR fs.second_lecturer_id IS NOT NULL
                    THEN
                      CAST(fs.standard_hours AS DECIMAL)
                      - ROUND(CAST(fs.standard_hours AS DECIMAL) * 0.7, 2)
                    ELSE 0
                  END
                , 0)
              ),
            0),
          2) AS "totalStandardHours",

          -- totalLecturers: không trùng
          (
            SELECT COUNT(DISTINCT lect_id)
            FROM (
              SELECT UNNEST(ARRAY[
                fs.first_visiting_lecturer_id,
                fs.second_visiting_lecturer_id,
                fs.first_lecturer_id,
                fs.second_lecturer_id
              ]) AS lect_id
              FROM filtered_standards fs
            ) t
            WHERE lect_id IS NOT NULL
          ) AS "totalLecturers",

          -- totalClasses
          COUNT(DISTINCT fs.id) AS "totalClasses"

        FROM filtered_standards fs;
      `;

    const result = await this.dataSource.query(
      query,
      Object.values(whereParams),
    );

    return result[0];
  }

  /**
   * Tổng số tiết đồ án (Projects)
   */
  private async getTotalProjectsStats(): Promise<any> {
    const { filterConditions, whereParams } = this.getFilterWhereClause({
      academicYearId: this.filters.academicYearId,
      educationalSystemId: this.filters.educationalSystemId,
      facultyDepartmentId: this.filters.facultyDepartmentId,
      projectBatch: this.filters.projectBatch,
      visitingLecturerId: this.filters.visitingLecturerId,
    });

    const filterString =
      filterConditions.length > 0
        ? `AND ${filterConditions.join(' AND ')}`
        : '';

    const query = `
      WITH filtered_projects AS (
        SELECT p.*, es.tuitions
        FROM tbl_projects p
        LEFT JOIN tbl_educational_systems es ON p.educational_system_id = es.id
        WHERE 1=1 ${filterString}
      )
      SELECT
        ROUND(
          COALESCE(
            SUM(
              -- FIRST LECTURER PART
              COALESCE(
                CASE
                  WHEN fp.first_visiting_lecturer_id IS NOT NULL
                    OR fp.first_lecturer_id IS NOT NULL
                  THEN
                    CASE
                      WHEN fp.second_visiting_lecturer_id IS NOT NULL
                        OR fp.second_lecturer_id IS NOT NULL
                      THEN COALESCE((settings.value -> (fp.tuitions::text) ->> 'firstLecturer')::numeric, 0)
                      ELSE COALESCE((settings.value -> (fp.tuitions::text) ->> 'total')::numeric, 0)
                    END
                  ELSE 0
                END
              , 0)
              +
              -- SECOND LECTURER PART
              COALESCE(
                CASE
                  WHEN fp.second_visiting_lecturer_id IS NOT NULL
                    OR fp.second_lecturer_id IS NOT NULL
                  THEN
                    COALESCE((settings.value -> (fp.tuitions::text) ->> 'secondLecturer')::numeric, 0)
                  ELSE 0
                END
              , 0)
            ), 0
          ), 2
        ) AS "totalProjectHours",

        -- TOTAL DISTINCT LECTURERS (NO DUPLICATES)
        (
          SELECT COUNT(DISTINCT lect_id)
          FROM (
            SELECT UNNEST(ARRAY[
              fp.first_visiting_lecturer_id,
              fp.second_visiting_lecturer_id,
              fp.first_lecturer_id,
              fp.second_lecturer_id
            ]) AS lect_id
            FROM filtered_projects fp
          ) t
          WHERE lect_id IS NOT NULL
        ) AS "totalLecturers",

      COUNT(DISTINCT fp.id) as "totalProjects"

      FROM filtered_projects fp
      LEFT JOIN tbl_settings settings
        ON settings.key = '${SETTINGS_KEYS.PROJECT_STANDARD_HOURS}';
    `;

    const result = await this.dataSource.query(
      query,
      Object.values(whereParams),
    );

    return result[0];
  }
}
