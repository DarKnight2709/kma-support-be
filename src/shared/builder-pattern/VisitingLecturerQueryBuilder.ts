import { ContractNumberType } from 'src/database/entities/contract-number.entity';
import { SETTINGS_KEYS } from 'src/database/entities/settings.entity';
import { VisitingLecturerEntity } from 'src/database/entities/visiting-lecturer.entity';
import { DataSource, SelectQueryBuilder } from 'typeorm';
import { KyHoc } from '../enums/semester.enum';

export interface QueryFilters {
  visitingLecturerId?: string;
  facultyDepartmentId?: string | string[];
  academicYearId?: string;
  semester?: KyHoc;
  educationalSystemId?: string;
  withContractNumber?: boolean;
  projectBatch?: number;
  isPublished?: boolean;
  isStandardPublished?: boolean;
  isMilitary?: boolean;
  isRetired?: boolean;
  isApproved?: boolean;
  isVisitingLecturerApproved?: boolean;
}

export interface FilterResult {
  filterConditions: string[];
  whereParams: Record<string, any>;
}

/**
 * Builder class để xây dựng query cho VisitingLecturer
 */
export class VisitingLecturerQueryBuilder {
  private queryBuilder: SelectQueryBuilder<VisitingLecturerEntity>;
  private filters: QueryFilters;

  constructor(
    private readonly dataSource: DataSource,
    filters?: QueryFilters,
  ) {
    this.filters = filters || {};
    this.queryBuilder = this.dataSource.createQueryBuilder(
      VisitingLecturerEntity,
      'visiting_lecturer',
    );
    this.initialize();
  }

  private initialize(): this {
    this.withBasicFilters()
      .selectBasicFields()
      .withFacultyDepartment()
      .withAcademicCredential()
      .withProfessionalRank()
      .withAcademicYear()
      .withSemester()
      .withProjectBatch();

    return this;
  }

  /**
   * Thêm điều kiện filter cơ bản
   */
  private withBasicFilters(): this {
    const { filterConditions, whereParams } = this.getFilterWhereClause({
      visitingLecturerId: this.filters.visitingLecturerId,
      facultyDepartmentId: this.filters.facultyDepartmentId,
      isMilitary:
        this.filters.isMilitary !== undefined ? this.filters.isMilitary : false,
      isRetired:
        this.filters.isRetired !== undefined ? this.filters.isRetired : false,
      isVisitingLecturerApproved:
        this.filters.isVisitingLecturerApproved !== undefined
          ? this.filters.isVisitingLecturerApproved
          : undefined,
    });

    if (filterConditions.length > 0) {
      this.queryBuilder.where(
        this.prefixFilterConditions(
          filterConditions.join(' AND '),
          'visiting_lecturer',
        ),
        whereParams,
      );
    }

    return this;
  }

  /**
   * Thêm academic year vào object của visiting lecturer
   */
  private withAcademicYear(): this {
    if (!this.filters.academicYearId) {
      return this;
    }

    this.queryBuilder
      .leftJoin(
        'tbl_academic_years',
        'academic_year_filter',
        'academic_year_filter.id = :academicYearId',
      )
      .addSelect(
        `JSON_BUILD_OBJECT(
        'id', academic_year_filter.id,
        'yearCode', academic_year_filter.year_code
      )`,
        'academicYear',
      );

    this.applyGroupBy();

    return this;
  }

  /**
   * Thêm semester vào object của visiting lecturer
   */
  private withSemester(): this {
    if (!this.filters.semester) {
      return this;
    }

    this.queryBuilder.addSelect(`'${this.filters.semester}'`, 'semester');

    return this;
  }

  /**
   * Thêm projectBatch vào object của visiting lecturer
   */
  private withProjectBatch(): this {
    if (!this.filters.projectBatch) {
      return this;
    }

    this.queryBuilder.addSelect(`${this.filters.projectBatch}`, 'projectBatch');

    return this;
  }

  /**
   * Select các fields cơ bản của VisitingLecturer
   */
  private selectBasicFields(): this {
    this.queryBuilder
      .select('visiting_lecturer.id', 'id')
      .addSelect('visiting_lecturer.full_name', 'fullName')
      .addSelect('visiting_lecturer.code', 'code')
      .addSelect('visiting_lecturer.gender', 'gender')
      .addSelect('visiting_lecturer.are_teaching', 'areTeaching')
      .addSelect('visiting_lecturer.salary_coefficient', 'salaryCoefficient')
      .addSelect('visiting_lecturer.academy_approved', 'academyApproved')
      .addSelect(
        'visiting_lecturer.faculty_department_id',
        'facultyDepartmentId',
      )
      .addSelect(
        'visiting_lecturer.academic_credential_id',
        'academicCredentialId',
      )
      .addSelect(
        'visiting_lecturer.professional_rank_id',
        'professionalRankId',
      );

    return this;
  }

  selectDetailLecturer(): this {
    this.queryBuilder
      .addSelect('visiting_lecturer.email', 'email')
      .addSelect('visiting_lecturer.phone', 'phone')
      .addSelect('visiting_lecturer.work_place', 'workPlace')
      .addSelect('visiting_lecturer.citizen_id', 'citizenId')
      .addSelect('visiting_lecturer.citizen_id_address', 'citizenIdAddress')
      .addSelect('visiting_lecturer.current_address', 'currentAddress')
      .addSelect('visiting_lecturer.position', 'position')
      .addSelect('visiting_lecturer.bank_account', 'bankAccount')
      .addSelect('visiting_lecturer.bank_name', 'bankName')
      .addSelect('visiting_lecturer.bank_branch', 'bankBranch')
      .addSelect('visiting_lecturer.tax_code', 'taxCode')
      .addSelect(
        'visiting_lecturer.citizen_id_issue_date',
        'citizenIdIssueDate',
      )
      .addSelect(
        'visiting_lecturer.citizen_id_issue_place',
        'citizenIdIssuePlace',
      );

    return this;
  }

  /**
   * Join với FacultyDepartment
   */
  private withFacultyDepartment(): this {
    this.queryBuilder.leftJoin(
      'visiting_lecturer.facultyDepartment',
      'faculty_department',
    );

    this.queryBuilder.addSelect(
      `JSON_BUILD_OBJECT(
        'id', faculty_department.id,
        'name', faculty_department.name,
        'code', faculty_department.code
      )`,
      'facultyDepartment',
    );

    return this;
  }

  /**
   * Join với ProfessionalRank
   */
  private withProfessionalRank(): this {
    this.queryBuilder.leftJoin(
      'visiting_lecturer.professionalRank',
      'professional_rank',
    );

    this.queryBuilder.addSelect(
      `JSON_BUILD_OBJECT(
        'id', professional_rank.id,
        'name', professional_rank.name
      )`,
      'professionalRank',
    );

    this.applyGroupBy();

    return this;
  }

  /**
   * Join với AcademicCredential
   */
  private withAcademicCredential(): this {
    this.queryBuilder.leftJoin(
      'visiting_lecturer.academicCredential',
      'academic_credential',
    );

    this.queryBuilder.addSelect(
      `JSON_BUILD_OBJECT(
        'id', academic_credential.id,
        'name', academic_credential.name
      )`,
      'academicCredential',
    );

    return this;
  }

  /**
   * Thêm điều kiện có ít nhất 1 standard
   */
  withMinOneStandard(): this {
    const { filterConditions, whereParams } = this.getFilterWhereClause({
      academicYearId: this.filters.academicYearId,
      semester: this.filters.semester,
      educationalSystemId: this.filters.educationalSystemId,
      isStandardPublished: this.filters.isStandardPublished,
      isApproved: this.filters.isApproved,
    });

    const filterConditionsString =
      filterConditions.length > 0
        ? `AND ${filterConditions.join(' AND ')}`
        : '';

    this.queryBuilder.andWhere(
      `(EXISTS (
          SELECT 1 FROM tbl_standards vs1 
          WHERE vs1.first_visiting_lecturer_id = visiting_lecturer.id 
          ${this.prefixFilterConditions(filterConditionsString, 'vs1')}
        ) OR EXISTS (
          SELECT 1 FROM tbl_standards vs2 
          WHERE vs2.second_visiting_lecturer_id = visiting_lecturer.id 
          ${this.prefixFilterConditions(filterConditionsString, 'vs2')}
        ))`,
      whereParams,
    );

    return this;
  }

  /**
   * Thêm điều kiện có ít nhất 1 project
   */
  withMinOneProject(): this {
    const { filterConditions, whereParams } = this.getFilterWhereClause({
      academicYearId: this.filters.academicYearId,
      projectBatch: this.filters.projectBatch || 1,
      educationalSystemId: this.filters.educationalSystemId,
      isPublished: this.filters.isPublished,
      isApproved: this.filters.isApproved,
    });

    const filterConditionsString =
      filterConditions.length > 0
        ? `AND ${filterConditions.join(' AND ')}`
        : '';

    this.queryBuilder.andWhere(
      `(EXISTS (
          SELECT 1 FROM tbl_projects p1 
          WHERE p1.first_visiting_lecturer_id = visiting_lecturer.id 
          AND p1.is_first_visiting_lecturer = true
          ${this.prefixFilterConditions(filterConditionsString, 'p1')}
        ) OR EXISTS (
          SELECT 1 FROM tbl_projects p2 
          WHERE p2.second_visiting_lecturer_id = visiting_lecturer.id 
          AND p2.is_second_visiting_lecturer = true
          ${this.prefixFilterConditions(filterConditionsString, 'p2')}
        ))`,
      whereParams,
    );

    return this;
  }

  /**
   * Thêm điều kiện filter có profileFile
   */
  withProfileFile(): this {
    this.queryBuilder.andWhere('visiting_lecturer.profile_file IS NOT NULL');

    this.queryBuilder.addSelect(
      'visiting_lecturer.profile_file',
      'profileFile',
    );

    return this;
  }

  /**
   * Thêm tổng hợp standards theo educational system
   */
  withStandardsGroupByEducationalSystem(): this {
    const { filterConditions, whereParams } = this.getFilterWhereClause({
      academicYearId: this.filters.academicYearId,
      semester: this.filters.semester,
      educationalSystemId: this.filters.educationalSystemId,
      isStandardPublished: this.filters.isStandardPublished,
      isApproved: this.filters.isApproved,
    });

    const filterConditionsString =
      filterConditions.length > 0
        ? `AND ${filterConditions.join(' AND ')}`
        : '';

    const contractNumberJoin = this.filters.withContractNumber
      ? `
      LEFT JOIN tbl_contract_numbers cn 
        ON cn.educational_system_id = es.id 
        AND cn.visiting_lecturer_id = visiting_lecturer.id
        AND cn.type = '${ContractNumberType.INVITATION}'
        ${this.filters.academicYearId ? `AND cn.academic_year_id = :academicYearId` : ''}
        ${this.filters.semester ? `AND cn.semester::text = (:semester)::text` : ''}
    `
      : '';

    const contractNumberFields = this.filters.withContractNumber
      ? `,
      'contractForm', es.contract_form,
      'contractNumber', cn.contract_number,
      'liquidationNumber', cn.liquidation_number,
      'firstCharacter', cn.first_character,
      'lastCharacter', cn.last_character
    `
      : '';

    const educationalSystemsSummarySubquery = `(
    SELECT COALESCE(
      JSON_AGG(
        summary_data
        ORDER BY summary_data->>'educationLevels', summary_data->>'tuitions'
      ),
      '[]'
    )
    FROM (
      SELECT 
        JSONB_BUILD_OBJECT(
          'educationalSystemId', es.id,
          'educationLevels', es.education_levels,
          'tuitions', es.tuitions,
          'countLecturer', es.count_lecturer,
          'studentCategory', es.student_category,
          'totalStandardHours', COALESCE(total_hours, 0),
          'money', COALESCE(lim.money, 0),
          'totalMoney', ROUND(COALESCE(total_hours, 0) * COALESCE(lim.money, 0), 2),
          'allOfficeApproved', COALESCE(office_status.all_office_approved, false)
          ${contractNumberFields}
        ) as summary_data
      FROM tbl_educational_systems es
      LEFT JOIN (
        SELECT 
          s.educational_system_id,
          SUM(
            CASE 
              WHEN s.first_visiting_lecturer_id = visiting_lecturer.id THEN
                CASE 
                  WHEN s.second_visiting_lecturer_id IS NOT NULL OR s.second_lecturer_id IS NOT NULL THEN
                    ROUND(
                      CAST(s.standard_hours AS DECIMAL(10, 2)) * (
                        CAST(settings.value->>'numerator' AS DECIMAL(10, 2)) / (
                          CAST(settings.value->>'numerator' AS DECIMAL(10, 2)) +
                          CAST(settings.value->>'denominator' AS DECIMAL(10, 2))
                        )
                      )
                    , 2)
                  ELSE
                    CAST(s.standard_hours AS DECIMAL(10, 2))
                END
              WHEN s.second_visiting_lecturer_id = visiting_lecturer.id THEN
                CAST(s.standard_hours AS DECIMAL(10, 2)) - 
                ROUND(
                  CAST(s.standard_hours AS DECIMAL(10, 2)) * (
                    CAST(settings.value->>'numerator' AS DECIMAL(10, 2)) / (
                      CAST(settings.value->>'numerator' AS DECIMAL(10, 2)) +
                      CAST(settings.value->>'denominator' AS DECIMAL(10, 2))
                    )
                  )
                , 2)
              ELSE 0
            END
          ) as total_hours
        FROM tbl_standards s
        LEFT JOIN tbl_settings settings ON settings.key = '${SETTINGS_KEYS.STANDARD_HOURS_RATIO}'
        WHERE 
          (s.first_visiting_lecturer_id = visiting_lecturer.id 
            OR s.second_visiting_lecturer_id = visiting_lecturer.id)
          ${this.prefixFilterConditions(filterConditionsString, 's')}
        GROUP BY s.educational_system_id
      ) standards_summary ON standards_summary.educational_system_id = es.id
      LEFT JOIN (
      SELECT 
        s.educational_system_id,
        CASE
          WHEN COUNT(*) = 0 THEN false
          WHEN COUNT(*) FILTER (WHERE s.office_approved = false) > 0 THEN false
          ELSE true
        END as all_office_approved
      FROM tbl_standards s
      WHERE 
        (s.first_visiting_lecturer_id = visiting_lecturer.id 
          OR s.second_visiting_lecturer_id = visiting_lecturer.id)
        ${this.prefixFilterConditions(filterConditionsString, 's')}
      GROUP BY s.educational_system_id
      ) office_status ON office_status.educational_system_id = es.id
      LEFT JOIN LATERAL (
        SELECT money FROM (
          (
            SELECT lim1.money, lim1.salary_coefficient_above, 1 as priority
            FROM tbl_lecture_invitation_money lim1
            WHERE lim1.educational_system_id = es.id
              AND lim1.academic_credential_id = visiting_lecturer.academic_credential_id
              AND lim1.salary_coefficient_above <= visiting_lecturer.salary_coefficient
              AND lim1.professional_rank_id = visiting_lecturer.professional_rank_id
            ORDER BY lim1.salary_coefficient_above DESC
            LIMIT 1
          )
          UNION ALL
          (
            SELECT lim2.money, lim2.salary_coefficient_above, 2 as priority
            FROM tbl_lecture_invitation_money lim2
            WHERE lim2.educational_system_id = es.id
              AND lim2.academic_credential_id = visiting_lecturer.academic_credential_id
              AND lim2.salary_coefficient_above <= visiting_lecturer.salary_coefficient
              AND NOT EXISTS (
                SELECT 1
                FROM tbl_lecture_invitation_money lim3
                WHERE lim3.educational_system_id = es.id
                  AND lim3.academic_credential_id = visiting_lecturer.academic_credential_id
                  AND lim3.salary_coefficient_above <= visiting_lecturer.salary_coefficient
                  AND lim3.professional_rank_id = visiting_lecturer.professional_rank_id
              )
            ORDER BY lim2.salary_coefficient_above DESC
            LIMIT 1
          )
        ) combined
        ORDER BY priority ASC, salary_coefficient_above DESC
        LIMIT 1
      ) lim ON true
      ${contractNumberJoin}
      WHERE standards_summary.educational_system_id IS NOT NULL
    ) grouped_data
  )`;

    this.queryBuilder
      .addSelect(educationalSystemsSummarySubquery, 'educationalSystems')
      .setParameters(whereParams);

    this.applyGroupBy();

    return this;
  }

  /**
   * Thêm tổng hợp projects theo educational system
   */
  withProjectsGroupByEducationalSystem(): this {
    const { filterConditions, whereParams } = this.getFilterWhereClause({
      academicYearId: this.filters.academicYearId,
      projectBatch: this.filters.projectBatch,
      educationalSystemId: this.filters.educationalSystemId,
      isPublished: this.filters.isPublished,
      isApproved: this.filters.isApproved,
    });

    const filterConditionsString =
      filterConditions.length > 0
        ? `AND ${filterConditions.join(' AND ')}`
        : '';

    const contractNumberJoin = this.filters.withContractNumber
      ? `
      LEFT JOIN tbl_contract_numbers cn 
        ON cn.educational_system_id = es.id 
        AND cn.visiting_lecturer_id = visiting_lecturer.id
        AND cn.type = '${ContractNumberType.PROJECT}'
        ${this.filters.academicYearId ? `AND cn.academic_year_id = :academicYearId` : ''}
        ${this.filters.projectBatch ? `AND cn.project_batch = :projectBatch` : ''}
    `
      : '';

    const contractNumberFields = this.filters.withContractNumber
      ? `,
        'contractForm', es.contract_form,
        'contractNumber', cn.contract_number,
        'liquidationNumber', cn.liquidation_number,
        'firstCharacter', cn.first_character,
        'lastCharacter', cn.last_character
      `
      : '';

    const educationalSystemsSummarySubquery = `(
        SELECT COALESCE(
          JSON_AGG(
            summary_data
            ORDER BY summary_data->>'educationLevels', summary_data->>'tuitions'
          ),
          '[]'
        )
        FROM (
          SELECT 
            JSONB_BUILD_OBJECT(
              'educationalSystemId', es.id,
              'educationLevels', es.education_levels,
              'tuitions', es.tuitions,
              'countLecturer', es.count_lecturer,
              'studentCategory', es.student_category,
              'totalStandardHours', COALESCE(total_hours, 0),
              'money', COALESCE(lim.money, 0),
              'totalMoney', ROUND(COALESCE(total_hours, 0) * COALESCE(lim.money, 0), 2),
              'allOfficeApproved', COALESCE(office_status.all_office_approved, false)
              ${contractNumberFields}
            ) as summary_data
          FROM tbl_educational_systems es
          LEFT JOIN (
            SELECT 
              p.educational_system_id,
              SUM(
                CASE 
                  WHEN p.first_visiting_lecturer_id = visiting_lecturer.id THEN
                    CASE 
                      WHEN p.second_visiting_lecturer_id IS NOT NULL OR p.second_lecturer_id IS NOT NULL THEN
                        COALESCE(plh.first_lecturer_hours, 0)
                      ELSE
                        COALESCE(plh.first_lecturer_hours, 0) + COALESCE(plh.second_lecturer_hours, 0)
                    END
                  WHEN p.second_visiting_lecturer_id = visiting_lecturer.id THEN
                    COALESCE(plh.second_lecturer_hours, 0)
                  ELSE 0
                END
              ) as total_hours
            FROM tbl_projects p
            LEFT JOIN tbl_educational_systems es ON p.educational_system_id = es.id
            LEFT JOIN tbl_project_lecturer_hours plh ON plh.educational_system_id = es.id
            WHERE 
              (p.first_visiting_lecturer_id = visiting_lecturer.id 
                OR p.second_visiting_lecturer_id = visiting_lecturer.id)
              ${this.prefixFilterConditions(filterConditionsString, 'p')}
            GROUP BY p.educational_system_id
          ) projects_summary ON projects_summary.educational_system_id = es.id
          LEFT JOIN (
          SELECT 
            p.educational_system_id,
            CASE
              WHEN COUNT(*) = 0 THEN false
              WHEN COUNT(*) FILTER (WHERE p.office_approved = false) > 0 THEN false
              ELSE true
            END as all_office_approved
          FROM tbl_projects p
          WHERE 
            (p.first_visiting_lecturer_id = visiting_lecturer.id 
              OR p.second_visiting_lecturer_id = visiting_lecturer.id)
            ${this.prefixFilterConditions(filterConditionsString, 'p')}
          GROUP BY p.educational_system_id
          ) office_status ON office_status.educational_system_id = es.id
          LEFT JOIN LATERAL (
            SELECT money FROM (
              (
                SELECT lim1.money, lim1.salary_coefficient_above, 1 as priority
                FROM tbl_lecture_invitation_money lim1
                WHERE lim1.educational_system_id = es.id
                  AND lim1.academic_credential_id = visiting_lecturer.academic_credential_id
                  AND lim1.salary_coefficient_above <= visiting_lecturer.salary_coefficient
                  AND lim1.professional_rank_id = visiting_lecturer.professional_rank_id
                ORDER BY lim1.salary_coefficient_above DESC
                LIMIT 1
              )
              UNION ALL
              (
                SELECT lim2.money, lim2.salary_coefficient_above, 2 as priority
                FROM tbl_lecture_invitation_money lim2
                WHERE lim2.educational_system_id = es.id
                  AND lim2.academic_credential_id = visiting_lecturer.academic_credential_id
                  AND lim2.salary_coefficient_above <= visiting_lecturer.salary_coefficient
                  AND NOT EXISTS (
                    SELECT 1
                    FROM tbl_lecture_invitation_money lim3
                    WHERE lim3.educational_system_id = es.id
                      AND lim3.academic_credential_id = visiting_lecturer.academic_credential_id
                      AND lim3.salary_coefficient_above <= visiting_lecturer.salary_coefficient
                      AND lim3.professional_rank_id = visiting_lecturer.professional_rank_id
                  )
                ORDER BY lim2.salary_coefficient_above DESC
                LIMIT 1
              )
            ) combined
            ORDER BY priority ASC, salary_coefficient_above DESC
            LIMIT 1
          ) lim ON true
          ${contractNumberJoin}
          WHERE projects_summary.educational_system_id IS NOT NULL
        ) grouped_data
      )`;

    this.queryBuilder
      .addSelect(educationalSystemsSummarySubquery, 'educationalSystems')
      .setParameters(whereParams);

    this.applyGroupBy();

    return this;
  }

  /**
   * Thêm tổng hợp standards theo semester
   */
  withStandardsGroupBySemester(): this {
    const { filterConditions, whereParams } = this.getFilterWhereClause({
      academicYearId: this.filters.academicYearId,
      educationalSystemId: this.filters.educationalSystemId,
      isStandardPublished: this.filters.isStandardPublished,
      isApproved: this.filters.isApproved,
    });

    const filterConditionsString =
      filterConditions.length > 0
        ? `AND ${filterConditions.join(' AND ')}`
        : '';

    const semestersSummarySubquery = `(
        SELECT COALESCE(
          JSON_AGG(
            summary_data
            ORDER BY summary_data->>'semester'
          ),
          '[]'
        )
        FROM (
          SELECT 
            JSONB_BUILD_OBJECT(
              'semester', semester_summary.semester,
              'totalStandardHours', COALESCE(semester_summary.total_hours, 0),
              'totalMoney', ROUND(COALESCE(semester_summary.total_money, 0), 2),
              'educationalSystems', COALESCE(semester_summary.educational_systems, '[]'::jsonb)
            ) as summary_data
          FROM (
            SELECT 
              s.semester,
              SUM(
                CASE 
                  WHEN s.first_visiting_lecturer_id = visiting_lecturer.id THEN
                    CASE 
                      WHEN s.second_visiting_lecturer_id IS NOT NULL OR s.second_lecturer_id IS NOT NULL THEN
                        ROUND(
                          CAST(s.standard_hours AS DECIMAL(10, 2)) * (
                            CAST(settings.value->>'numerator' AS DECIMAL(10, 2)) / (
                              CAST(settings.value->>'numerator' AS DECIMAL(10, 2)) +
                              CAST(settings.value->>'denominator' AS DECIMAL(10, 2))
                            )
                          )
                        , 2)
                      ELSE
                        CAST(s.standard_hours AS DECIMAL(10, 2))
                    END
                  WHEN s.second_visiting_lecturer_id = visiting_lecturer.id THEN
                    CAST(s.standard_hours AS DECIMAL(10, 2)) - 
                    ROUND(
                      CAST(s.standard_hours AS DECIMAL(10, 2)) * (
                        CAST(settings.value->>'numerator' AS DECIMAL(10, 2)) / (
                          CAST(settings.value->>'numerator' AS DECIMAL(10, 2)) +
                          CAST(settings.value->>'denominator' AS DECIMAL(10, 2))
                        )
                      )
                    , 2)
                  ELSE 0
                END
              ) as total_hours,
              SUM(
                CASE 
                  WHEN s.first_visiting_lecturer_id = visiting_lecturer.id THEN
                    CASE 
                      WHEN s.second_visiting_lecturer_id IS NOT NULL OR s.second_lecturer_id IS NOT NULL THEN
                        ROUND(
                          CAST(s.standard_hours AS DECIMAL(10, 2)) * (
                            CAST(settings.value->>'numerator' AS DECIMAL(10, 2)) / (
                              CAST(settings.value->>'numerator' AS DECIMAL(10, 2)) +
                              CAST(settings.value->>'denominator' AS DECIMAL(10, 2))
                            )
                          )
                        , 2)
                      ELSE
                        CAST(s.standard_hours AS DECIMAL(10, 2))
                    END
                  WHEN s.second_visiting_lecturer_id = visiting_lecturer.id THEN
                    CAST(s.standard_hours AS DECIMAL(10, 2)) - 
                    ROUND(
                      CAST(s.standard_hours AS DECIMAL(10, 2)) * (
                        CAST(settings.value->>'numerator' AS DECIMAL(10, 2)) / (
                          CAST(settings.value->>'numerator' AS DECIMAL(10, 2)) +
                          CAST(settings.value->>'denominator' AS DECIMAL(10, 2))
                        )
                      )
                    , 2)
                  ELSE 0
                END
                * COALESCE((
                  SELECT money FROM (
                    (
                      SELECT lim1.money, lim1.salary_coefficient_above, 1 as priority
                      FROM tbl_lecture_invitation_money lim1
                      WHERE lim1.educational_system_id = s.educational_system_id
                        AND lim1.academic_credential_id = visiting_lecturer.academic_credential_id
                        AND lim1.salary_coefficient_above <= visiting_lecturer.salary_coefficient
                        AND lim1.professional_rank_id = visiting_lecturer.professional_rank_id
                      ORDER BY lim1.salary_coefficient_above DESC
                      LIMIT 1
                    )
                    UNION ALL
                    (
                      SELECT lim2.money, lim2.salary_coefficient_above, 2 as priority
                      FROM tbl_lecture_invitation_money lim2
                      WHERE lim2.educational_system_id = s.educational_system_id
                        AND lim2.academic_credential_id = visiting_lecturer.academic_credential_id
                        AND lim2.salary_coefficient_above <= visiting_lecturer.salary_coefficient
                        AND NOT EXISTS (
                          SELECT 1
                          FROM tbl_lecture_invitation_money lim3
                          WHERE lim3.educational_system_id = s.educational_system_id
                            AND lim3.academic_credential_id = visiting_lecturer.academic_credential_id
                            AND lim3.salary_coefficient_above <= visiting_lecturer.salary_coefficient
                            AND lim3.professional_rank_id = visiting_lecturer.professional_rank_id
                        )
                      ORDER BY lim2.salary_coefficient_above DESC
                      LIMIT 1
                    )
                  ) combined
                  ORDER BY priority ASC, salary_coefficient_above DESC
                  LIMIT 1
                ), 0)
              ) as total_money,
              (
                SELECT COALESCE(
                  JSONB_AGG(
                    es_data
                    ORDER BY es_data->>'educationLevels', es_data->>'tuitions'
                  ),
                  '[]'::jsonb
                )
                FROM (
                  SELECT 
                    JSONB_BUILD_OBJECT(
                      'educationalSystemId', es.id,
                      'educationLevels', es.education_levels,
                      'tuitions', es.tuitions,
                      'countLecturer', es.count_lecturer,
                      'studentCategory', es.student_category,
                      'totalStandardHours', COALESCE(es_hours.total_hours, 0),
                      'money', COALESCE(es_money.money, 0),
                      'totalMoney', ROUND(COALESCE(es_hours.total_hours, 0) * COALESCE(es_money.money, 0), 2)
                    ) as es_data
                  FROM tbl_educational_systems es
                  LEFT JOIN (
                    SELECT 
                      s2.educational_system_id,
                      SUM(
                        CASE 
                          WHEN s2.first_visiting_lecturer_id = visiting_lecturer.id THEN
                            CASE 
                              WHEN s2.second_visiting_lecturer_id IS NOT NULL OR s2.second_lecturer_id IS NOT NULL THEN
                                ROUND(
                                  CAST(s2.standard_hours AS DECIMAL(10, 2)) * (
                                    CAST(settings2.value->>'numerator' AS DECIMAL(10, 2)) / (
                                      CAST(settings2.value->>'numerator' AS DECIMAL(10, 2)) +
                                      CAST(settings2.value->>'denominator' AS DECIMAL(10, 2))
                                    )
                                  )
                                , 2)
                              ELSE
                                CAST(s2.standard_hours AS DECIMAL(10, 2))
                            END
                          WHEN s2.second_visiting_lecturer_id = visiting_lecturer.id THEN
                            CAST(s2.standard_hours AS DECIMAL(10, 2)) - 
                            ROUND(
                              CAST(s2.standard_hours AS DECIMAL(10, 2)) * (
                                CAST(settings2.value->>'numerator' AS DECIMAL(10, 2)) / (
                                  CAST(settings2.value->>'numerator' AS DECIMAL(10, 2)) +
                                  CAST(settings2.value->>'denominator' AS DECIMAL(10, 2))
                                )
                              )
                            , 2)
                          ELSE 0
                        END
                      ) as total_hours
                    FROM tbl_standards s2
                    LEFT JOIN tbl_settings settings2 ON settings2.key = '${SETTINGS_KEYS.STANDARD_HOURS_RATIO}'
                    WHERE 
                      (s2.first_visiting_lecturer_id = visiting_lecturer.id 
                        OR s2.second_visiting_lecturer_id = visiting_lecturer.id)
                      AND s2.semester = s.semester
                      ${this.prefixFilterConditions(filterConditionsString, 's2')}
                    GROUP BY s2.educational_system_id
                  ) es_hours ON es_hours.educational_system_id = es.id
                  LEFT JOIN LATERAL (
                    SELECT money FROM (
                      (
                        SELECT lim1.money, lim1.salary_coefficient_above, 1 as priority
                        FROM tbl_lecture_invitation_money lim1
                        WHERE lim1.educational_system_id = es.id
                          AND lim1.academic_credential_id = visiting_lecturer.academic_credential_id
                          AND lim1.salary_coefficient_above <= visiting_lecturer.salary_coefficient
                          AND lim1.professional_rank_id = visiting_lecturer.professional_rank_id
                        ORDER BY lim1.salary_coefficient_above DESC
                        LIMIT 1
                      )
                      UNION ALL
                      (
                        SELECT lim2.money, lim2.salary_coefficient_above, 2 as priority
                        FROM tbl_lecture_invitation_money lim2
                        WHERE lim2.educational_system_id = es.id
                          AND lim2.academic_credential_id = visiting_lecturer.academic_credential_id
                          AND lim2.salary_coefficient_above <= visiting_lecturer.salary_coefficient
                          AND NOT EXISTS (
                            SELECT 1
                            FROM tbl_lecture_invitation_money lim3
                            WHERE lim3.educational_system_id = es.id
                              AND lim3.academic_credential_id = visiting_lecturer.academic_credential_id
                              AND lim3.salary_coefficient_above <= visiting_lecturer.salary_coefficient
                              AND lim3.professional_rank_id = visiting_lecturer.professional_rank_id
                          )
                        ORDER BY lim2.salary_coefficient_above DESC
                        LIMIT 1
                      )
                    ) combined
                    ORDER BY priority ASC, salary_coefficient_above DESC
                    LIMIT 1
                  ) es_money ON true
                  WHERE es_hours.educational_system_id IS NOT NULL
                ) es_grouped
              ) as educational_systems
            FROM tbl_standards s
            LEFT JOIN tbl_settings settings ON settings.key = '${SETTINGS_KEYS.STANDARD_HOURS_RATIO}'
            WHERE 
              (s.first_visiting_lecturer_id = visiting_lecturer.id 
                OR s.second_visiting_lecturer_id = visiting_lecturer.id)
              ${this.prefixFilterConditions(filterConditionsString, 's')}
            GROUP BY s.semester
          ) semester_summary
          WHERE semester_summary.semester IS NOT NULL
        ) grouped_data
      )`;

    this.queryBuilder
      .addSelect(semestersSummarySubquery, 'standardsBySemester')
      .setParameters(whereParams);

    this.applyGroupBy();

    return this;
  }

  /**
   * Thêm tổng hợp projects theo project batch
   */
  withProjectsGroupByProjectBatch(): this {
    const { filterConditions, whereParams } = this.getFilterWhereClause({
      academicYearId: this.filters.academicYearId,
      educationalSystemId: this.filters.educationalSystemId,
      isPublished: this.filters.isPublished,
      isApproved: this.filters.isApproved,
    });

    const filterConditionsString =
      filterConditions.length > 0
        ? `AND ${filterConditions.join(' AND ')}`
        : '';

    const projectBatchSummarySubquery = `(
        SELECT COALESCE(
          JSON_AGG(
            summary_data
            ORDER BY summary_data->>'projectBatch'
          ),
          '[]'
        )
        FROM (
          SELECT 
            JSONB_BUILD_OBJECT(
              'projectBatch', batch_summary.project_batch,
              'totalProjectHours', COALESCE(batch_summary.total_hours, 0),
              'totalMoney', ROUND(COALESCE(batch_summary.total_money, 0), 2),
              'educationalSystems', COALESCE(batch_summary.educational_systems, '[]'::jsonb)
            ) as summary_data
          FROM (
            SELECT 
              p.project_batch,
              SUM(
                CASE 
                  WHEN p.first_visiting_lecturer_id = visiting_lecturer.id THEN
                    CASE 
                      WHEN p.second_visiting_lecturer_id IS NOT NULL OR p.second_lecturer_id IS NOT NULL THEN
                        COALESCE(plh.first_lecturer_hours, 0)
                      ELSE
                        COALESCE(plh.first_lecturer_hours, 0) + COALESCE(plh.second_lecturer_hours, 0)
                    END
                  WHEN p.second_visiting_lecturer_id = visiting_lecturer.id THEN
                    COALESCE(plh.second_lecturer_hours, 0)
                  ELSE 0
                END
              ) as total_hours,
              SUM(
                CASE 
                  WHEN p.first_visiting_lecturer_id = visiting_lecturer.id THEN
                    CASE 
                      WHEN p.second_visiting_lecturer_id IS NOT NULL OR p.second_lecturer_id IS NOT NULL THEN
                        COALESCE(plh.first_lecturer_hours, 0)
                      ELSE
                        COALESCE(plh.first_lecturer_hours, 0) + COALESCE(plh.second_lecturer_hours, 0)
                    END
                  WHEN p.second_visiting_lecturer_id = visiting_lecturer.id THEN
                    COALESCE(plh.second_lecturer_hours, 0)
                  ELSE 0
                END
                * COALESCE((
                  SELECT money FROM (
                    (
                      SELECT lim1.money, lim1.salary_coefficient_above, 1 as priority
                      FROM tbl_lecture_invitation_money lim1
                      WHERE lim1.educational_system_id = p.educational_system_id
                        AND lim1.academic_credential_id = visiting_lecturer.academic_credential_id
                        AND lim1.salary_coefficient_above <= visiting_lecturer.salary_coefficient
                        AND lim1.professional_rank_id = visiting_lecturer.professional_rank_id
                      ORDER BY lim1.salary_coefficient_above DESC
                      LIMIT 1
                    )
                    UNION ALL
                    (
                      SELECT lim2.money, lim2.salary_coefficient_above, 2 as priority
                      FROM tbl_lecture_invitation_money lim2
                      WHERE lim2.educational_system_id = p.educational_system_id
                        AND lim2.academic_credential_id = visiting_lecturer.academic_credential_id
                        AND lim2.salary_coefficient_above <= visiting_lecturer.salary_coefficient
                        AND NOT EXISTS (
                          SELECT 1
                          FROM tbl_lecture_invitation_money lim3
                          WHERE lim3.educational_system_id = p.educational_system_id
                            AND lim3.academic_credential_id = visiting_lecturer.academic_credential_id
                            AND lim3.salary_coefficient_above <= visiting_lecturer.salary_coefficient
                            AND lim3.professional_rank_id = visiting_lecturer.professional_rank_id
                        )
                      ORDER BY lim2.salary_coefficient_above DESC
                      LIMIT 1
                    )
                  ) combined
                  ORDER BY priority ASC, salary_coefficient_above DESC
                  LIMIT 1
                ), 0)
              ) as total_money,
              (
                SELECT COALESCE(
                  JSONB_AGG(
                    es_data
                    ORDER BY es_data->>'educationLevels', es_data->>'tuitions'
                  ),
                  '[]'::jsonb
                )
                FROM (
                  SELECT 
                    JSONB_BUILD_OBJECT(
                      'educationalSystemId', es2.id,
                      'educationLevels', es2.education_levels,
                      'tuitions', es2.tuitions,
                      'countLecturer', es2.count_lecturer,
                      'studentCategory', es2.student_category,
                      'totalProjectHours', COALESCE(es_hours.total_hours, 0),
                      'money', COALESCE(es_money.money, 0),
                      'totalMoney', ROUND(COALESCE(es_hours.total_hours, 0) * COALESCE(es_money.money, 0), 2)
                    ) as es_data
                  FROM tbl_educational_systems es2
                  LEFT JOIN (
                    SELECT 
                      p2.educational_system_id,
                      SUM(
                        CASE 
                          WHEN p2.first_visiting_lecturer_id = visiting_lecturer.id THEN
                            CASE 
                              WHEN p2.second_visiting_lecturer_id IS NOT NULL OR p2.second_lecturer_id IS NOT NULL THEN
                                COALESCE(plh2.first_lecturer_hours, 0)
                              ELSE
                                COALESCE(plh2.first_lecturer_hours, 0) + COALESCE(plh2.second_lecturer_hours, 0)
                            END
                          WHEN p2.second_visiting_lecturer_id = visiting_lecturer.id THEN
                            COALESCE(plh2.second_lecturer_hours, 0)
                          ELSE 0
                        END
                      ) as total_hours
                    FROM tbl_projects p2
                    LEFT JOIN tbl_educational_systems es_inner ON p2.educational_system_id = es_inner.id
                    LEFT JOIN tbl_project_lecturer_hours plh2 ON plh2.educational_system_id = es_inner.id
                    WHERE 
                      (p2.first_visiting_lecturer_id = visiting_lecturer.id 
                        OR p2.second_visiting_lecturer_id = visiting_lecturer.id)
                      AND p2.project_batch = p.project_batch
                      ${this.prefixFilterConditions(filterConditionsString, 'p2')}
                    GROUP BY p2.educational_system_id
                  ) es_hours ON es_hours.educational_system_id = es2.id
                  LEFT JOIN LATERAL (
                    SELECT money FROM (
                      (
                        SELECT lim1.money, lim1.salary_coefficient_above, 1 as priority
                        FROM tbl_lecture_invitation_money lim1
                        WHERE lim1.educational_system_id = es2.id
                          AND lim1.academic_credential_id = visiting_lecturer.academic_credential_id
                          AND lim1.salary_coefficient_above <= visiting_lecturer.salary_coefficient
                          AND lim1.professional_rank_id = visiting_lecturer.professional_rank_id
                        ORDER BY lim1.salary_coefficient_above DESC
                        LIMIT 1
                      )
                      UNION ALL
                      (
                        SELECT lim2.money, lim2.salary_coefficient_above, 2 as priority
                        FROM tbl_lecture_invitation_money lim2
                        WHERE lim2.educational_system_id = es2.id
                          AND lim2.academic_credential_id = visiting_lecturer.academic_credential_id
                          AND lim2.salary_coefficient_above <= visiting_lecturer.salary_coefficient
                          AND NOT EXISTS (
                            SELECT 1
                            FROM tbl_lecture_invitation_money lim3
                            WHERE lim3.educational_system_id = es2.id
                              AND lim3.academic_credential_id = visiting_lecturer.academic_credential_id
                              AND lim3.salary_coefficient_above <= visiting_lecturer.salary_coefficient
                              AND lim3.professional_rank_id = visiting_lecturer.professional_rank_id
                          )
                        ORDER BY lim2.salary_coefficient_above DESC
                        LIMIT 1
                      )
                    ) combined
                    ORDER BY priority ASC, salary_coefficient_above DESC
                    LIMIT 1
                  ) es_money ON true
                  WHERE es_hours.educational_system_id IS NOT NULL
                ) es_grouped
              ) as educational_systems
            FROM tbl_projects p
            LEFT JOIN tbl_educational_systems es ON p.educational_system_id = es.id
            LEFT JOIN tbl_project_lecturer_hours plh ON plh.educational_system_id = es.id
            WHERE 
              (p.first_visiting_lecturer_id = visiting_lecturer.id 
                OR p.second_visiting_lecturer_id = visiting_lecturer.id)
              ${this.prefixFilterConditions(filterConditionsString, 'p')}
            GROUP BY p.project_batch
          ) batch_summary
          WHERE batch_summary.project_batch IS NOT NULL
        ) grouped_data
      )`;

    this.queryBuilder
      .addSelect(projectBatchSummarySubquery, 'projectsByBatch')
      .setParameters(whereParams);

    this.applyGroupBy();

    return this;
  }

  /**
   * Join với first và second visiting standards
   */
  withStandards(): this {
    const { filterConditions, whereParams } = this.getFilterWhereClause({
      academicYearId: this.filters.academicYearId,
      semester: this.filters.semester,
      educationalSystemId: this.filters.educationalSystemId,
      isStandardPublished: this.filters.isStandardPublished,
      isApproved: this.filters.isApproved,
    });

    const filterConditionsString =
      filterConditions.length > 0
        ? `AND ${filterConditions.join(' AND ')}`
        : '';

    // First Visiting Standards
    this.addFirstVisitingStandards(filterConditionsString, whereParams);

    // Second Visiting Standards
    this.addSecondVisitingStandards(filterConditionsString, whereParams);

    this.applyGroupBy();

    return this;
  }

  /**
   * Thêm first visiting standards với logic tính standardHours
   */
  private addFirstVisitingStandards(
    filterConditionsString: string,
    whereParams: Record<string, any>,
  ): void {
    this.queryBuilder.leftJoin(
      'visiting_lecturer.firstVisitingStandards',
      'first_visiting_standards',
      `1 = 1 ${this.prefixFilterConditions(filterConditionsString, 'first_visiting_standards')}`,
      whereParams,
    );

    this.queryBuilder
      .leftJoin(
        'first_visiting_standards.educationalSystem',
        'educational_system_1',
      )
      .leftJoin('first_visiting_standards.academicYear', 'academic_year_1')
      .leftJoin(
        'first_visiting_standards.facultyDepartment',
        'faculty_department_1',
      )
      .leftJoin('first_visiting_standards.course', 'course_1');

    // Join với lecture_invitation_money với logic ưu tiên professional_rank_id
    this.queryBuilder.leftJoin(
      'tbl_lecture_invitation_money',
      'lecture_invitation_money_1',
      `lecture_invitation_money_1.id = (
        SELECT id FROM (
          SELECT lim1.id, lim1.salary_coefficient_above, 1 as priority
          FROM tbl_lecture_invitation_money lim1
          WHERE lim1.educational_system_id = educational_system_1.id
            AND lim1.academic_credential_id = visiting_lecturer.academic_credential_id
            AND lim1.salary_coefficient_above <= visiting_lecturer.salary_coefficient
            AND lim1.professional_rank_id = visiting_lecturer.professional_rank_id
          
          UNION ALL
          
          SELECT lim2.id, lim2.salary_coefficient_above, 2 as priority
          FROM tbl_lecture_invitation_money lim2
          WHERE lim2.educational_system_id = educational_system_1.id
            AND lim2.academic_credential_id = visiting_lecturer.academic_credential_id
            AND lim2.salary_coefficient_above <= visiting_lecturer.salary_coefficient
            AND NOT EXISTS (
              SELECT 1
              FROM tbl_lecture_invitation_money lim_check
              WHERE lim_check.educational_system_id = educational_system_1.id
                AND lim_check.academic_credential_id = visiting_lecturer.academic_credential_id
                AND lim_check.salary_coefficient_above <= visiting_lecturer.salary_coefficient
                AND lim_check.professional_rank_id = visiting_lecturer.professional_rank_id
            )
        ) combined
        ORDER BY priority ASC, salary_coefficient_above DESC
        LIMIT 1
      )`,
    );

    // Join với contract_numbers nếu withContractNumber = true
    if (this.filters.withContractNumber) {
      let contractNumberConditions = `
        contract_numbers_1.visiting_lecturer_id = visiting_lecturer.id
        AND contract_numbers_1.educational_system_id = educational_system_1.id
        AND contract_numbers_1.type = '${ContractNumberType.INVITATION}'
      `;

      if (this.filters.academicYearId) {
        contractNumberConditions += ` AND contract_numbers_1.academic_year_id = :academicYearId`;
      }

      if (this.filters.semester) {
        contractNumberConditions += ` AND contract_numbers_1.semester::text = (:semester)::text`;
      }

      this.queryBuilder.leftJoin(
        'tbl_contract_numbers',
        'contract_numbers_1',
        contractNumberConditions,
      );
    }

    // Build educationalSystem object với hoặc không có contract number
    const educationalSystemObject = this.filters.withContractNumber
      ? `JSON_BUILD_OBJECT(
        'id', educational_system_1.id,
        'educationLevels', educational_system_1.education_levels,
        'tuitions', educational_system_1.tuitions,
        'countLecturer', educational_system_1.count_lecturer,
        'studentCategory', educational_system_1.student_category,
        'money', COALESCE(lecture_invitation_money_1.money, 0),
        'contractForm', educational_system_1.contract_form,
        'contractNumber', contract_numbers_1.contract_number,
        'liquidationNumber', contract_numbers_1.liquidation_number,
        'firstCharacter', contract_numbers_1.first_character,
        'lastCharacter', contract_numbers_1.last_character
      )`
      : `JSON_BUILD_OBJECT(
        'id', educational_system_1.id,
        'educationLevels', educational_system_1.education_levels,
        'tuitions', educational_system_1.tuitions,
        'countLecturer', educational_system_1.count_lecturer,
        'studentCategory', educational_system_1.student_category,
        'money', COALESCE(lecture_invitation_money_1.money, 0)
      )`;

    // Lấy tỷ lệ số tiết định mức từ settings JOIN với tbl_settings
    this.queryBuilder.leftJoin(
      'tbl_settings',
      'settings_1',
      `settings_1.key = '${SETTINGS_KEYS.STANDARD_HOURS_RATIO}'`,
    );

    this.queryBuilder.addSelect(
      `
    COALESCE(
      JSON_AGG(
        DISTINCT JSONB_BUILD_OBJECT(
          'id', first_visiting_standards.id,
          'className', first_visiting_standards.class_name,
          'standardHours', 
            CASE
              WHEN first_visiting_standards.second_visiting_lecturer_id IS NOT NULL THEN
                ROUND(
                  CAST(first_visiting_standards.standard_hours AS DECIMAL(10, 2)) * (
                    CAST(settings_1.value->>'numerator' AS DECIMAL(10, 2)) / (
                      CAST(settings_1.value->>'numerator' AS DECIMAL(10, 2)) +
                        CAST(settings_1.value->>'denominator' AS DECIMAL(10, 2))
                      )
                    )
                , 2)
              ELSE
                first_visiting_standards.standard_hours
            END,
          'semester', first_visiting_standards.semester,
          'startDate', first_visiting_standards.start_date,
          'endDate', first_visiting_standards.end_date,
          'academicYear', JSON_BUILD_OBJECT(
            'id', academic_year_1.id,
            'yearCode', academic_year_1.year_code
          ),
          'course', JSON_BUILD_OBJECT(
            'id', course_1.id,
            'courseCode', course_1.course_code,
            'courseName', course_1.course_name,
            'credits', course_1.credits
          ),
          'facultyDepartment', JSON_BUILD_OBJECT(
            'id', faculty_department_1.id,
            'name', faculty_department_1.name,
            'code', faculty_department_1.code
          ),
          'educationalSystem', ${educationalSystemObject}
        )
      ) FILTER (WHERE first_visiting_standards.id IS NOT NULL),
      '[]'
    )
  `,
      'firstVisitingStandards',
    );

    // Add groupBy
    this.queryBuilder
      .addGroupBy('lecture_invitation_money_1.id')
      .addGroupBy('settings_1.id');

    if (this.filters.withContractNumber) {
      this.queryBuilder.addGroupBy('contract_numbers_1.id');
    }
  }

  /**
   * Thêm second visiting standards với logic tính standardHours
   */
  private addSecondVisitingStandards(
    filterConditionsString: string,
    whereParams: Record<string, any>,
  ): void {
    this.queryBuilder.leftJoin(
      'visiting_lecturer.secondVisitingStandards',
      'second_visiting_standards',
      `1 = 1 ${this.prefixFilterConditions(filterConditionsString, 'second_visiting_standards')}`,
      whereParams,
    );

    this.queryBuilder
      .leftJoin(
        'second_visiting_standards.educationalSystem',
        'educational_system_2',
      )
      .leftJoin('second_visiting_standards.academicYear', 'academic_year_2')
      .leftJoin(
        'second_visiting_standards.facultyDepartment',
        'faculty_department_2',
      )
      .leftJoin('second_visiting_standards.course', 'course_2');

    // Join với lecture_invitation_money với logic ưu tiên professional_rank_id
    this.queryBuilder.leftJoin(
      'tbl_lecture_invitation_money',
      'lecture_invitation_money_2',
      `lecture_invitation_money_2.id = (
        SELECT id FROM (
          SELECT lim1.id, lim1.salary_coefficient_above, 1 as priority
          FROM tbl_lecture_invitation_money lim1
          WHERE lim1.educational_system_id = educational_system_2.id
            AND lim1.academic_credential_id = visiting_lecturer.academic_credential_id
            AND lim1.salary_coefficient_above <= visiting_lecturer.salary_coefficient
            AND lim1.professional_rank_id = visiting_lecturer.professional_rank_id
          
          UNION ALL
          
          SELECT lim2.id, lim2.salary_coefficient_above, 2 as priority
          FROM tbl_lecture_invitation_money lim2
          WHERE lim2.educational_system_id = educational_system_2.id
            AND lim2.academic_credential_id = visiting_lecturer.academic_credential_id
            AND lim2.salary_coefficient_above <= visiting_lecturer.salary_coefficient
            AND NOT EXISTS (
              SELECT 1
              FROM tbl_lecture_invitation_money lim_check
              WHERE lim_check.educational_system_id = educational_system_2.id
                AND lim_check.academic_credential_id = visiting_lecturer.academic_credential_id
                AND lim_check.salary_coefficient_above <= visiting_lecturer.salary_coefficient
                AND lim_check.professional_rank_id = visiting_lecturer.professional_rank_id
            )
        ) combined
        ORDER BY priority ASC, salary_coefficient_above DESC
        LIMIT 1
      )`,
    );

    // Join với contract_numbers nếu withContractNumber = true
    if (this.filters.withContractNumber) {
      let contractNumberConditions = `
      contract_numbers_2.visiting_lecturer_id = visiting_lecturer.id
      AND contract_numbers_2.educational_system_id = educational_system_2.id
      AND contract_numbers_2.type = '${ContractNumberType.INVITATION}'
    `;

      if (this.filters.academicYearId) {
        contractNumberConditions += ` AND contract_numbers_2.academic_year_id = :academicYearId`;
      }

      if (this.filters.semester) {
        contractNumberConditions += ` AND contract_numbers_2.semester::text = (:semester)::text`;
      }

      this.queryBuilder.leftJoin(
        'tbl_contract_numbers',
        'contract_numbers_2',
        contractNumberConditions,
      );
    }

    // Build educationalSystem object với hoặc không có contract number
    const educationalSystemObject = this.filters.withContractNumber
      ? `JSON_BUILD_OBJECT(
        'id', educational_system_2.id,
        'educationLevels', educational_system_2.education_levels,
        'tuitions', educational_system_2.tuitions,
        'countLecturer', educational_system_2.count_lecturer,
        'studentCategory', educational_system_2.student_category,
        'money', COALESCE(lecture_invitation_money_2.money, 0),
        'contractForm', educational_system_2.contract_form,
        'contractNumber', contract_numbers_2.contract_number,
        'liquidationNumber', contract_numbers_2.liquidation_number,
        'firstCharacter', contract_numbers_2.first_character,
        'lastCharacter', contract_numbers_2.last_character
      )`
      : `JSON_BUILD_OBJECT(
        'id', educational_system_2.id,
        'educationLevels', educational_system_2.education_levels,
        'tuitions', educational_system_2.tuitions,
        'countLecturer', educational_system_2.count_lecturer,
        'studentCategory', educational_system_2.student_category,
        'money', COALESCE(lecture_invitation_money_2.money, 0)
      )`;

    // Lấy tỷ lệ số tiết định mức từ settings JOIN với tbl_settings
    this.queryBuilder.leftJoin(
      'tbl_settings',
      'settings_2',
      `settings_2.key = '${SETTINGS_KEYS.STANDARD_HOURS_RATIO}'`,
    );

    // Logic tính standardHours: giảng viên 2 luôn tính 30% (100% - 70%)
    this.queryBuilder.addSelect(
      `
        COALESCE(
          JSON_AGG(
            DISTINCT JSONB_BUILD_OBJECT(
              'id', second_visiting_standards.id,
              'className', second_visiting_standards.class_name,
              'standardHours', 
                CAST(second_visiting_standards.standard_hours AS DECIMAL(10, 2)) - 
                ROUND(
                  CAST(second_visiting_standards.standard_hours AS DECIMAL(10, 2)) * (
                    CAST(settings_2.value->>'numerator' AS DECIMAL(10, 2)) / (
                      CAST(settings_2.value->>'numerator' AS DECIMAL(10, 2)) +
                        CAST(settings_2.value->>'denominator' AS DECIMAL(10, 2))
                      )
                    )
                , 2),
              'semester', second_visiting_standards.semester,
              'startDate', second_visiting_standards.start_date,
              'endDate', second_visiting_standards.end_date,
              'academicYear', JSON_BUILD_OBJECT(
                'id', academic_year_2.id,
                'yearCode', academic_year_2.year_code
              ),
              'course', JSON_BUILD_OBJECT(
                'id', course_2.id,
                'courseCode', course_2.course_code,
                'courseName', course_2.course_name,
                'credits', course_2.credits
              ),
              'facultyDepartment', JSON_BUILD_OBJECT(
                'id', faculty_department_2.id,
                'name', faculty_department_2.name,
                'code', faculty_department_2.code
              ),
              'educationalSystem', ${educationalSystemObject}
            )
          ) FILTER (WHERE second_visiting_standards.id IS NOT NULL),
          '[]'
        )
      `,
      'secondVisitingStandards',
    );

    // Add groupBy
    this.queryBuilder
      .addGroupBy('lecture_invitation_money_2.id')
      .addGroupBy('settings_2.id');

    if (this.filters.withContractNumber) {
      this.queryBuilder.addGroupBy('contract_numbers_2.id');
    }
  }

  /**
   * Join với first và second visiting projects
   */
  withProjects(): this {
    const { filterConditions, whereParams } = this.getFilterWhereClause({
      academicYearId: this.filters.academicYearId,
      projectBatch: this.filters.projectBatch,
      educationalSystemId: this.filters.educationalSystemId,
      isPublished: this.filters.isPublished,
      isApproved: this.filters.isApproved,
    });

    const filterConditionsString =
      filterConditions.length > 0
        ? `AND ${filterConditions.join(' AND ')}`
        : '';

    // First Visiting Projects
    this.addFirstVisitingProjects(filterConditionsString, whereParams);

    // Second Visiting Projects
    this.addSecondVisitingProjects(filterConditionsString, whereParams);

    this.applyGroupBy();

    return this;
  }

  /**
   * Thêm first visiting projects với logic tính standardHours
   */
  private addFirstVisitingProjects(
    filterConditionsString: string,
    whereParams: Record<string, any>,
  ): void {
    this.queryBuilder.leftJoin(
      'visiting_lecturer.firstVisitingProjects',
      'first_visiting_projects',
      `1 = 1 ${this.prefixFilterConditions(filterConditionsString, 'first_visiting_projects')}`,
      whereParams,
    );

    this.queryBuilder
      .leftJoin(
        'first_visiting_projects.educationalSystem',
        'educational_system_p1',
      )
      .leftJoin('first_visiting_projects.academicYear', 'academic_year_p1')
      .leftJoin(
        'first_visiting_projects.facultyDepartment',
        'faculty_department_p1',
      );

    // Join với project_lecturer_hours
    this.queryBuilder.leftJoin(
      'tbl_project_lecturer_hours',
      'project_lecturer_hours_p1',
      `project_lecturer_hours_p1.educational_system_id = educational_system_p1.id`,
    );

    // Join với lecture_invitation_money với logic ưu tiên professional_rank_id
    this.queryBuilder.leftJoin(
      'tbl_lecture_invitation_money',
      'lecture_invitation_money_p1',
      `lecture_invitation_money_p1.id = (
        SELECT id FROM (
          SELECT lim1.id, lim1.salary_coefficient_above, 1 as priority
          FROM tbl_lecture_invitation_money lim1
          WHERE lim1.educational_system_id = educational_system_p1.id
            AND lim1.salary_coefficient_above <= visiting_lecturer.salary_coefficient
            AND lim1.professional_rank_id = visiting_lecturer.professional_rank_id
          
          UNION ALL
          
          SELECT lim2.id, lim2.salary_coefficient_above, 2 as priority
          FROM tbl_lecture_invitation_money lim2
          WHERE lim2.educational_system_id = educational_system_p1.id
            AND lim2.salary_coefficient_above <= visiting_lecturer.salary_coefficient
            AND NOT EXISTS (
              SELECT 1
              FROM tbl_lecture_invitation_money lim_check
              WHERE lim_check.educational_system_id = educational_system_p1.id
                AND lim_check.salary_coefficient_above <= visiting_lecturer.salary_coefficient
                AND lim_check.professional_rank_id = visiting_lecturer.professional_rank_id
            )
        ) combined
        ORDER BY priority ASC, salary_coefficient_above DESC
        LIMIT 1
      )`,
    );

    // Join với contract_numbers nếu withContractNumber = true
    if (this.filters.withContractNumber) {
      let contractNumberConditions = `
      contract_numbers_p1.visiting_lecturer_id = visiting_lecturer.id
      AND contract_numbers_p1.educational_system_id = educational_system_p1.id
      AND contract_numbers_p1.type = '${ContractNumberType.PROJECT}'
    `;

      if (this.filters.academicYearId) {
        contractNumberConditions += ` AND contract_numbers_p1.academic_year_id = :academicYearId`;
      }

      if (this.filters.projectBatch) {
        contractNumberConditions += ` AND contract_numbers_p1.project_batch = :projectBatch`;
      }

      this.queryBuilder.leftJoin(
        'tbl_contract_numbers',
        'contract_numbers_p1',
        contractNumberConditions,
      );
    }

    // Build educationalSystem object với hoặc không có contract number
    const educationalSystemObject = this.filters.withContractNumber
      ? `JSON_BUILD_OBJECT(
        'id', educational_system_p1.id,
        'educationLevels', educational_system_p1.education_levels,
        'tuitions', educational_system_p1.tuitions,
        'countLecturer', educational_system_p1.count_lecturer,
        'studentCategory', educational_system_p1.student_category,
        'money', COALESCE(lecture_invitation_money_p1.money, 0),
        'contractForm', educational_system_p1.contract_form,
        'contractNumber', contract_numbers_p1.contract_number,
        'liquidationNumber', contract_numbers_p1.liquidation_number,
        'firstCharacter', contract_numbers_p1.first_character,
        'lastCharacter', contract_numbers_p1.last_character
      )`
      : `JSON_BUILD_OBJECT(
        'id', educational_system_p1.id,
        'educationLevels', educational_system_p1.education_levels,
        'tuitions', educational_system_p1.tuitions,
        'countLecturer', educational_system_p1.count_lecturer,
        'studentCategory', educational_system_p1.student_category,
        'money', COALESCE(lecture_invitation_money_p1.money, 0)
      )`;

    // Logic tính standardHours dựa trên settings:
    // - Nếu có second lecturer: lấy firstVisitingLecturer từ settings
    // - Nếu không có second lecturer: lấy total từ settings
    this.queryBuilder.addSelect(
      `
    COALESCE(
      JSON_AGG(
        DISTINCT JSONB_BUILD_OBJECT(
          'id', first_visiting_projects.id,
          'topicName', first_visiting_projects.topic_name,
          'studentName', first_visiting_projects.student_name,
          'studentCode', first_visiting_projects.student_code,
          'startDate', first_visiting_projects.start_date,
          'endDate', first_visiting_projects.end_date,
          'standardHours', 
            CASE
              WHEN first_visiting_projects.second_visiting_lecturer_id IS NOT NULL 
                    OR first_visiting_projects.second_lecturer_id IS NOT NULL THEN
                project_lecturer_hours_p1.first_lecturer_hours
              ELSE
                project_lecturer_hours_p1.first_lecturer_hours + project_lecturer_hours_p1.second_lecturer_hours
            END,
          'projectBatch', first_visiting_projects.project_batch,
          'academicYear', JSON_BUILD_OBJECT(
            'id', academic_year_p1.id,
            'yearCode', academic_year_p1.year_code
          ),
          'facultyDepartment', JSON_BUILD_OBJECT(
            'id', faculty_department_p1.id,
            'name', faculty_department_p1.name,
            'code', faculty_department_p1.code
          ),
          'educationalSystem', ${educationalSystemObject}
        )
      ) FILTER (WHERE first_visiting_projects.id IS NOT NULL),
      '[]'
    )
  `,
      'firstVisitingProjects',
    );

    // Add groupBy
    this.queryBuilder
      .addGroupBy('project_lecturer_hours_p1.id')
      .addGroupBy('lecture_invitation_money_p1.id');

    if (this.filters.withContractNumber) {
      this.queryBuilder.addGroupBy('contract_numbers_p1.id');
    }
  }

  /**
   * Thêm second visiting projects với logic tính standardHours
   */
  private addSecondVisitingProjects(
    filterConditionsString: string,
    whereParams: Record<string, any>,
  ): void {
    this.queryBuilder.leftJoin(
      'visiting_lecturer.secondVisitingProjects',
      'second_visiting_projects',
      `1 = 1 ${this.prefixFilterConditions(filterConditionsString, 'second_visiting_projects')}`,
      whereParams,
    );

    this.queryBuilder
      .leftJoin(
        'second_visiting_projects.educationalSystem',
        'educational_system_p2',
      )
      .leftJoin('second_visiting_projects.academicYear', 'academic_year_p2')
      .leftJoin(
        'second_visiting_projects.facultyDepartment',
        'faculty_department_p2',
      );

    // Join với project_lecturer_hours
    this.queryBuilder.leftJoin(
      'tbl_project_lecturer_hours',
      'project_lecturer_hours_p2',
      `project_lecturer_hours_p2.educational_system_id = educational_system_p2.id`,
    );

    // Join với lecture_invitation_money với logic ưu tiên professional_rank_id
    this.queryBuilder.leftJoin(
      'tbl_lecture_invitation_money',
      'lecture_invitation_money_p2',
      `lecture_invitation_money_p2.id = (
        SELECT id FROM (
          SELECT lim1.id, lim1.salary_coefficient_above, 1 as priority
          FROM tbl_lecture_invitation_money lim1
          WHERE lim1.educational_system_id = educational_system_p2.id
            AND lim1.salary_coefficient_above <= visiting_lecturer.salary_coefficient
            AND lim1.professional_rank_id = visiting_lecturer.professional_rank_id
          
          UNION ALL
          
          SELECT lim2.id, lim2.salary_coefficient_above, 2 as priority
          FROM tbl_lecture_invitation_money lim2
          WHERE lim2.educational_system_id = educational_system_p2.id
            AND lim2.salary_coefficient_above <= visiting_lecturer.salary_coefficient
            AND NOT EXISTS (
              SELECT 1
              FROM tbl_lecture_invitation_money lim_check
              WHERE lim_check.educational_system_id = educational_system_p2.id
                AND lim_check.salary_coefficient_above <= visiting_lecturer.salary_coefficient
                AND lim_check.professional_rank_id = visiting_lecturer.professional_rank_id
            )
        ) combined
        ORDER BY priority ASC, salary_coefficient_above DESC
        LIMIT 1
      )`,
    );

    // Join với contract_numbers nếu withContractNumber = true
    if (this.filters.withContractNumber) {
      let contractNumberConditions = `
      contract_numbers_p2.visiting_lecturer_id = visiting_lecturer.id
      AND contract_numbers_p2.educational_system_id = educational_system_p2.id
      AND contract_numbers_p2.type = '${ContractNumberType.PROJECT}'
    `;

      if (this.filters.academicYearId) {
        contractNumberConditions += ` AND contract_numbers_p2.academic_year_id = :academicYearId`;
      }

      if (this.filters.projectBatch) {
        contractNumberConditions += ` AND contract_numbers_p2.project_batch = :projectBatch`;
      }

      this.queryBuilder.leftJoin(
        'tbl_contract_numbers',
        'contract_numbers_p2',
        contractNumberConditions,
      );
    }

    // Build educationalSystem object với hoặc không có contract number
    const educationalSystemObject = this.filters.withContractNumber
      ? `JSON_BUILD_OBJECT(
        'id', educational_system_p2.id,
        'educationLevels', educational_system_p2.education_levels,
        'countLecturer', educational_system_p2.count_lecturer,
        'studentCategory', educational_system_p2.student_category,
        'tuitions', educational_system_p2.tuitions,
        'money', COALESCE(lecture_invitation_money_p2.money, 0),
        'contractForm', educational_system_p2.contract_form,
        'contractNumber', contract_numbers_p2.contract_number,
        'liquidationNumber', contract_numbers_p2.liquidation_number,
        'firstCharacter', contract_numbers_p2.first_character,
        'lastCharacter', contract_numbers_p2.last_character
      )`
      : `JSON_BUILD_OBJECT(
        'id', educational_system_p2.id,
        'educationLevels', educational_system_p2.education_levels,
        'countLecturer', educational_system_p2.count_lecturer,
        'studentCategory', educational_system_p2.student_category,
        'tuitions', educational_system_p2.tuitions,
        'money', COALESCE(lecture_invitation_money_p2.money, 0)
      )`;

    // Logic tính standardHours dựa trên settings:
    // - Nếu có second lecturer: lấy firstVisitingLecturer từ settings
    // - Nếu không có second lecturer: lấy total từ settings
    this.queryBuilder.addSelect(
      `
    COALESCE(
      JSON_AGG(
        DISTINCT JSONB_BUILD_OBJECT(
          'id', second_visiting_projects.id,
          'topicName', second_visiting_projects.topic_name,
          'studentName', second_visiting_projects.student_name,
          'studentCode', second_visiting_projects.student_code,
          'startDate', second_visiting_projects.start_date,
          'endDate', second_visiting_projects.end_date,
          'standardHours', project_lecturer_hours_p2.second_lecturer_hours,
          'projectBatch', second_visiting_projects.project_batch,
          'academicYear', JSON_BUILD_OBJECT(
            'id', academic_year_p2.id,
            'yearCode', academic_year_p2.year_code
          ),
          'facultyDepartment', JSON_BUILD_OBJECT(
            'id', faculty_department_p2.id,
            'name', faculty_department_p2.name,
            'code', faculty_department_p2.code
          ),
          'educationalSystem', ${educationalSystemObject}
        )
      ) FILTER (WHERE second_visiting_projects.id IS NOT NULL),
      '[]'
    )
  `,
      'secondVisitingProjects',
    );

    // Add groupBy
    this.queryBuilder
      .addGroupBy('project_lecturer_hours_p2.id')
      .addGroupBy('lecture_invitation_money_p2.id');

    if (this.filters.withContractNumber) {
      this.queryBuilder.addGroupBy('contract_numbers_p2.id');
    }
  }

  /**
   * Thêm tổng số tiết chuẩn
   */
  withTotalStandardHours(): this {
    const { filterConditions, whereParams } = this.getFilterWhereClause({
      academicYearId: this.filters.academicYearId,
      semester: this.filters.semester,
      educationalSystemId: this.filters.educationalSystemId,
      isStandardPublished: this.filters.isStandardPublished,
      isApproved: this.filters.isApproved,
    });

    const filterConditionsString =
      filterConditions.length > 0
        ? `AND ${filterConditions.join(' AND ')}`
        : '';

    const totalStandardHoursSubquery = `(
      ROUND(
        COALESCE((
          SELECT SUM(
            CASE
              WHEN vs1.second_visiting_lecturer_id IS NOT NULL THEN
                ROUND(
                  CAST(vs1.standard_hours AS DECIMAL(10, 2)) * (
                    CAST(settings_1.value->>'numerator' AS DECIMAL(10, 2)) / (
                      CAST(settings_1.value->>'numerator' AS DECIMAL(10, 2)) +
                        CAST(settings_1.value->>'denominator' AS DECIMAL(10, 2))
                      )
                    )
                , 2)
              ELSE
                CAST(vs1.standard_hours AS DECIMAL(10, 2))
            END
          )
          FROM tbl_standards vs1
          LEFT JOIN tbl_settings settings_1 ON settings_1.key = '${SETTINGS_KEYS.STANDARD_HOURS_RATIO}'
          WHERE vs1.first_visiting_lecturer_id = visiting_lecturer.id
          ${this.prefixFilterConditions(filterConditionsString, 'vs1')}
        ), 0) +
        COALESCE((
          SELECT SUM(
            CAST(vs2.standard_hours AS DECIMAL(10, 2)) - 
            ROUND(
              CAST(vs2.standard_hours AS DECIMAL(10, 2)) * (
                CAST(settings_2.value->>'numerator' AS DECIMAL(10, 2)) / (
                  CAST(settings_2.value->>'numerator' AS DECIMAL(10, 2)) +
                    CAST(settings_2.value->>'denominator' AS DECIMAL(10, 2))
                  )
                )
            , 2)
          )
          FROM tbl_standards vs2
          LEFT JOIN tbl_settings settings_2 ON settings_2.key = '${SETTINGS_KEYS.STANDARD_HOURS_RATIO}'
          WHERE vs2.second_visiting_lecturer_id = visiting_lecturer.id
          ${this.prefixFilterConditions(filterConditionsString, 'vs2')}
        ), 0)
      , 2)
    )`;

    this.queryBuilder
      .addSelect(totalStandardHoursSubquery, 'totalStandardHours')
      .setParameters(whereParams);

    return this;
  }

  /**
   * Thêm tổng số tiết chuẩn cho projects
   */
  withTotalProjectHours(): this {
    const { filterConditions, whereParams } = this.getFilterWhereClause({
      academicYearId: this.filters.academicYearId,
      projectBatch: this.filters.projectBatch,
      educationalSystemId: this.filters.educationalSystemId,
      isPublished: this.filters.isPublished,
      isApproved: this.filters.isApproved,
    });

    const filterConditionsString =
      filterConditions.length > 0
        ? `AND ${filterConditions.join(' AND ')}`
        : '';

    const totalProjectHoursSubquery = `(
      ROUND(
        COALESCE((
          SELECT SUM(
            CASE
              WHEN p1.second_visiting_lecturer_id IS NOT NULL 
                    OR p1.second_lecturer_id IS NOT NULL THEN
                COALESCE(plh.first_lecturer_hours, 0)
              ELSE
                COALESCE(plh.first_lecturer_hours, 0) + COALESCE(plh.second_lecturer_hours, 0)
            END
          )
          FROM tbl_projects p1
          LEFT JOIN tbl_educational_systems es1 ON p1.educational_system_id = es1.id
          LEFT JOIN tbl_project_lecturer_hours plh ON plh.educational_system_id = es1.id
          WHERE p1.first_visiting_lecturer_id = visiting_lecturer.id
          ${this.prefixFilterConditions(filterConditionsString, 'p1')}
        ), 0) +
        COALESCE((
          SELECT SUM(COALESCE(plh2.second_lecturer_hours, 0))
          FROM tbl_projects p2
          LEFT JOIN tbl_educational_systems es2 ON p2.educational_system_id = es2.id
          LEFT JOIN tbl_project_lecturer_hours plh2 ON plh2.educational_system_id = es2.id
          WHERE p2.second_visiting_lecturer_id = visiting_lecturer.id
          ${this.prefixFilterConditions(filterConditionsString, 'p2')}
        ), 0)
      , 2)
    )`;

    this.queryBuilder
      .addSelect(totalProjectHoursSubquery, 'totalProjectHours')
      .setParameters(whereParams);

    return this;
  }

  /**
   * Thêm tổng số tiết chuẩn trong năm (bao gồm cả projects)
   */
  withTotalStandardHoursInYear(): this {
    if (!this.filters.academicYearId) {
      throw new Error(
        'academicYearId is required for withTotalStandardHoursInYear',
      );
    }

    const { filterConditions, whereParams } = this.getFilterWhereClause({
      academicYearId: this.filters.academicYearId,
      isApproved: this.filters.isApproved,
    });

    const filterConditionsString =
      filterConditions.length > 0
        ? `AND ${filterConditions.join(' AND ')}`
        : '';

    const totalStandardHoursInYearSubquery = `(
        ROUND(
          COALESCE((
            SELECT SUM(
              CASE
                WHEN vs1.second_lecturer_id IS NOT NULL OR vs1.second_visiting_lecturer_id IS NOT NULL THEN
                  ROUND(
                    CAST(vs1.standard_hours AS DECIMAL(10, 2)) * (
                      CAST(settings_1.value->>'numerator' AS DECIMAL(10, 2)) / (
                        CAST(settings_1.value->>'numerator' AS DECIMAL(10, 2)) +
                          CAST(settings_1.value->>'denominator' AS DECIMAL(10, 2))
                        )
                      )
                  , 2)
                ELSE
                  CAST(vs1.standard_hours AS DECIMAL(10, 2))
              END
            )
            FROM tbl_standards vs1
            LEFT JOIN tbl_settings settings_1 ON settings_1.key = '${SETTINGS_KEYS.STANDARD_HOURS_RATIO}'
            WHERE vs1.first_visiting_lecturer_id = visiting_lecturer.id
            ${this.filters.isStandardPublished !== undefined ? `AND vs1.is_official_standard = ${this.filters.isStandardPublished}` : ''}
            ${this.prefixFilterConditions(filterConditionsString, 'vs1')}
          ), 0) +
          COALESCE((
            SELECT SUM(
              CAST(vs2.standard_hours AS DECIMAL(10, 2)) - 
              ROUND(
                CAST(vs2.standard_hours AS DECIMAL(10, 2)) * (
                  CAST(settings_2.value->>'numerator' AS DECIMAL(10, 2)) / (
                    CAST(settings_2.value->>'numerator' AS DECIMAL(10, 2)) +
                      CAST(settings_2.value->>'denominator' AS DECIMAL(10, 2))
                    )
                  )
              , 2)
            )
            FROM tbl_standards vs2
            LEFT JOIN tbl_settings settings_2 ON settings_2.key = '${SETTINGS_KEYS.STANDARD_HOURS_RATIO}'
            WHERE vs2.second_visiting_lecturer_id = visiting_lecturer.id
            ${this.filters.isStandardPublished !== undefined ? `AND vs2.is_official_standard = ${this.filters.isStandardPublished}` : ''}
            ${this.prefixFilterConditions(filterConditionsString, 'vs2')}
          ), 0) +
          COALESCE((
            SELECT SUM(
              CASE 
                WHEN p1.second_lecturer_id IS NOT NULL OR p1.second_visiting_lecturer_id IS NOT NULL THEN 
                  COALESCE(plh.first_lecturer_hours, 0)
                ELSE 
                  COALESCE(plh.first_lecturer_hours, 0) + COALESCE(plh.second_lecturer_hours, 0)
              END
            )
            FROM tbl_projects p1
            LEFT JOIN tbl_educational_systems es1 ON p1.educational_system_id = es1.id
            LEFT JOIN tbl_project_lecturer_hours plh ON plh.educational_system_id = es1.id
            WHERE p1.first_visiting_lecturer_id = visiting_lecturer.id
            ${this.filters.isPublished !== undefined ? `AND p1.is_published = ${this.filters.isPublished}` : ''}
            ${this.prefixFilterConditions(filterConditionsString, 'p1')}
          ), 0) +
          COALESCE((
            SELECT SUM(COALESCE(plh2.second_lecturer_hours, 0))
            FROM tbl_projects p2
            LEFT JOIN tbl_educational_systems es2 ON p2.educational_system_id = es2.id
            LEFT JOIN tbl_project_lecturer_hours plh2 ON plh2.educational_system_id = es2.id
            WHERE p2.second_visiting_lecturer_id = visiting_lecturer.id
            ${this.filters.isPublished !== undefined ? `AND p2.is_published = ${this.filters.isPublished}` : ''}
            ${this.prefixFilterConditions(filterConditionsString, 'p2')}
          ), 0)
        , 2)
      )`;

    this.queryBuilder
      .addSelect(totalStandardHoursInYearSubquery, 'totalStandardHoursInYear')
      .setParameters(whereParams);

    this.queryBuilder.orderBy('"totalStandardHoursInYear"', 'DESC');

    return this;
  }

  /**
   * Thêm ngày bắt đầu và kết thúc của standards
   */
  withStartEndDate(): this {
    if (
      !this.filters.academicYearId ||
      !this.filters.educationalSystemId ||
      !this.filters.semester
    ) {
      throw new Error(
        'academicYearId and educationalSystemId and semester are required for withStartEndDate',
      );
    }

    const { filterConditions, whereParams } = this.getFilterWhereClause({
      academicYearId: this.filters.academicYearId,
      educationalSystemId: this.filters.educationalSystemId,
      semester: this.filters.semester,
      isStandardPublished: this.filters.isStandardPublished,
      isApproved: this.filters.isApproved,
    });

    const filterConditionsString =
      filterConditions.length > 0
        ? `AND ${filterConditions.join(' AND ')}`
        : '';

    const minStartDateSubquery = `(
      SELECT MIN(vs_start.start_date)
      FROM tbl_standards vs_start
      WHERE 
        (vs_start.first_visiting_lecturer_id = visiting_lecturer.id 
          OR vs_start.second_visiting_lecturer_id = visiting_lecturer.id)
        ${this.prefixFilterConditions(filterConditionsString, 'vs_start')}
    )`;

    const maxEndDateSubquery = `(
      SELECT MAX(vs_end.end_date) + INTERVAL '1 day'
      FROM tbl_standards vs_end
      WHERE 
        (vs_end.first_visiting_lecturer_id = visiting_lecturer.id 
          OR vs_end.second_visiting_lecturer_id = visiting_lecturer.id)
        ${this.prefixFilterConditions(filterConditionsString, 'vs_end')}
    )`;

    this.queryBuilder
      .addSelect(minStartDateSubquery, 'startDate')
      .addSelect(maxEndDateSubquery, 'endDate')
      .setParameters(whereParams);

    return this;
  }

  /**
   * Thêm ngày bắt đầu và kết thúc của projects
   */
  withProjectStartEndDate(): this {
    if (
      !this.filters.academicYearId ||
      !this.filters.educationalSystemId ||
      !this.filters.projectBatch
    ) {
      throw new Error(
        'academicYearId and educationalSystemId and projectBatch are required for withProjectStartEndDate',
      );
    }

    const { filterConditions, whereParams } = this.getFilterWhereClause({
      academicYearId: this.filters.academicYearId,
      educationalSystemId: this.filters.educationalSystemId,
      projectBatch: this.filters.projectBatch,
      isPublished: this.filters.isPublished,
      isApproved: this.filters.isApproved,
    });

    const filterConditionsString =
      filterConditions.length > 0
        ? `AND ${filterConditions.join(' AND ')}`
        : '';

    const minStartDateSubquery = `(
      SELECT MIN(p_start.start_date)
      FROM tbl_projects p_start
      WHERE 
        (p_start.first_visiting_lecturer_id = visiting_lecturer.id 
          OR p_start.second_visiting_lecturer_id = visiting_lecturer.id)
        ${this.prefixFilterConditions(filterConditionsString, 'p_start')}
    )`;

    const maxEndDateSubquery = `(
      SELECT MAX(p_end.end_date) + INTERVAL '1 day'
      FROM tbl_projects p_end
      WHERE 
        (p_end.first_visiting_lecturer_id = visiting_lecturer.id 
          OR p_end.second_visiting_lecturer_id = visiting_lecturer.id)
        ${this.prefixFilterConditions(filterConditionsString, 'p_end')}
    )`;

    this.queryBuilder
      .addSelect(minStartDateSubquery, 'startDate')
      .addSelect(maxEndDateSubquery, 'endDate')
      .setParameters(whereParams);

    return this;
  }

  /**
   * Thêm điều kiện lọc ra những giảng viên mời nào có tất cả các firstVisitingStandards và secondVisitingStandards đều có traning_approved = true
   */
  withAllTrainingApprovedStandards(): this {
    const { filterConditions, whereParams } = this.getFilterWhereClause({
      academicYearId: this.filters.academicYearId,
      semester: this.filters.semester,
      educationalSystemId: this.filters.educationalSystemId,
      isStandardPublished: this.filters.isStandardPublished,
      isApproved: this.filters.isApproved,
    });

    const filterConditionsString =
      filterConditions.length > 0
        ? `AND ${filterConditions.join(' AND ')}`
        : '';

    this.queryBuilder.andWhere(
      `(NOT EXISTS (
        SELECT 1 FROM tbl_standards vs1
        WHERE vs1.first_visiting_lecturer_id = visiting_lecturer.id
        AND vs1.training_approved = FALSE
        ${this.prefixFilterConditions(filterConditionsString, 'vs1')}
      ))`,
      whereParams,
    );

    this.queryBuilder.andWhere(
      `(NOT EXISTS (
        SELECT 1 FROM tbl_standards vs2
        WHERE vs2.second_visiting_lecturer_id = visiting_lecturer.id
        AND vs2.training_approved = FALSE
        ${this.prefixFilterConditions(filterConditionsString, 'vs2')}
      ))`,
      whereParams,
    );

    return this;
  }

  /**
   * Thêm điều kiện lọc ra những giảng viên mời nào có tất cả các projects đều có training_approved = true
   */
  withAllTrainingApprovedProjects(): this {
    const { filterConditions, whereParams } = this.getFilterWhereClause({
      academicYearId: this.filters.academicYearId,
      projectBatch: this.filters.projectBatch,
      educationalSystemId: this.filters.educationalSystemId,
      isPublished: this.filters.isPublished,
      isApproved: this.filters.isApproved,
    });

    const filterConditionsString =
      filterConditions.length > 0
        ? `AND ${filterConditions.join(' AND ')}`
        : '';

    this.queryBuilder.andWhere(
      `(NOT EXISTS (
        SELECT 1 FROM tbl_projects p1
        WHERE p1.first_visiting_lecturer_id = visiting_lecturer.id
        AND p1.training_approved = FALSE
        ${this.prefixFilterConditions(filterConditionsString, 'p1')}
      ))`,
      whereParams,
    );

    this.queryBuilder.andWhere(
      `(NOT EXISTS (
        SELECT 1 FROM tbl_projects p2
        WHERE p2.second_visiting_lecturer_id = visiting_lecturer.id
        AND p2.training_approved = FALSE
        ${this.prefixFilterConditions(filterConditionsString, 'p2')}
      ))`,
      whereParams,
    );

    return this;
  }

  /**
   * Thêm điều kiện lọc ra những giảng viên mời nào có tất cả các firstVisitingStandards và secondVisitingStandards đều có traning_approved = true
   */
  withAllOfficeApprovedStandards(): this {
    const { filterConditions, whereParams } = this.getFilterWhereClause({
      academicYearId: this.filters.academicYearId,
      semester: this.filters.semester,
      educationalSystemId: this.filters.educationalSystemId,
      isApproved: this.filters.isApproved,
      isStandardPublished: this.filters.isStandardPublished,
    });

    const filterConditionsString =
      filterConditions.length > 0
        ? `AND ${filterConditions.join(' AND ')}`
        : '';

    this.queryBuilder.andWhere(
      `(NOT EXISTS (
        SELECT 1 FROM tbl_standards vs1
        WHERE vs1.first_visiting_lecturer_id = visiting_lecturer.id
        AND vs1.office_approved = FALSE
        ${this.prefixFilterConditions(filterConditionsString, 'vs1')}
      ))`,
      whereParams,
    );

    this.queryBuilder.andWhere(
      `(NOT EXISTS (
        SELECT 1 FROM tbl_standards vs2
        WHERE vs2.second_visiting_lecturer_id = visiting_lecturer.id
        AND vs2.office_approved = FALSE
        ${this.prefixFilterConditions(filterConditionsString, 'vs2')}
      ))`,
      whereParams,
    );

    return this;
  }

  /**
   * Thêm điều kiện lọc ra những giảng viên mời nào có tất cả các projects đều có training_approved = true
   */
  withAllOfficeApprovedProjects(): this {
    const { filterConditions, whereParams } = this.getFilterWhereClause({
      academicYearId: this.filters.academicYearId,
      projectBatch: this.filters.projectBatch,
      educationalSystemId: this.filters.educationalSystemId,
      isPublished: this.filters.isPublished,
      isApproved: this.filters.isApproved,
    });

    const filterConditionsString =
      filterConditions.length > 0
        ? `AND ${filterConditions.join(' AND ')}`
        : '';

    this.queryBuilder.andWhere(
      `(NOT EXISTS (
        SELECT 1 FROM tbl_projects p1
        WHERE p1.first_visiting_lecturer_id = visiting_lecturer.id
        AND p1.office_approved = FALSE
        ${this.prefixFilterConditions(filterConditionsString, 'p1')}
      ))`,
      whereParams,
    );

    this.queryBuilder.andWhere(
      `(NOT EXISTS (
        SELECT 1 FROM tbl_projects p2
        WHERE p2.second_visiting_lecturer_id = visiting_lecturer.id
        AND p2.office_approved = FALSE
        ${this.prefixFilterConditions(filterConditionsString, 'p2')}
      ))`,
      whereParams,
    );

    return this;
  }

  /**
   * Apply group by mặc định
   */
  private applyGroupBy(): void {
    this.queryBuilder
      .groupBy('visiting_lecturer.id')
      .addGroupBy('faculty_department.id')
      .addGroupBy('academic_credential.id')
      .addGroupBy('academic_year_filter.id')
      .addGroupBy('professional_rank.id');
  }

  /**
   * Tạo filter where clause
   */
  private getFilterWhereClause(filters?: {
    academicYearId?: string;
    isVisitingLecturerApproved?: boolean;
    semester?: KyHoc;
    educationalSystemId?: string;
    facultyDepartmentId?: string | string[];
    visitingLecturerId?: string;
    projectBatch?: number;
    isMilitary?: boolean;
    isRetired?: boolean;
    isPublished?: boolean;
    isStandardPublished?: boolean;
    isApproved?: boolean;
  }): FilterResult {
    const filterConditions: string[] = [];
    const whereParams: Record<string, any> = {};

    if (filters?.academicYearId) {
      filterConditions.push(`academic_year_id = :academicYearId`);
      whereParams.academicYearId = filters.academicYearId;
    }
    if (filters?.semester) {
      filterConditions.push(`semester = :semester`);
      whereParams.semester = filters.semester;
    }
    if (filters?.educationalSystemId) {
      filterConditions.push(`educational_system_id = :educationalSystemId`);
      whereParams.educationalSystemId = filters.educationalSystemId;
    }
    if (filters?.facultyDepartmentId) {
      filterConditions.push(
        `faculty_department_id IN (:...facultyDepartmentIds)`,
      );
      whereParams.facultyDepartmentIds = Array.isArray(
        filters.facultyDepartmentId,
      )
        ? filters.facultyDepartmentId
        : [filters.facultyDepartmentId];
    }
    if (filters?.visitingLecturerId) {
      filterConditions.push(`id = :visitingLecturerId`);
      whereParams.visitingLecturerId = filters.visitingLecturerId;
    }
    if (filters?.projectBatch) {
      filterConditions.push(`project_batch = :projectBatch`);
      whereParams.projectBatch = filters.projectBatch;
    }
    if (filters?.isMilitary !== undefined) {
      filterConditions.push(`is_military = :isMilitary`);
      whereParams.isMilitary = filters.isMilitary;
    }
    if (filters?.isRetired !== undefined) {
      filterConditions.push(`is_retired = :isRetired`);
      whereParams.isRetired = filters.isRetired;
    }
    if (filters?.isPublished !== undefined) {
      filterConditions.push(`is_published = :isPublished`);
      whereParams.isPublished = filters.isPublished;
    }

    if (filters?.isStandardPublished !== undefined) {
      filterConditions.push(`is_official_standard = :isStandardPublished`);
      whereParams.isStandardPublished = filters.isStandardPublished;
    }

    if (filters?.isApproved !== undefined) {
      filterConditions.push(`office_approved = :isApproved`);
      whereParams.isApproved = filters.isApproved;
    }

    if (filters?.isVisitingLecturerApproved !== undefined) {
      filterConditions.push(`academy_approved = :isVisitingLecturerApproved`);
      whereParams.isVisitingLecturerApproved =
        filters.isVisitingLecturerApproved;
    }

    return {
      filterConditions,
      whereParams,
    };
  }

  private prefixFilterConditions(conditions: string, alias: string): string {
    if (!conditions) return conditions;
    // dùng replacement function để giữ tên cột và operator ( '=' hoặc 'IN' )
    return conditions.replace(
      /(\w+)\s*(=|IN)/g,
      (_m, col, op) => `${alias}.${col} ${op}`,
    );
  }

  /**
   * Build và trả về query builder
   */
  build(): SelectQueryBuilder<VisitingLecturerEntity> {
    return this.queryBuilder;
  }
}
