import { ScientificResearchEntity } from 'src/database/entities/scientific-research.entity';
import { DataSource, SelectQueryBuilder } from 'typeorm';

export interface ScientificResearchQueryFilters {
  scientificResearchId?: string;
  userId?: string; // Lọc theo user ID (tác giả chính hoặc thành viên)
  facultyDepartmentId?: string | string[];
  academicYearId?: string;
  typeId?: string; // ID loại nghiên cứu khoa học (có thể là parent hoặc child)
}

export interface ScientificResearchFilterResult {
  filterConditions: string[];
  whereParams: Record<string, any>;
}

/**
 * Interface cho kết quả tính giờ chuẩn của một thành viên
 */
export interface MemberStandardHoursResult {
  participantId: string; // userId hoặc visitingLecturerId
  fullName: string;
  code: string;
  isMainAuthor: boolean;
  isExternal: boolean; // true nếu là visiting lecturer (ngoài học viện)
  standardHours: number; // Giờ chuẩn được chia cho thành viên này
  scientificResearchId: string;
  scientificResearchName: string;
  academicYearCount: number; // Số năm thực hiện
  standardHoursPerYear: number; // Giờ chuẩn trên mỗi năm
}

/**
 * Interface cho kết quả thống kê giờ chuẩn tổng hợp theo người
 */
export interface ParticipantStandardHoursStats {
  participantId: string;
  fullName: string;
  code: string;
  isExternal: boolean;
  totalStandardHours: number;
  researchCount: number;
  asMainAuthorCount: number;
  asMemberCount: number;
}

/**
 * Quy tắc tính giờ chuẩn cho nghiên cứu khoa học:
 *
 * - T = standardHours từ loại nghiên cứu khoa học (type)
 * - m = số chủ nhiệm/tác giả chính = mainAuthors + externalMainAuthors
 * - n = số thành viên còn lại = members + externalMembers (không bao gồm chủ nhiệm)
 * - s = m + n = tổng số thành viên (chủ nhiệm + thành viên)
 *
 * ĐẶC BIỆT - divideEqually = true:
 *    Nếu type có divideEqually = true, bỏ qua tất cả công thức phức tạp,
 *    chia đều T cho tất cả thành viên: Mỗi người = T / s
 *
 * CÔNG THỨC (khi divideEqually = false):
 * 1. Chỉ có chủ nhiệm (n = 0):
 *    + Tất cả chủ nhiệm chia đều T
 *    + Mỗi chủ nhiệm = T / m
 *
 * 2. s = 2:
 *    + Tổng chủ nhiệm: 2T/3, mỗi chủ nhiệm = 2T/(3m)
 *    + Tổng thành viên còn lại: T/3, mỗi thành viên = T/(3n)
 *
 * 3. s = 3:
 *    + Tổng chủ nhiệm: T/2, mỗi chủ nhiệm = T/(2m)
 *    + Tổng thành viên còn lại: T/2, mỗi thành viên = T/(2n)
 *
 * 4. s > 3:
 *    + Tổng chủ nhiệm: T/3 + 2T/(3s), mỗi chủ nhiệm = [T/3 + 2T/(3s)] / m
 *    + Mỗi thành viên còn lại: 2T/(3s)
 *
 * 5. Nếu nghiên cứu thực hiện trong nhiều năm:
 *    Số giờ chuẩn tính cho từng năm = Tổng số giờ chuẩn / Tổng số năm thực hiện
 *
 * ĐẢM BẢO TỔNG = T:
 *    - Làm tròn phần thành viên trước
 *    - Tổng chủ nhiệm = T - (n × giờ_mỗi_thành_viên)
 *    - Sau đó chia đều cho các chủ nhiệm (Khi chia vẫn phải đảm bảo tổng giờ chuẩn sau khi làm tròn)
 *
 * THỐNG KÊ THEO KHOA:
 *    - Nếu type có withFacultyDepartment = true: thống kê theo khoa của ScientificResearch
 *    - Nếu withFacultyDepartment = false: thống kê theo khoa của TẤT CẢ thành viên
 *      (một ScientificResearch được tính cho nhiều khoa nếu thành viên thuộc nhiều khoa khác nhau)
 */
export class ScientificResearchQueryBuilder {
  private queryBuilder: SelectQueryBuilder<ScientificResearchEntity>;
  private filters: ScientificResearchQueryFilters;

  // SQL fragments để tính toán
  private static readonly SQL_FRAGMENTS = {
    /**
     * Đếm số tác giả chính trong học viện
     */
    INTERNAL_MAIN_AUTHORS_COUNT: `(
      SELECT COUNT(*)::int FROM tbl_scientific_research_main_authors ma
      WHERE ma.scientific_research_id = sr.id
    )`,

    /**
     * Đếm số tác giả chính ngoài học viện (visiting lecturers)
     */
    EXTERNAL_MAIN_AUTHORS_COUNT: `(
      SELECT COUNT(*)::int FROM tbl_scientific_research_external_main_authors mae
      WHERE mae.scientific_research_id = sr.id
    )`,

    /**
     * Đếm tổng số tác giả chính (cả trong và ngoài học viện)
     */
    MAIN_AUTHORS_COUNT: `(
      (SELECT COUNT(*)::int FROM tbl_scientific_research_main_authors ma
        WHERE ma.scientific_research_id = sr.id) +
      (SELECT COUNT(*)::int FROM tbl_scientific_research_external_main_authors mae
        WHERE mae.scientific_research_id = sr.id)
    )`,

    /**
     * Đếm số thành viên trong học viện
     */
    INTERNAL_MEMBERS_COUNT: `(
      SELECT COUNT(*)::int FROM tbl_scientific_research_members m
      WHERE m.scientific_research_id = sr.id
    )`,

    /**
     * Đếm số thành viên ngoài học viện (visiting lecturers)
     */
    EXTERNAL_MEMBERS_COUNT: `(
      SELECT COUNT(*)::int FROM tbl_scientific_research_external_members me
      WHERE me.scientific_research_id = sr.id
    )`,

    /**
     * Đếm tổng số thành viên (cả trong và ngoài học viện)
     */
    MEMBERS_COUNT: `(
      (SELECT COUNT(*)::int FROM tbl_scientific_research_members m
        WHERE m.scientific_research_id = sr.id) +
      (SELECT COUNT(*)::int FROM tbl_scientific_research_external_members me
        WHERE me.scientific_research_id = sr.id)
    )`,

    /**
     * Đếm tổng số năm học liên kết với nghiên cứu
     */
    ACADEMIC_YEARS_COUNT: `(
      SELECT COUNT(*)::int FROM tbl_scientific_research_academic_years ay
      WHERE ay.scientific_research_id = sr.id
    )`,

    /**
     * Lấy standardHours từ type của nghiên cứu
     */
    TYPE_STANDARD_HOURS: `COALESCE(srt.standard_hours, 0)::decimal`,

    /**
     * Kiểm tra xem type có divideEqually = true không
     */
    IS_DIVIDE_EQUALLY: `COALESCE(srtp.divide_equally, false)`,

    /**
     * Kiểm tra xem type có withFacultyDepartment = true không
     */
    IS_WITH_FACULTY_DEPARTMENT: `COALESCE(srtp.with_faculty_department, false)`,
  };

  constructor(
    private readonly dataSource: DataSource,
    filters?: ScientificResearchQueryFilters,
  ) {
    this.filters = filters || {};
    this.queryBuilder = this.dataSource.createQueryBuilder(
      ScientificResearchEntity,
      'sr',
    );
    this.initialize();
  }

  private initialize(): this {
    this.withBasicFilters().selectBasicFields().withType();

    return this;
  }

  /**
   * Thêm điều kiện filter cơ bản
   */
  private withBasicFilters(): this {
    const { filterConditions, whereParams } = this.getFilterWhereClause({
      scientificResearchId: this.filters.scientificResearchId,
      facultyDepartmentId: this.filters.facultyDepartmentId,
    });

    if (filterConditions.length > 0) {
      this.queryBuilder.where(
        this.prefixFilterConditions(filterConditions.join(' AND '), 'sr'),
        whereParams,
      );
    }

    return this;
  }

  /**
   * Select các fields cơ bản của ScientificResearch
   */
  private selectBasicFields(): this {
    this.queryBuilder
      .select('sr.id', 'id')
      .addSelect('sr.name', 'name')
      .addSelect('sr.type_id', 'typeId')
      .addSelect('sr.faculty_department_id', 'facultyDepartmentId')
      .addSelect('sr.dynamic_fields', 'dynamicFields');

    return this;
  }

  /**
   * Join với Type
   */
  private withType(): this {
    this.queryBuilder.leftJoin('sr.type', 'srt').leftJoin('srt.parent', 'srtp');

    this.queryBuilder.addSelect(
      `JSON_BUILD_OBJECT(
        'id', srt.id,
        'name', srt.name,
        'standardHours', srt.standard_hours,
        'parent', JSON_BUILD_OBJECT(
          'id', srtp.id,
          'name', srtp.name,
          'withFacultyDepartment', srtp.with_faculty_department,
          'divideEqually', srtp.divide_equally
        )
      )`,
      'type',
    );

    return this;
  }

  /**
   * Thêm điều kiện lọc theo năm học
   */
  withAcademicYear(): this {
    if (!this.filters.academicYearId) {
      return this;
    }

    this.queryBuilder.andWhere(
      `EXISTS (
        SELECT 1 FROM tbl_scientific_research_academic_years sray
        WHERE sray.scientific_research_id = sr.id
        AND sray.academic_year_id = :academicYearId
      )`,
      { academicYearId: this.filters.academicYearId },
    );

    return this;
  }

  /**
   * Thêm điều kiện lọc theo loại nghiên cứu (có thể là parent hoặc child type)
   */
  withType_Filter(): this {
    if (!this.filters.typeId) {
      return this;
    }

    this.queryBuilder.andWhere(
      `(sr.type_id = :typeId OR srt.parent_id = :typeId)`,
      { typeId: this.filters.typeId },
    );

    return this;
  }

  /**
   * Thêm điều kiện lọc theo user (là tác giả chính hoặc thành viên)
   */
  withUserFilter(): this {
    if (!this.filters.userId) {
      return this;
    }

    this.queryBuilder.andWhere(
      `(
        EXISTS (
          SELECT 1 FROM tbl_scientific_research_main_authors srma
          WHERE srma.scientific_research_id = sr.id
          AND srma.user_id = :userId
        )
        OR EXISTS (
          SELECT 1 FROM tbl_scientific_research_members srm
          WHERE srm.scientific_research_id = sr.id
          AND srm.user_id = :userId
        )
      )`,
      { userId: this.filters.userId },
    );

    return this;
  }

  /**
   * Thêm thông tin về academic years
   */
  withAcademicYears(): this {
    this.queryBuilder.addSelect(
      `(
        SELECT COALESCE(JSON_AGG(
          JSON_BUILD_OBJECT(
            'id', ay.id,
            'yearCode', ay.year_code
          ) ORDER BY ay.year_code
        ), '[]')
        FROM tbl_scientific_research_academic_years sray
        LEFT JOIN tbl_academic_years ay ON ay.id = sray.academic_year_id
        WHERE sray.scientific_research_id = sr.id
      )`,
      'academicYears',
    );

    return this;
  }

  /**
   * Thêm thông tin về faculty department
   */
  withFacultyDepartment(): this {
    this.queryBuilder.leftJoin('sr.facultyDepartment', 'fd').addSelect(
      `JSON_BUILD_OBJECT(
          'id', fd.id,
          'name', fd.name,
          'code', fd.code
        )`,
      'facultyDepartment',
    );

    return this;
  }

  /**
   * Thêm thông tin về tác giả chính (trong học viện)
   */
  withMainAuthors(): this {
    this.queryBuilder.addSelect(
      `(
        SELECT COALESCE(JSON_AGG(
          JSON_BUILD_OBJECT(
            'id', u.id,
            'fullName', u.full_name,
            'code', u.code,
            'email', u.email
          ) ORDER BY u.full_name
        ), '[]')
        FROM tbl_scientific_research_main_authors srma
        LEFT JOIN tbl_users u ON u.id = srma.user_id
        WHERE srma.scientific_research_id = sr.id
      )`,
      'mainAuthors',
    );

    return this;
  }

  /**
   * Thêm thông tin về thành viên (trong học viện)
   */
  withMembers(): this {
    this.queryBuilder.addSelect(
      `(
        SELECT COALESCE(JSON_AGG(
          JSON_BUILD_OBJECT(
            'id', u.id,
            'fullName', u.full_name,
            'code', u.code,
            'email', u.email
          ) ORDER BY u.full_name
        ), '[]')
        FROM tbl_scientific_research_members srm
        LEFT JOIN tbl_users u ON u.id = srm.user_id
        WHERE srm.scientific_research_id = sr.id
      )`,
      'members',
    );

    return this;
  }

  /**
   * Thêm thông tin về tác giả chính ngoài học viện (visiting lecturers)
   */
  withExternalMainAuthors(): this {
    this.queryBuilder.addSelect(
      `(
        SELECT COALESCE(JSON_AGG(
          JSON_BUILD_OBJECT(
            'id', vl.id,
            'fullName', vl.full_name,
            'code', vl.code,
            'email', vl.email,
            'isExternal', true
          ) ORDER BY vl.full_name
        ), '[]')
        FROM tbl_scientific_research_external_main_authors sremaa
        LEFT JOIN tbl_visiting_lecturers vl ON vl.id = sremaa.visiting_lecturer_id
        WHERE sremaa.scientific_research_id = sr.id
      )`,
      'externalMainAuthors',
    );

    return this;
  }

  /**
   * Thêm thông tin về thành viên ngoài học viện (visiting lecturers)
   */
  withExternalMembers(): this {
    this.queryBuilder.addSelect(
      `(
        SELECT COALESCE(JSON_AGG(
          JSON_BUILD_OBJECT(
            'id', vl.id,
            'fullName', vl.full_name,
            'code', vl.code,
            'email', vl.email,
            'isExternal', true
          ) ORDER BY vl.full_name
        ), '[]')
        FROM tbl_scientific_research_external_members srem
        LEFT JOIN tbl_visiting_lecturers vl ON vl.id = srem.visiting_lecturer_id
        WHERE srem.scientific_research_id = sr.id
      )`,
      'externalMembers',
    );

    return this;
  }

  /**
   * Thêm thông tin tổng hợp về số lượng thành viên
   */
  withMemberCounts(): this {
    this.queryBuilder
      .addSelect(
        ScientificResearchQueryBuilder.SQL_FRAGMENTS.MAIN_AUTHORS_COUNT,
        'mainAuthorsCount',
      )
      .addSelect(
        ScientificResearchQueryBuilder.SQL_FRAGMENTS.MEMBERS_COUNT,
        'membersCount',
      )
      .addSelect(
        `${ScientificResearchQueryBuilder.SQL_FRAGMENTS.MAIN_AUTHORS_COUNT} + ${ScientificResearchQueryBuilder.SQL_FRAGMENTS.MEMBERS_COUNT}`,
        'totalMembersCount',
      )
      .addSelect(
        ScientificResearchQueryBuilder.SQL_FRAGMENTS.ACADEMIC_YEARS_COUNT,
        'academicYearsCount',
      );

    return this;
  }

  /**
   * Tính giờ chuẩn cho chủ nhiệm/tác giả chính dựa trên số lượng thành viên
   *
   * NẾU divideEqually = true: Mỗi người = T/s (chia đều cho tất cả)
   *
   * CÔNG THỨC (m = số chủ nhiệm, n = số thành viên còn lại, s = m + n):
   * - n = 0: Chủ nhiệm được toàn bộ T (chia đều cho các chủ nhiệm)
   * - s = 2: Tổng chủ nhiệm = 2T/3, mỗi chủ nhiệm = 2T/(3m)
   * - s = 3: Tổng chủ nhiệm = T/2, mỗi chủ nhiệm = T/(2m)
   * - s > 3: Tổng chủ nhiệm = T - n×[2T/(3s)]
   *
   * ĐẢM BẢO TỔNG = T: Tổng chủ nhiệm = T - tổng_thành_viên
   */
  withLeaderStandardHours(): this {
    const T = ScientificResearchQueryBuilder.SQL_FRAGMENTS.TYPE_STANDARD_HOURS;
    const m = ScientificResearchQueryBuilder.SQL_FRAGMENTS.MAIN_AUTHORS_COUNT;
    const n = ScientificResearchQueryBuilder.SQL_FRAGMENTS.MEMBERS_COUNT;
    const s = `(${m} + ${n})`; // Tổng số thành viên
    const divideEqually =
      ScientificResearchQueryBuilder.SQL_FRAGMENTS.IS_DIVIDE_EQUALLY;
    const yearsCount = `GREATEST(${ScientificResearchQueryBuilder.SQL_FRAGMENTS.ACADEMIC_YEARS_COUNT}, 1)`;

    // Giờ chuẩn mỗi thành viên (làm tròn trước để đảm bảo tổng = T)
    // Nếu divideEqually = true: T/s, ngược lại theo công thức
    const memberHoursPerPerson = `
      CASE
        WHEN ${divideEqually} THEN ROUND(${T} / GREATEST(${s}, 1), 2)
        WHEN ${n} = 0 THEN 0
        WHEN ${s} = 2 THEN ROUND(${T} / (3.0 * ${n}), 2)
        WHEN ${s} = 3 THEN ROUND(${T} / (2.0 * ${n}), 2)
        ELSE ROUND((2.0 * ${T}) / (3 * ${s}), 2)
      END
    `;

    // Tổng giờ thành viên (sau làm tròn)
    const totalMemberHours = `(${n} * (${memberHoursPerPerson}))`;

    // Tổng giờ chủ nhiệm = T - tổng thành viên (đảm bảo tổng = T)
    const leaderHoursTotal = `(${T} - ${totalMemberHours})`;

    // Giờ chuẩn cho mỗi tác giả chính
    // Nếu divideEqually = true: T/s (giống thành viên)
    const leaderHoursPerMainAuthor = `
      CASE
        WHEN ${divideEqually} THEN ROUND(${T} / GREATEST(${s}, 1), 2)
        WHEN ${m} > 0 THEN ROUND((${leaderHoursTotal}) / ${m}, 2)
        ELSE 0
      END
    `;

    // Chia theo số năm
    const leaderHoursPerYear = `ROUND((${leaderHoursPerMainAuthor}) / ${yearsCount}, 2)`;

    this.queryBuilder
      .addSelect(`(${leaderHoursTotal})`, 'totalLeaderStandardHours')
      .addSelect(
        `(${leaderHoursPerMainAuthor})`,
        'leaderStandardHoursPerPerson',
      )
      .addSelect(
        `(${leaderHoursPerYear})`,
        'leaderStandardHoursPerPersonPerYear',
      );

    return this;
  }

  /**
   * Tính giờ chuẩn cho thành viên dựa trên số lượng thành viên
   *
   * NẾU divideEqually = true: Mỗi người = T/s (chia đều cho tất cả)
   *
   * CÔNG THỨC (m = số chủ nhiệm, n = số thành viên còn lại, s = m + n):
   * - n = 0: Không có thành viên, = 0
   * - s = 2: Tổng thành viên T/3, mỗi thành viên = T/(3n)
   * - s = 3: Tổng thành viên T/2, mỗi thành viên = T/(2n)
   * - s > 3: Mỗi thành viên = 2T/(3s)
   */
  withMemberStandardHours(): this {
    const T = ScientificResearchQueryBuilder.SQL_FRAGMENTS.TYPE_STANDARD_HOURS;
    const m = ScientificResearchQueryBuilder.SQL_FRAGMENTS.MAIN_AUTHORS_COUNT;
    const n = ScientificResearchQueryBuilder.SQL_FRAGMENTS.MEMBERS_COUNT;
    const s = `(${m} + ${n})`; // Tổng số thành viên
    const divideEqually =
      ScientificResearchQueryBuilder.SQL_FRAGMENTS.IS_DIVIDE_EQUALLY;
    const yearsCount = `GREATEST(${ScientificResearchQueryBuilder.SQL_FRAGMENTS.ACADEMIC_YEARS_COUNT}, 1)`;

    // Giờ chuẩn cho mỗi thành viên (làm tròn)
    // Nếu divideEqually = true: T/s, ngược lại theo công thức
    const memberHoursPerPerson = `
      CASE
        WHEN ${divideEqually} THEN ROUND(${T} / GREATEST(${s}, 1), 2)
        WHEN ${n} = 0 THEN 0
        WHEN ${s} = 2 THEN ROUND(${T} / (3.0 * ${n}), 2)
        WHEN ${s} = 3 THEN ROUND(${T} / (2.0 * ${n}), 2)
        ELSE ROUND((2.0 * ${T}) / (3 * ${s}), 2)
      END
    `;

    // Tổng giờ thành viên = n × giờ_mỗi_thành_viên
    const memberHoursTotal = `(${n} * (${memberHoursPerPerson}))`;

    // Chia theo số năm
    const memberHoursPerYear = `ROUND((${memberHoursPerPerson}) / ${yearsCount}, 2)`;

    this.queryBuilder
      .addSelect(`(${memberHoursTotal})`, 'totalMemberStandardHours')
      .addSelect(`(${memberHoursPerPerson})`, 'memberStandardHoursPerPerson')
      .addSelect(
        `(${memberHoursPerYear})`,
        'memberStandardHoursPerPersonPerYear',
      );

    return this;
  }

  /**
   * Tính tổng giờ chuẩn và chia theo số năm
   */
  withTotalStandardHours(): this {
    const T = ScientificResearchQueryBuilder.SQL_FRAGMENTS.TYPE_STANDARD_HOURS;
    const yearsCount = `GREATEST(${ScientificResearchQueryBuilder.SQL_FRAGMENTS.ACADEMIC_YEARS_COUNT}, 1)`;

    this.queryBuilder
      .addSelect(`(${T})`, 'totalStandardHours')
      .addSelect(`ROUND((${T}) / ${yearsCount}, 2)`, 'standardHoursPerYear');

    return this;
  }

  /**
   * Xây dựng query để lấy chi tiết giờ chuẩn cho từng thành viên của một user cụ thể (trong học viện)
   * Hữu ích để thống kê giờ chuẩn cho một giảng viên
   */
  async getStandardHoursForUser(userId: string): Promise<any[]> {
    const yearFilter = this.filters.academicYearId
      ? `AND EXISTS (
          SELECT 1 FROM tbl_scientific_research_academic_years sray
          WHERE sray.scientific_research_id = sr.id
          AND sray.academic_year_id = '${this.filters.academicYearId}'
        )`
      : '';

    const typeFilter = this.filters.typeId
      ? `AND (sr.type_id = '${this.filters.typeId}' OR srt.parent_id = '${this.filters.typeId}')`
      : '';

    const facultyFilter = this.filters.facultyDepartmentId
      ? Array.isArray(this.filters.facultyDepartmentId)
        ? `AND sr.faculty_department_id IN (${this.filters.facultyDepartmentId.map((id) => `'${id}'`).join(',')})`
        : `AND sr.faculty_department_id = '${this.filters.facultyDepartmentId}'`
      : '';

    const query = `
      WITH research_data AS (
        SELECT
          sr.id AS "scientificResearchId",
          sr.name AS "scientificResearchName",
          srt.standard_hours AS "typeStandardHours",
          srt.name AS "typeName",
          -- Kiểm tra divideEqually từ type parent
          COALESCE(srtp.divide_equally, false) AS "divideEqually",

          -- Đếm tác giả chính trong học viện
          (
            SELECT COUNT(*)::int FROM tbl_scientific_research_main_authors ma
            WHERE ma.scientific_research_id = sr.id
          ) AS "internalMainAuthorsCount",

          -- Đếm tác giả chính ngoài học viện
          (
            SELECT COUNT(*)::int FROM tbl_scientific_research_external_main_authors mae
            WHERE mae.scientific_research_id = sr.id
          ) AS "externalMainAuthorsCount",

          -- Đếm thành viên trong học viện
          (
            SELECT COUNT(*)::int FROM tbl_scientific_research_members m
            WHERE m.scientific_research_id = sr.id
          ) AS "internalMembersCount",

          -- Đếm thành viên ngoài học viện
          (
            SELECT COUNT(*)::int FROM tbl_scientific_research_external_members me
            WHERE me.scientific_research_id = sr.id
          ) AS "externalMembersCount",

          -- Đếm số năm
          GREATEST((
            SELECT COUNT(*)::int FROM tbl_scientific_research_academic_years ay
            WHERE ay.scientific_research_id = sr.id
          ), 1) AS "yearsCount",

          -- Kiểm tra user là tác giả chính hay thành viên
          EXISTS (
            SELECT 1 FROM tbl_scientific_research_main_authors srma
            WHERE srma.scientific_research_id = sr.id
            AND srma.user_id = $1
          ) AS "isMainAuthor"

        FROM tbl_scientific_research sr
        LEFT JOIN tbl_scientific_research_types srt ON srt.id = sr.type_id
        LEFT JOIN tbl_scientific_research_types srtp ON srtp.id = srt.parent_id
        WHERE sr.deleted_at IS NULL
        ${yearFilter}
        ${typeFilter}
        ${facultyFilter}
        AND (
          EXISTS (
            SELECT 1 FROM tbl_scientific_research_main_authors srma
            WHERE srma.scientific_research_id = sr.id
            AND srma.user_id = $1
          )
          OR EXISTS (
            SELECT 1 FROM tbl_scientific_research_members srm
            WHERE srm.scientific_research_id = sr.id
            AND srm.user_id = $1
          )
        )
      ),
      -- Tính giờ chuẩn mỗi thành viên (làm tròn trước để đảm bảo tổng = T)
      -- Nếu divideEqually = true: T/s, ngược lại theo công thức
      -- s = m + n = tổng số thành viên
      member_hours AS (
        SELECT
          rd.*,
          rd."internalMainAuthorsCount" + rd."externalMainAuthorsCount" AS m,
          rd."internalMembersCount" + rd."externalMembersCount" AS n,
          rd."internalMainAuthorsCount" + rd."externalMainAuthorsCount" + rd."internalMembersCount" + rd."externalMembersCount" AS s,
          CASE
            -- divideEqually = true: chia đều cho tất cả
            WHEN rd."divideEqually" THEN 
              ROUND(rd."typeStandardHours" / GREATEST(rd."internalMainAuthorsCount" + rd."externalMainAuthorsCount" + rd."internalMembersCount" + rd."externalMembersCount", 1), 2)
            WHEN rd."internalMembersCount" + rd."externalMembersCount" = 0 THEN 0
            WHEN rd."internalMainAuthorsCount" + rd."externalMainAuthorsCount" + rd."internalMembersCount" + rd."externalMembersCount" = 2 
              THEN ROUND(rd."typeStandardHours" / (3.0 * (rd."internalMembersCount" + rd."externalMembersCount")), 2)
            WHEN rd."internalMainAuthorsCount" + rd."externalMainAuthorsCount" + rd."internalMembersCount" + rd."externalMembersCount" = 3 
              THEN ROUND(rd."typeStandardHours" / (2.0 * (rd."internalMembersCount" + rd."externalMembersCount")), 2)
            ELSE ROUND((2.0 * rd."typeStandardHours") / (3 * (rd."internalMainAuthorsCount" + rd."externalMainAuthorsCount" + rd."internalMembersCount" + rd."externalMembersCount")), 2)
          END AS "memberHoursPerPerson"
        FROM research_data rd
      )
      SELECT
        mh."scientificResearchId",
        mh."scientificResearchName",
        mh."typeName",
        mh."typeStandardHours",
        mh."divideEqually",
        mh.m AS "mainAuthorsCount",
        mh.n AS "membersCount",
        mh.m + mh.n AS "totalMembersCount",
        mh."yearsCount",
        mh."isMainAuthor",
        false AS "isExternal",

        -- Tính giờ chuẩn
        CASE
          -- divideEqually = true: tất cả đều được chia đều
          WHEN mh."divideEqually" THEN
            ROUND(mh."memberHoursPerPerson" / mh."yearsCount", 2)
          WHEN mh."isMainAuthor" THEN
            -- User là tác giả chính: tổng chủ nhiệm = T - tổng thành viên, chia đều
            ROUND((mh."typeStandardHours" - mh.n * mh."memberHoursPerPerson") / mh.m / mh."yearsCount", 2)
          ELSE
            -- User là thành viên
            ROUND(mh."memberHoursPerPerson" / mh."yearsCount", 2)
        END AS "standardHoursPerYear"

      FROM member_hours mh
      ORDER BY mh."scientificResearchName"
    `;

    return this.dataSource.query(query, [userId]);
  }

  /**
   * Xây dựng query để lấy chi tiết giờ chuẩn cho một visiting lecturer (thành viên ngoài học viện)
   * Hữu ích để thống kê giờ chuẩn cho giảng viên thỉnh giảng
   */
  async getStandardHoursForExternalUser(
    visitingLecturerId: string,
  ): Promise<any[]> {
    const yearFilter = this.filters.academicYearId
      ? `AND EXISTS (
          SELECT 1 FROM tbl_scientific_research_academic_years sray
          WHERE sray.scientific_research_id = sr.id
          AND sray.academic_year_id = '${this.filters.academicYearId}'
        )`
      : '';

    const typeFilter = this.filters.typeId
      ? `AND (sr.type_id = '${this.filters.typeId}' OR srt.parent_id = '${this.filters.typeId}')`
      : '';

    const facultyFilter = this.filters.facultyDepartmentId
      ? Array.isArray(this.filters.facultyDepartmentId)
        ? `AND sr.faculty_department_id IN (${this.filters.facultyDepartmentId.map((id) => `'${id}'`).join(',')})`
        : `AND sr.faculty_department_id = '${this.filters.facultyDepartmentId}'`
      : '';

    const query = `
      WITH research_data AS (
        SELECT
          sr.id AS "scientificResearchId",
          sr.name AS "scientificResearchName",
          srt.standard_hours AS "typeStandardHours",
          srt.name AS "typeName",
          -- Kiểm tra divideEqually từ type parent
          COALESCE(srtp.divide_equally, false) AS "divideEqually",

          -- Đếm tác giả chính trong học viện
          (
            SELECT COUNT(*)::int FROM tbl_scientific_research_main_authors ma
            WHERE ma.scientific_research_id = sr.id
          ) AS "internalMainAuthorsCount",

          -- Đếm tác giả chính ngoài học viện
          (
            SELECT COUNT(*)::int FROM tbl_scientific_research_external_main_authors mae
            WHERE mae.scientific_research_id = sr.id
          ) AS "externalMainAuthorsCount",

          -- Đếm thành viên trong học viện
          (
            SELECT COUNT(*)::int FROM tbl_scientific_research_members m
            WHERE m.scientific_research_id = sr.id
          ) AS "internalMembersCount",

          -- Đếm thành viên ngoài học viện
          (
            SELECT COUNT(*)::int FROM tbl_scientific_research_external_members me
            WHERE me.scientific_research_id = sr.id
          ) AS "externalMembersCount",

          -- Đếm số năm
          GREATEST((
            SELECT COUNT(*)::int FROM tbl_scientific_research_academic_years ay
            WHERE ay.scientific_research_id = sr.id
          ), 1) AS "yearsCount",

          -- Kiểm tra visiting lecturer là tác giả chính hay thành viên
          EXISTS (
            SELECT 1 FROM tbl_scientific_research_external_main_authors sremaa
            WHERE sremaa.scientific_research_id = sr.id
            AND sremaa.visiting_lecturer_id = $1
          ) AS "isMainAuthor"

        FROM tbl_scientific_research sr
        LEFT JOIN tbl_scientific_research_types srt ON srt.id = sr.type_id
        LEFT JOIN tbl_scientific_research_types srtp ON srtp.id = srt.parent_id
        WHERE sr.deleted_at IS NULL
        ${yearFilter}
        ${typeFilter}
        ${facultyFilter}
        AND (
          EXISTS (
            SELECT 1 FROM tbl_scientific_research_external_main_authors sremaa
            WHERE sremaa.scientific_research_id = sr.id
            AND sremaa.visiting_lecturer_id = $1
          )
          OR EXISTS (
            SELECT 1 FROM tbl_scientific_research_external_members srem
            WHERE srem.scientific_research_id = sr.id
            AND srem.visiting_lecturer_id = $1
          )
        )
      ),
      -- Tính giờ chuẩn mỗi thành viên (làm tròn trước để đảm bảo tổng = T)
      -- Nếu divideEqually = true: T/s, ngược lại theo công thức
      -- s = m + n = tổng số thành viên
      member_hours AS (
        SELECT
          rd.*,
          rd."internalMainAuthorsCount" + rd."externalMainAuthorsCount" AS m,
          rd."internalMembersCount" + rd."externalMembersCount" AS n,
          rd."internalMainAuthorsCount" + rd."externalMainAuthorsCount" + rd."internalMembersCount" + rd."externalMembersCount" AS s,
          CASE
            -- divideEqually = true: chia đều cho tất cả
            WHEN rd."divideEqually" THEN 
              ROUND(rd."typeStandardHours" / GREATEST(rd."internalMainAuthorsCount" + rd."externalMainAuthorsCount" + rd."internalMembersCount" + rd."externalMembersCount", 1), 2)
            WHEN rd."internalMembersCount" + rd."externalMembersCount" = 0 THEN 0
            WHEN rd."internalMainAuthorsCount" + rd."externalMainAuthorsCount" + rd."internalMembersCount" + rd."externalMembersCount" = 2 
              THEN ROUND(rd."typeStandardHours" / (3.0 * (rd."internalMembersCount" + rd."externalMembersCount")), 2)
            WHEN rd."internalMainAuthorsCount" + rd."externalMainAuthorsCount" + rd."internalMembersCount" + rd."externalMembersCount" = 3 
              THEN ROUND(rd."typeStandardHours" / (2.0 * (rd."internalMembersCount" + rd."externalMembersCount")), 2)
            ELSE ROUND((2.0 * rd."typeStandardHours") / (3 * (rd."internalMainAuthorsCount" + rd."externalMainAuthorsCount" + rd."internalMembersCount" + rd."externalMembersCount")), 2)
          END AS "memberHoursPerPerson"
        FROM research_data rd
      )
      SELECT
        mh."scientificResearchId",
        mh."scientificResearchName",
        mh."typeName",
        mh."typeStandardHours",
        mh."divideEqually",
        mh.m AS "mainAuthorsCount",
        mh.n AS "membersCount",
        mh.m + mh.n AS "totalMembersCount",
        mh."yearsCount",
        mh."isMainAuthor",
        true AS "isExternal",

        -- Tính giờ chuẩn
        CASE
          -- divideEqually = true: tất cả đều được chia đều
          WHEN mh."divideEqually" THEN
            ROUND(mh."memberHoursPerPerson" / mh."yearsCount", 2)
          WHEN mh."isMainAuthor" THEN
            -- Visiting lecturer là tác giả chính: tổng chủ nhiệm = T - tổng thành viên, chia đều
            ROUND((mh."typeStandardHours" - mh.n * mh."memberHoursPerPerson") / mh.m / mh."yearsCount", 2)
          ELSE
            -- Visiting lecturer là thành viên
            ROUND(mh."memberHoursPerPerson" / mh."yearsCount", 2)
        END AS "standardHoursPerYear"

      FROM member_hours mh
      ORDER BY mh."scientificResearchName"
    `;

    return this.dataSource.query(query, [visitingLecturerId]);
  }

  /**
   * Thống kê tổng giờ chuẩn cho một user trong học viện theo năm học
   */
  async getTotalStandardHoursForUser(userId: string): Promise<{
    userId: string;
    isExternal: boolean;
    totalStandardHours: number;
    researchCount: number;
    asMainAuthorCount: number;
    asMemberCount: number;
  }> {
    const details = await this.getStandardHoursForUser(userId);

    const totalStandardHours = details.reduce(
      (sum, item) => sum + parseFloat(item.standardHoursPerYear || 0),
      0,
    );

    const asMainAuthorCount = details.filter(
      (item) => item.isMainAuthor,
    ).length;
    const asMemberCount = details.filter((item) => !item.isMainAuthor).length;

    return {
      userId,
      isExternal: false,
      totalStandardHours: Math.round(totalStandardHours * 100) / 100,
      researchCount: details.length,
      asMainAuthorCount,
      asMemberCount,
    };
  }

  /**
   * Thống kê tổng giờ chuẩn cho một visiting lecturer (ngoài học viện) theo năm học
   */
  async getTotalStandardHoursForExternalUser(
    visitingLecturerId: string,
  ): Promise<{
    visitingLecturerId: string;
    isExternal: boolean;
    totalStandardHours: number;
    researchCount: number;
    asMainAuthorCount: number;
    asMemberCount: number;
  }> {
    const details =
      await this.getStandardHoursForExternalUser(visitingLecturerId);

    const totalStandardHours = details.reduce(
      (sum, item) => sum + parseFloat(item.standardHoursPerYear || 0),
      0,
    );

    const asMainAuthorCount = details.filter(
      (item) => item.isMainAuthor,
    ).length;
    const asMemberCount = details.filter((item) => !item.isMainAuthor).length;

    return {
      visitingLecturerId,
      isExternal: true,
      totalStandardHours: Math.round(totalStandardHours * 100) / 100,
      researchCount: details.length,
      asMainAuthorCount,
      asMemberCount,
    };
  }

  /**
   * Thống kê tổng hợp giờ chuẩn cho tất cả users trong học viện
   * Có thể lọc theo năm học, loại nghiên cứu, khoa/phòng ban
   */
  async getStandardHoursStatsByUser(): Promise<any[]> {
    const yearFilter = this.filters.academicYearId
      ? `AND EXISTS (
          SELECT 1 FROM tbl_scientific_research_academic_years sray
          WHERE sray.scientific_research_id = sr.id
          AND sray.academic_year_id = '${this.filters.academicYearId}'
        )`
      : '';

    const typeFilter = this.filters.typeId
      ? `AND (sr.type_id = '${this.filters.typeId}' OR srt.parent_id = '${this.filters.typeId}')`
      : '';

    const facultyFilter = this.filters.facultyDepartmentId
      ? Array.isArray(this.filters.facultyDepartmentId)
        ? `AND sr.faculty_department_id IN (${this.filters.facultyDepartmentId.map((id) => `'${id}'`).join(',')})`
        : `AND sr.faculty_department_id = '${this.filters.facultyDepartmentId}'`
      : '';

    const query = `
      WITH research_data AS (
        SELECT
          sr.id AS "scientificResearchId",
          sr.name AS "scientificResearchName",
          srt.standard_hours AS "typeStandardHours",
          -- Kiểm tra divideEqually từ type parent
          COALESCE(srtp.divide_equally, false) AS "divideEqually",

          -- Đếm tác giả chính (cả trong và ngoài)
          (
            SELECT COUNT(*)::int FROM tbl_scientific_research_main_authors ma
            WHERE ma.scientific_research_id = sr.id
          ) + (
            SELECT COUNT(*)::int FROM tbl_scientific_research_external_main_authors mae
            WHERE mae.scientific_research_id = sr.id
          ) AS "mainAuthorsCount",

          -- Đếm thành viên (cả trong và ngoài)
          (
            SELECT COUNT(*)::int FROM tbl_scientific_research_members m
            WHERE m.scientific_research_id = sr.id
          ) + (
            SELECT COUNT(*)::int FROM tbl_scientific_research_external_members me
            WHERE me.scientific_research_id = sr.id
          ) AS "membersCount",

          -- Đếm số năm
          GREATEST((
            SELECT COUNT(*)::int FROM tbl_scientific_research_academic_years ay
            WHERE ay.scientific_research_id = sr.id
          ), 1) AS "yearsCount"

        FROM tbl_scientific_research sr
        LEFT JOIN tbl_scientific_research_types srt ON srt.id = sr.type_id
        LEFT JOIN tbl_scientific_research_types srtp ON srtp.id = srt.parent_id
        WHERE sr.deleted_at IS NULL
        ${yearFilter}
        ${typeFilter}
        ${facultyFilter}
      ),
      -- Lấy tất cả tác giả chính trong học viện
      main_authors AS (
        SELECT
          u.id AS "participantId",
          u.full_name AS "fullName",
          u.code AS "code",
          rd."scientificResearchId",
          rd."scientificResearchName",
          rd."typeStandardHours",
          rd."divideEqually",
          rd."mainAuthorsCount",
          rd."membersCount",
          rd."yearsCount",
          TRUE AS "isMainAuthor",
          FALSE AS "isExternal"
        FROM research_data rd
        INNER JOIN tbl_scientific_research_main_authors srma
          ON srma.scientific_research_id = rd."scientificResearchId"
        INNER JOIN tbl_users u ON u.id = srma.user_id
      ),
      -- Lấy tất cả thành viên trong học viện
      members AS (
        SELECT
          u.id AS "participantId",
          u.full_name AS "fullName",
          u.code AS "code",
          rd."scientificResearchId",
          rd."scientificResearchName",
          rd."typeStandardHours",
          rd."divideEqually",
          rd."mainAuthorsCount",
          rd."membersCount",
          rd."yearsCount",
          FALSE AS "isMainAuthor",
          FALSE AS "isExternal"
        FROM research_data rd
        INNER JOIN tbl_scientific_research_members srm
          ON srm.scientific_research_id = rd."scientificResearchId"
        INNER JOIN tbl_users u ON u.id = srm.user_id
      ),
      -- Kết hợp cả 2
      all_participants AS (
        SELECT * FROM main_authors
        UNION ALL
        SELECT * FROM members
      ),
      -- Tính giờ chuẩn mỗi thành viên trước (làm tròn để đảm bảo tổng = T)
      -- Nếu divideEqually = true: T/s, ngược lại theo công thức
      -- s = mainAuthorsCount + membersCount = tổng số thành viên
      member_hours_calc AS (
        SELECT
          ap.*,
          CASE
            -- divideEqually = true: chia đều cho tất cả
            WHEN ap."divideEqually" THEN 
              ROUND(ap."typeStandardHours" / GREATEST(ap."mainAuthorsCount" + ap."membersCount", 1), 2)
            WHEN ap."membersCount" = 0 THEN 0
            WHEN ap."mainAuthorsCount" + ap."membersCount" = 2 THEN ROUND(ap."typeStandardHours" / (3.0 * ap."membersCount"), 2)
            WHEN ap."mainAuthorsCount" + ap."membersCount" = 3 THEN ROUND(ap."typeStandardHours" / (2.0 * ap."membersCount"), 2)
            ELSE ROUND((2.0 * ap."typeStandardHours") / (3 * (ap."mainAuthorsCount" + ap."membersCount")), 2)
          END AS "memberHoursPerPerson"
        FROM all_participants ap
      ),
      -- Tính giờ chuẩn cho từng người (tổng chủ nhiệm = T - tổng thành viên)
      calculated_hours AS (
        SELECT
          mh."participantId",
          mh."fullName",
          mh."code",
          mh."scientificResearchId",
          mh."isMainAuthor",
          mh."isExternal",
          CASE
            -- divideEqually = true: tất cả đều được chia đều
            WHEN mh."divideEqually" THEN
              ROUND(mh."memberHoursPerPerson" / mh."yearsCount", 2)
            WHEN mh."isMainAuthor" THEN
              -- Chủ nhiệm: tổng = T - n×memberHoursPerPerson, chia đều
              ROUND(
                (mh."typeStandardHours" - mh."membersCount" * mh."memberHoursPerPerson")
                / mh."mainAuthorsCount"
                / mh."yearsCount"
              , 2)
            ELSE
              -- Thành viên
              ROUND(mh."memberHoursPerPerson" / mh."yearsCount", 2)
          END AS "standardHoursPerYear"
        FROM member_hours_calc mh
      )
      SELECT
        ch."participantId" AS "userId",
        ch."fullName",
        ch."code",
        ch."isExternal",
        ROUND(SUM(ch."standardHoursPerYear"), 2) AS "totalStandardHours",
        COUNT(*) AS "researchCount",
        COUNT(*) FILTER (WHERE ch."isMainAuthor") AS "asMainAuthorCount",
        COUNT(*) FILTER (WHERE NOT ch."isMainAuthor") AS "asMemberCount"
      FROM calculated_hours ch
      GROUP BY ch."participantId", ch."fullName", ch."code", ch."isExternal"
      ORDER BY "totalStandardHours" DESC
    `;

    return this.dataSource.query(query);
  }

  /**
   * Thống kê tổng hợp giờ chuẩn cho tất cả visiting lecturers (ngoài học viện)
   * Có thể lọc theo năm học, loại nghiên cứu, khoa/phòng ban
   */
  async getStandardHoursStatsByExternalUser(): Promise<any[]> {
    const yearFilter = this.filters.academicYearId
      ? `AND EXISTS (
          SELECT 1 FROM tbl_scientific_research_academic_years sray
          WHERE sray.scientific_research_id = sr.id
          AND sray.academic_year_id = '${this.filters.academicYearId}'
        )`
      : '';

    const typeFilter = this.filters.typeId
      ? `AND (sr.type_id = '${this.filters.typeId}' OR srt.parent_id = '${this.filters.typeId}')`
      : '';

    const facultyFilter = this.filters.facultyDepartmentId
      ? Array.isArray(this.filters.facultyDepartmentId)
        ? `AND sr.faculty_department_id IN (${this.filters.facultyDepartmentId.map((id) => `'${id}'`).join(',')})`
        : `AND sr.faculty_department_id = '${this.filters.facultyDepartmentId}'`
      : '';

    const query = `
      WITH research_data AS (
        SELECT
          sr.id AS "scientificResearchId",
          sr.name AS "scientificResearchName",
          srt.standard_hours AS "typeStandardHours",
          -- Kiểm tra divideEqually từ type parent
          COALESCE(srtp.divide_equally, false) AS "divideEqually",

          -- Đếm tác giả chính (cả trong và ngoài)
          (
            SELECT COUNT(*)::int FROM tbl_scientific_research_main_authors ma
            WHERE ma.scientific_research_id = sr.id
          ) + (
            SELECT COUNT(*)::int FROM tbl_scientific_research_external_main_authors mae
            WHERE mae.scientific_research_id = sr.id
          ) AS "mainAuthorsCount",

          -- Đếm thành viên (cả trong và ngoài)
          (
            SELECT COUNT(*)::int FROM tbl_scientific_research_members m
            WHERE m.scientific_research_id = sr.id
          ) + (
            SELECT COUNT(*)::int FROM tbl_scientific_research_external_members me
            WHERE me.scientific_research_id = sr.id
          ) AS "membersCount",

          -- Đếm số năm
          GREATEST((
            SELECT COUNT(*)::int FROM tbl_scientific_research_academic_years ay
            WHERE ay.scientific_research_id = sr.id
          ), 1) AS "yearsCount"

        FROM tbl_scientific_research sr
        LEFT JOIN tbl_scientific_research_types srt ON srt.id = sr.type_id
        LEFT JOIN tbl_scientific_research_types srtp ON srtp.id = srt.parent_id
        WHERE sr.deleted_at IS NULL
        ${yearFilter}
        ${typeFilter}
        ${facultyFilter}
      ),
      -- Lấy tất cả tác giả chính ngoài học viện (visiting lecturers)
      external_main_authors AS (
        SELECT
          vl.id AS "participantId",
          vl.full_name AS "fullName",
          vl.code AS "code",
          rd."scientificResearchId",
          rd."scientificResearchName",
          rd."typeStandardHours",
          rd."divideEqually",
          rd."mainAuthorsCount",
          rd."membersCount",
          rd."yearsCount",
          TRUE AS "isMainAuthor",
          TRUE AS "isExternal"
        FROM research_data rd
        INNER JOIN tbl_scientific_research_external_main_authors sremaa
          ON sremaa.scientific_research_id = rd."scientificResearchId"
        INNER JOIN tbl_visiting_lecturers vl ON vl.id = sremaa.visiting_lecturer_id
      ),
      -- Lấy tất cả thành viên ngoài học viện (visiting lecturers)
      external_members AS (
        SELECT
          vl.id AS "participantId",
          vl.full_name AS "fullName",
          vl.code AS "code",
          rd."scientificResearchId",
          rd."scientificResearchName",
          rd."typeStandardHours",
          rd."divideEqually",
          rd."mainAuthorsCount",
          rd."membersCount",
          rd."yearsCount",
          FALSE AS "isMainAuthor",
          TRUE AS "isExternal"
        FROM research_data rd
        INNER JOIN tbl_scientific_research_external_members srem
          ON srem.scientific_research_id = rd."scientificResearchId"
        INNER JOIN tbl_visiting_lecturers vl ON vl.id = srem.visiting_lecturer_id
      ),
      -- Kết hợp cả 2
      all_external_participants AS (
        SELECT * FROM external_main_authors
        UNION ALL
        SELECT * FROM external_members
      ),
      -- Tính giờ chuẩn mỗi thành viên trước (làm tròn để đảm bảo tổng = T)
      -- Nếu divideEqually = true: T/s, ngược lại theo công thức
      -- s = mainAuthorsCount + membersCount = tổng số thành viên
      member_hours_calc AS (
        SELECT
          ap.*,
          CASE
            -- divideEqually = true: chia đều cho tất cả
            WHEN ap."divideEqually" THEN 
              ROUND(ap."typeStandardHours" / GREATEST(ap."mainAuthorsCount" + ap."membersCount", 1), 2)
            WHEN ap."membersCount" = 0 THEN 0
            WHEN ap."mainAuthorsCount" + ap."membersCount" = 2 THEN ROUND(ap."typeStandardHours" / (3.0 * ap."membersCount"), 2)
            WHEN ap."mainAuthorsCount" + ap."membersCount" = 3 THEN ROUND(ap."typeStandardHours" / (2.0 * ap."membersCount"), 2)
            ELSE ROUND((2.0 * ap."typeStandardHours") / (3 * (ap."mainAuthorsCount" + ap."membersCount")), 2)
          END AS "memberHoursPerPerson"
        FROM all_external_participants ap
      ),
      -- Tính giờ chuẩn cho từng người (tổng chủ nhiệm = T - tổng thành viên)
      calculated_hours AS (
        SELECT
          mh."participantId",
          mh."fullName",
          mh."code",
          mh."scientificResearchId",
          mh."isMainAuthor",
          mh."isExternal",
          CASE
            -- divideEqually = true: tất cả đều được chia đều
            WHEN mh."divideEqually" THEN
              ROUND(mh."memberHoursPerPerson" / mh."yearsCount", 2)
            WHEN mh."isMainAuthor" THEN
              -- Chủ nhiệm: tổng = T - n×memberHoursPerPerson, chia đều
              ROUND(
                (mh."typeStandardHours" - mh."membersCount" * mh."memberHoursPerPerson")
                / mh."mainAuthorsCount"
                / mh."yearsCount"
              , 2)
            ELSE
              -- Thành viên
              ROUND(mh."memberHoursPerPerson" / mh."yearsCount", 2)
          END AS "standardHoursPerYear"
        FROM member_hours_calc mh
      )
      SELECT
        ch."participantId" AS "visitingLecturerId",
        ch."fullName",
        ch."code",
        ch."isExternal",
        ROUND(SUM(ch."standardHoursPerYear"), 2) AS "totalStandardHours",
        COUNT(*) AS "researchCount",
        COUNT(*) FILTER (WHERE ch."isMainAuthor") AS "asMainAuthorCount",
        COUNT(*) FILTER (WHERE NOT ch."isMainAuthor") AS "asMemberCount"
      FROM calculated_hours ch
      GROUP BY ch."participantId", ch."fullName", ch."code", ch."isExternal"
      ORDER BY "totalStandardHours" DESC
    `;

    return this.dataSource.query(query);
  }

  /**
   * Thống kê tổng hợp giờ chuẩn cho TẤT CẢ thành viên (cả trong và ngoài học viện)
   * Có thể lọc theo năm học, loại nghiên cứu, khoa/phòng ban
   */
  async getStandardHoursStatsByAllParticipants(): Promise<any[]> {
    const yearFilter = this.filters.academicYearId
      ? `AND EXISTS (
          SELECT 1 FROM tbl_scientific_research_academic_years sray
          WHERE sray.scientific_research_id = sr.id
          AND sray.academic_year_id = '${this.filters.academicYearId}'
        )`
      : '';

    const typeFilter = this.filters.typeId
      ? `AND (sr.type_id = '${this.filters.typeId}' OR srt.parent_id = '${this.filters.typeId}')`
      : '';

    const facultyFilter = this.filters.facultyDepartmentId
      ? Array.isArray(this.filters.facultyDepartmentId)
        ? `AND sr.faculty_department_id IN (${this.filters.facultyDepartmentId.map((id) => `'${id}'`).join(',')})`
        : `AND sr.faculty_department_id = '${this.filters.facultyDepartmentId}'`
      : '';

    const query = `
      WITH research_data AS (
        SELECT
          sr.id AS "scientificResearchId",
          sr.name AS "scientificResearchName",
          srt.standard_hours AS "typeStandardHours",
          -- Kiểm tra divideEqually từ type parent
          COALESCE(srtp.divide_equally, false) AS "divideEqually",

          -- Đếm tác giả chính (cả trong và ngoài)
          (
            SELECT COUNT(*)::int FROM tbl_scientific_research_main_authors ma
            WHERE ma.scientific_research_id = sr.id
          ) + (
            SELECT COUNT(*)::int FROM tbl_scientific_research_external_main_authors mae
            WHERE mae.scientific_research_id = sr.id
          ) AS "mainAuthorsCount",

          -- Đếm thành viên (cả trong và ngoài)
          (
            SELECT COUNT(*)::int FROM tbl_scientific_research_members m
            WHERE m.scientific_research_id = sr.id
          ) + (
            SELECT COUNT(*)::int FROM tbl_scientific_research_external_members me
            WHERE me.scientific_research_id = sr.id
          ) AS "membersCount",

          -- Đếm số năm
          GREATEST((
            SELECT COUNT(*)::int FROM tbl_scientific_research_academic_years ay
            WHERE ay.scientific_research_id = sr.id
          ), 1) AS "yearsCount"

        FROM tbl_scientific_research sr
        LEFT JOIN tbl_scientific_research_types srt ON srt.id = sr.type_id
        LEFT JOIN tbl_scientific_research_types srtp ON srtp.id = srt.parent_id
        WHERE sr.deleted_at IS NULL
        ${yearFilter}
        ${typeFilter}
        ${facultyFilter}
      ),
      -- Lấy tất cả tác giả chính trong học viện
      internal_main_authors AS (
        SELECT
          u.id AS "participantId",
          u.full_name AS "fullName",
          u.code AS "code",
          rd."scientificResearchId",
          rd."typeStandardHours",
          rd."divideEqually",
          rd."mainAuthorsCount",
          rd."membersCount",
          rd."yearsCount",
          TRUE AS "isMainAuthor",
          FALSE AS "isExternal"
        FROM research_data rd
        INNER JOIN tbl_scientific_research_main_authors srma
          ON srma.scientific_research_id = rd."scientificResearchId"
        INNER JOIN tbl_users u ON u.id = srma.user_id
      ),
      -- Lấy tất cả thành viên trong học viện
      internal_members AS (
        SELECT
          u.id AS "participantId",
          u.full_name AS "fullName",
          u.code AS "code",
          rd."scientificResearchId",
          rd."typeStandardHours",
          rd."divideEqually",
          rd."mainAuthorsCount",
          rd."membersCount",
          rd."yearsCount",
          FALSE AS "isMainAuthor",
          FALSE AS "isExternal"
        FROM research_data rd
        INNER JOIN tbl_scientific_research_members srm
          ON srm.scientific_research_id = rd."scientificResearchId"
        INNER JOIN tbl_users u ON u.id = srm.user_id
      ),
      -- Lấy tất cả tác giả chính ngoài học viện
      external_main_authors AS (
        SELECT
          vl.id AS "participantId",
          vl.full_name AS "fullName",
          vl.code AS "code",
          rd."scientificResearchId",
          rd."typeStandardHours",
          rd."divideEqually",
          rd."mainAuthorsCount",
          rd."membersCount",
          rd."yearsCount",
          TRUE AS "isMainAuthor",
          TRUE AS "isExternal"
        FROM research_data rd
        INNER JOIN tbl_scientific_research_external_main_authors sremaa
          ON sremaa.scientific_research_id = rd."scientificResearchId"
        INNER JOIN tbl_visiting_lecturers vl ON vl.id = sremaa.visiting_lecturer_id
      ),
      -- Lấy tất cả thành viên ngoài học viện
      external_members AS (
        SELECT
          vl.id AS "participantId",
          vl.full_name AS "fullName",
          vl.code AS "code",
          rd."scientificResearchId",
          rd."typeStandardHours",
          rd."divideEqually",
          rd."mainAuthorsCount",
          rd."membersCount",
          rd."yearsCount",
          FALSE AS "isMainAuthor",
          TRUE AS "isExternal"
        FROM research_data rd
        INNER JOIN tbl_scientific_research_external_members srem
          ON srem.scientific_research_id = rd."scientificResearchId"
        INNER JOIN tbl_visiting_lecturers vl ON vl.id = srem.visiting_lecturer_id
      ),
      -- Kết hợp tất cả
      all_participants AS (
        SELECT * FROM internal_main_authors
        UNION ALL
        SELECT * FROM internal_members
        UNION ALL
        SELECT * FROM external_main_authors
        UNION ALL
        SELECT * FROM external_members
      ),
      -- Tính giờ chuẩn mỗi thành viên trước (làm tròn để đảm bảo tổng = T)
      -- Nếu divideEqually = true: T/s, ngược lại theo công thức
      -- s = mainAuthorsCount + membersCount = tổng số thành viên
      member_hours_calc AS (
        SELECT
          ap.*,
          CASE
            -- divideEqually = true: chia đều cho tất cả
            WHEN ap."divideEqually" THEN 
              ROUND(ap."typeStandardHours" / GREATEST(ap."mainAuthorsCount" + ap."membersCount", 1), 2)
            WHEN ap."membersCount" = 0 THEN 0
            WHEN ap."mainAuthorsCount" + ap."membersCount" = 2 THEN ROUND(ap."typeStandardHours" / (3.0 * ap."membersCount"), 2)
            WHEN ap."mainAuthorsCount" + ap."membersCount" = 3 THEN ROUND(ap."typeStandardHours" / (2.0 * ap."membersCount"), 2)
            ELSE ROUND((2.0 * ap."typeStandardHours") / (3 * (ap."mainAuthorsCount" + ap."membersCount")), 2)
          END AS "memberHoursPerPerson"
        FROM all_participants ap
      ),
      -- Tính giờ chuẩn cho từng người (tổng chủ nhiệm = T - tổng thành viên)
      calculated_hours AS (
        SELECT
          mh."participantId",
          mh."fullName",
          mh."code",
          mh."scientificResearchId",
          mh."isMainAuthor",
          mh."isExternal",
          CASE
            -- divideEqually = true: tất cả đều được chia đều
            WHEN mh."divideEqually" THEN
              ROUND(mh."memberHoursPerPerson" / mh."yearsCount", 2)
            WHEN mh."isMainAuthor" THEN
              -- Chủ nhiệm: tổng = T - n×memberHoursPerPerson, chia đều
              ROUND(
                (mh."typeStandardHours" - mh."membersCount" * mh."memberHoursPerPerson")
                / mh."mainAuthorsCount"
                / mh."yearsCount"
              , 2)
            ELSE
              -- Thành viên
              ROUND(mh."memberHoursPerPerson" / mh."yearsCount", 2)
          END AS "standardHoursPerYear"
        FROM member_hours_calc mh
      )
      SELECT
        ch."participantId",
        ch."fullName",
        ch."code",
        ch."isExternal",
        ROUND(SUM(ch."standardHoursPerYear"), 2) AS "totalStandardHours",
        COUNT(*) AS "researchCount",
        COUNT(*) FILTER (WHERE ch."isMainAuthor") AS "asMainAuthorCount",
        COUNT(*) FILTER (WHERE NOT ch."isMainAuthor") AS "asMemberCount"
      FROM calculated_hours ch
      GROUP BY ch."participantId", ch."fullName", ch."code", ch."isExternal"
      ORDER BY ch."isExternal", "totalStandardHours" DESC
    `;

    return this.dataSource.query(query);
  }

  /**
   * Lấy danh sách NCKH của từng user trong học viện kèm giờ chuẩn
   * Trả về danh sách user với các NCKH đầy đủ thông tin mà họ tham gia
   */
  async getResearchListByUser(): Promise<any[]> {
    const yearFilter = this.filters.academicYearId
      ? `AND EXISTS (
          SELECT 1 FROM tbl_scientific_research_academic_years sray
          WHERE sray.scientific_research_id = sr.id
          AND sray.academic_year_id = '${this.filters.academicYearId}'
        )`
      : '';

    const typeFilter = this.filters.typeId
      ? `AND (sr.type_id = '${this.filters.typeId}' OR srt.parent_id = '${this.filters.typeId}')`
      : '';

    const facultyFilter = this.filters.facultyDepartmentId
      ? Array.isArray(this.filters.facultyDepartmentId)
        ? `AND sr.faculty_department_id IN (${this.filters.facultyDepartmentId.map((id) => `'${id}'`).join(',')})`
        : `AND sr.faculty_department_id = '${this.filters.facultyDepartmentId}'`
      : '';

    const query = `
      WITH research_data AS (
        SELECT
          sr.id AS "scientificResearchId",
          sr.name AS "scientificResearchName",
          sr.dynamic_fields AS "dynamicFields",
          srt.id AS "typeId",
          srt.name AS "typeName",
          srt.standard_hours AS "typeStandardHours",
          srtp.id AS "parentTypeId",
          srtp.name AS "parentTypeName",
          srtp.dynamic_fields_schema AS "parentDynamicFieldsSchema",
          COALESCE(srtp.divide_equally, false) AS "divideEqually",
          
          -- Faculty Department của NCKH
          fd.id AS "researchFacultyDepartmentId",
          fd.name AS "researchFacultyDepartmentName",
          fd.code AS "researchFacultyDepartmentCode",

          -- Academic Years
          (
            SELECT COALESCE(JSON_AGG(
              JSON_BUILD_OBJECT(
                'id', ay.id,
                'yearCode', ay.year_code
              ) ORDER BY ay.year_code
            ), '[]')
            FROM tbl_scientific_research_academic_years sray
            LEFT JOIN tbl_academic_years ay ON ay.id = sray.academic_year_id
            WHERE sray.scientific_research_id = sr.id
          ) AS "academicYears",

          -- Main Authors (Internal)
          (
            SELECT COALESCE(JSON_AGG(
              JSON_BUILD_OBJECT(
                'id', u.id,
                'fullName', u.full_name,
                'code', u.code,
                'email', u.email
              ) ORDER BY u.full_name
            ), '[]')
            FROM tbl_scientific_research_main_authors srma
            LEFT JOIN tbl_users u ON u.id = srma.user_id
            WHERE srma.scientific_research_id = sr.id
          ) AS "mainAuthors",

          -- External Main Authors
          (
            SELECT COALESCE(JSON_AGG(
              JSON_BUILD_OBJECT(
                'id', vl.id,
                'fullName', vl.full_name,
                'code', vl.code,
                'email', vl.email,
                'isExternal', true
              ) ORDER BY vl.full_name
            ), '[]')
            FROM tbl_scientific_research_external_main_authors sremaa
            LEFT JOIN tbl_visiting_lecturers vl ON vl.id = sremaa.visiting_lecturer_id
            WHERE sremaa.scientific_research_id = sr.id
          ) AS "externalMainAuthors",

          -- Members (Internal)
          (
            SELECT COALESCE(JSON_AGG(
              JSON_BUILD_OBJECT(
                'id', u.id,
                'fullName', u.full_name,
                'code', u.code,
                'email', u.email
              ) ORDER BY u.full_name
            ), '[]')
            FROM tbl_scientific_research_members srm
            LEFT JOIN tbl_users u ON u.id = srm.user_id
            WHERE srm.scientific_research_id = sr.id
          ) AS "members",

          -- External Members
          (
            SELECT COALESCE(JSON_AGG(
              JSON_BUILD_OBJECT(
                'id', vl.id,
                'fullName', vl.full_name,
                'code', vl.code,
                'email', vl.email,
                'isExternal', true
              ) ORDER BY vl.full_name
            ), '[]')
            FROM tbl_scientific_research_external_members srem
            LEFT JOIN tbl_visiting_lecturers vl ON vl.id = srem.visiting_lecturer_id
            WHERE srem.scientific_research_id = sr.id
          ) AS "externalMembers",

          (
            SELECT COUNT(*)::int FROM tbl_scientific_research_main_authors ma
            WHERE ma.scientific_research_id = sr.id
          ) + (
            SELECT COUNT(*)::int FROM tbl_scientific_research_external_main_authors mae
            WHERE mae.scientific_research_id = sr.id
          ) AS "mainAuthorsCount",

          (
            SELECT COUNT(*)::int FROM tbl_scientific_research_members m
            WHERE m.scientific_research_id = sr.id
          ) + (
            SELECT COUNT(*)::int FROM tbl_scientific_research_external_members me
            WHERE me.scientific_research_id = sr.id
          ) AS "membersCount",

          GREATEST((
            SELECT COUNT(*)::int FROM tbl_scientific_research_academic_years ay
            WHERE ay.scientific_research_id = sr.id
          ), 1) AS "yearsCount"

        FROM tbl_scientific_research sr
        LEFT JOIN tbl_scientific_research_types srt ON srt.id = sr.type_id
        LEFT JOIN tbl_scientific_research_types srtp ON srtp.id = srt.parent_id
        LEFT JOIN tbl_faculty_departments fd ON fd.id = sr.faculty_department_id
        WHERE sr.deleted_at IS NULL
        ${yearFilter}
        ${typeFilter}
        ${facultyFilter}
      ),
      main_authors AS (
        SELECT
          u.id AS "userId",
          u.full_name AS "fullName",
          u.code AS "code",
          ufd.id AS "facultyDepartmentId",
          ufd.name AS "facultyDepartmentName",
          rd.*,
          TRUE AS "isMainAuthor"
        FROM research_data rd
        INNER JOIN tbl_scientific_research_main_authors srma
          ON srma.scientific_research_id = rd."scientificResearchId"
        INNER JOIN tbl_users u ON u.id = srma.user_id
        LEFT JOIN tbl_faculty_departments ufd ON ufd.id = u.faculty_department_id
      ),
      members AS (
        SELECT
          u.id AS "userId",
          u.full_name AS "fullName",
          u.code AS "code",
          ufd.id AS "facultyDepartmentId",
          ufd.name AS "facultyDepartmentName",
          rd.*,
          FALSE AS "isMainAuthor"
        FROM research_data rd
        INNER JOIN tbl_scientific_research_members srm
          ON srm.scientific_research_id = rd."scientificResearchId"
        INNER JOIN tbl_users u ON u.id = srm.user_id
        LEFT JOIN tbl_faculty_departments ufd ON ufd.id = u.faculty_department_id
      ),
      all_participants AS (
        SELECT * FROM main_authors
        UNION ALL
        SELECT * FROM members
      ),
      member_hours_calc AS (
        SELECT
          ap.*,
          CASE
            WHEN ap."divideEqually" THEN 
              ROUND(ap."typeStandardHours" / GREATEST(ap."mainAuthorsCount" + ap."membersCount", 1), 2)
            WHEN ap."membersCount" = 0 THEN 0
            WHEN ap."mainAuthorsCount" + ap."membersCount" = 2 THEN ROUND(ap."typeStandardHours" / (3.0 * ap."membersCount"), 2)
            WHEN ap."mainAuthorsCount" + ap."membersCount" = 3 THEN ROUND(ap."typeStandardHours" / (2.0 * ap."membersCount"), 2)
            ELSE ROUND((2.0 * ap."typeStandardHours") / (3 * (ap."mainAuthorsCount" + ap."membersCount")), 2)
          END AS "memberHoursPerPerson"
        FROM all_participants ap
      ),
      calculated_hours AS (
        SELECT
          mh."userId",
          mh."fullName",
          mh."code",
          mh."facultyDepartmentId",
          mh."facultyDepartmentName",
          mh."scientificResearchId",
          mh."scientificResearchName",
          mh."dynamicFields",
          mh."typeId",
          mh."typeName",
          mh."typeStandardHours",
          mh."parentTypeId",
          mh."parentTypeName",
          mh."parentDynamicFieldsSchema",
          mh."researchFacultyDepartmentId",
          mh."researchFacultyDepartmentName",
          mh."researchFacultyDepartmentCode",
          mh."academicYears",
          mh."mainAuthors",
          mh."externalMainAuthors",
          mh."members",
          mh."externalMembers",
          mh."mainAuthorsCount",
          mh."membersCount",
          mh."yearsCount",
          mh."isMainAuthor",
          CASE
            WHEN mh."divideEqually" THEN
              ROUND(mh."memberHoursPerPerson" / mh."yearsCount", 2)
            WHEN mh."isMainAuthor" THEN
              ROUND(
                (mh."typeStandardHours" - mh."membersCount" * mh."memberHoursPerPerson")
                / mh."mainAuthorsCount"
                / mh."yearsCount"
              , 2)
            ELSE
              ROUND(mh."memberHoursPerPerson" / mh."yearsCount", 2)
          END AS "standardHoursPerYear"
        FROM member_hours_calc mh
      )
      SELECT
        ch."userId",
        ch."fullName",
        ch."code",
        ch."facultyDepartmentId",
        ch."facultyDepartmentName",
        ROUND(SUM(ch."standardHoursPerYear"), 2) AS "totalStandardHours",
        COUNT(*) AS "researchCount",
        COUNT(*) FILTER (WHERE ch."isMainAuthor") AS "asMainAuthorCount",
        COUNT(*) FILTER (WHERE NOT ch."isMainAuthor") AS "asMemberCount",
        JSON_AGG(
          JSON_BUILD_OBJECT(
            'scientificResearchId', ch."scientificResearchId",
            'scientificResearchName', ch."scientificResearchName",
            'dynamicFields', ch."dynamicFields",
            'type', JSON_BUILD_OBJECT(
              'id', ch."typeId",
              'name', ch."typeName",
              'standardHours', ch."typeStandardHours",
              'parent', JSON_BUILD_OBJECT(
                'id', ch."parentTypeId",
                'name', ch."parentTypeName",
                'dynamicFieldsSchema', ch."parentDynamicFieldsSchema"
              )
            ),
            'facultyDepartment', CASE WHEN ch."researchFacultyDepartmentId" IS NOT NULL THEN
              JSON_BUILD_OBJECT(
                'id', ch."researchFacultyDepartmentId",
                'name', ch."researchFacultyDepartmentName",
                'code', ch."researchFacultyDepartmentCode"
              )
            ELSE NULL END,
            'academicYears', ch."academicYears",
            'mainAuthors', ch."mainAuthors",
            'externalMainAuthors', ch."externalMainAuthors",
            'members', ch."members",
            'externalMembers', ch."externalMembers",
            'isMainAuthor', ch."isMainAuthor",
            'standardHoursPerYear', ch."standardHoursPerYear",
            'totalMembersCount', ch."mainAuthorsCount" + ch."membersCount",
            'yearsCount', ch."yearsCount"
          ) ORDER BY ch."scientificResearchName"
        ) AS "researches"
      FROM calculated_hours ch
      GROUP BY ch."userId", ch."fullName", ch."code", ch."facultyDepartmentId", ch."facultyDepartmentName"
      ORDER BY "totalStandardHours" DESC
    `;

    return this.dataSource.query(query);
  }

  /**
   * Lấy danh sách NCKH của từng visiting lecturer (ngoài học viện) kèm giờ chuẩn
   * Trả về danh sách visiting lecturer với các NCKH đầy đủ thông tin mà họ tham gia
   */
  async getResearchListByExternalUser(): Promise<any[]> {
    const yearFilter = this.filters.academicYearId
      ? `AND EXISTS (
          SELECT 1 FROM tbl_scientific_research_academic_years sray
          WHERE sray.scientific_research_id = sr.id
          AND sray.academic_year_id = '${this.filters.academicYearId}'
        )`
      : '';

    const typeFilter = this.filters.typeId
      ? `AND (sr.type_id = '${this.filters.typeId}' OR srt.parent_id = '${this.filters.typeId}')`
      : '';

    const facultyFilter = this.filters.facultyDepartmentId
      ? Array.isArray(this.filters.facultyDepartmentId)
        ? `AND sr.faculty_department_id IN (${this.filters.facultyDepartmentId.map((id) => `'${id}'`).join(',')})`
        : `AND sr.faculty_department_id = '${this.filters.facultyDepartmentId}'`
      : '';

    const query = `
      WITH research_data AS (
        SELECT
          sr.id AS "scientificResearchId",
          sr.name AS "scientificResearchName",
          sr.dynamic_fields AS "dynamicFields",
          srt.id AS "typeId",
          srt.name AS "typeName",
          srt.standard_hours AS "typeStandardHours",
          srtp.id AS "parentTypeId",
          srtp.name AS "parentTypeName",
          srtp.dynamic_fields_schema AS "parentDynamicFieldsSchema",
          COALESCE(srtp.divide_equally, false) AS "divideEqually",
          
          -- Faculty Department của NCKH
          fd.id AS "researchFacultyDepartmentId",
          fd.name AS "researchFacultyDepartmentName",
          fd.code AS "researchFacultyDepartmentCode",

          -- Academic Years
          (
            SELECT COALESCE(JSON_AGG(
              JSON_BUILD_OBJECT(
                'id', ay.id,
                'yearCode', ay.year_code
              ) ORDER BY ay.year_code
            ), '[]')
            FROM tbl_scientific_research_academic_years sray
            LEFT JOIN tbl_academic_years ay ON ay.id = sray.academic_year_id
            WHERE sray.scientific_research_id = sr.id
          ) AS "academicYears",

          -- Main Authors (Internal)
          (
            SELECT COALESCE(JSON_AGG(
              JSON_BUILD_OBJECT(
                'id', u.id,
                'fullName', u.full_name,
                'code', u.code,
                'email', u.email
              ) ORDER BY u.full_name
            ), '[]')
            FROM tbl_scientific_research_main_authors srma
            LEFT JOIN tbl_users u ON u.id = srma.user_id
            WHERE srma.scientific_research_id = sr.id
          ) AS "mainAuthors",

          -- External Main Authors
          (
            SELECT COALESCE(JSON_AGG(
              JSON_BUILD_OBJECT(
                'id', vl.id,
                'fullName', vl.full_name,
                'code', vl.code,
                'email', vl.email,
                'isExternal', true
              ) ORDER BY vl.full_name
            ), '[]')
            FROM tbl_scientific_research_external_main_authors sremaa
            LEFT JOIN tbl_visiting_lecturers vl ON vl.id = sremaa.visiting_lecturer_id
            WHERE sremaa.scientific_research_id = sr.id
          ) AS "externalMainAuthors",

          -- Members (Internal)
          (
            SELECT COALESCE(JSON_AGG(
              JSON_BUILD_OBJECT(
                'id', u.id,
                'fullName', u.full_name,
                'code', u.code,
                'email', u.email
              ) ORDER BY u.full_name
            ), '[]')
            FROM tbl_scientific_research_members srm
            LEFT JOIN tbl_users u ON u.id = srm.user_id
            WHERE srm.scientific_research_id = sr.id
          ) AS "members",

          -- External Members
          (
            SELECT COALESCE(JSON_AGG(
              JSON_BUILD_OBJECT(
                'id', vl.id,
                'fullName', vl.full_name,
                'code', vl.code,
                'email', vl.email,
                'isExternal', true
              ) ORDER BY vl.full_name
            ), '[]')
            FROM tbl_scientific_research_external_members srem
            LEFT JOIN tbl_visiting_lecturers vl ON vl.id = srem.visiting_lecturer_id
            WHERE srem.scientific_research_id = sr.id
          ) AS "externalMembers",

          (
            SELECT COUNT(*)::int FROM tbl_scientific_research_main_authors ma
            WHERE ma.scientific_research_id = sr.id
          ) + (
            SELECT COUNT(*)::int FROM tbl_scientific_research_external_main_authors mae
            WHERE mae.scientific_research_id = sr.id
          ) AS "mainAuthorsCount",

          (
            SELECT COUNT(*)::int FROM tbl_scientific_research_members m
            WHERE m.scientific_research_id = sr.id
          ) + (
            SELECT COUNT(*)::int FROM tbl_scientific_research_external_members me
            WHERE me.scientific_research_id = sr.id
          ) AS "membersCount",

          GREATEST((
            SELECT COUNT(*)::int FROM tbl_scientific_research_academic_years ay
            WHERE ay.scientific_research_id = sr.id
          ), 1) AS "yearsCount"

        FROM tbl_scientific_research sr
        LEFT JOIN tbl_scientific_research_types srt ON srt.id = sr.type_id
        LEFT JOIN tbl_scientific_research_types srtp ON srtp.id = srt.parent_id
        LEFT JOIN tbl_faculty_departments fd ON fd.id = sr.faculty_department_id
        WHERE sr.deleted_at IS NULL
        ${yearFilter}
        ${typeFilter}
        ${facultyFilter}
      ),
      external_main_authors AS (
        SELECT
          vl.id AS "visitingLecturerId",
          vl.full_name AS "fullName",
          vl.code AS "code",
          vlfd.id AS "facultyDepartmentId",
          vlfd.name AS "facultyDepartmentName",
          rd.*,
          TRUE AS "isMainAuthor"
        FROM research_data rd
        INNER JOIN tbl_scientific_research_external_main_authors sremaa
          ON sremaa.scientific_research_id = rd."scientificResearchId"
        INNER JOIN tbl_visiting_lecturers vl ON vl.id = sremaa.visiting_lecturer_id
        LEFT JOIN tbl_faculty_departments vlfd ON vlfd.id = vl.faculty_department_id
      ),
      external_members AS (
        SELECT
          vl.id AS "visitingLecturerId",
          vl.full_name AS "fullName",
          vl.code AS "code",
          vlfd.id AS "facultyDepartmentId",
          vlfd.name AS "facultyDepartmentName",
          rd.*,
          FALSE AS "isMainAuthor"
        FROM research_data rd
        INNER JOIN tbl_scientific_research_external_members srem
          ON srem.scientific_research_id = rd."scientificResearchId"
        INNER JOIN tbl_visiting_lecturers vl ON vl.id = srem.visiting_lecturer_id
        LEFT JOIN tbl_faculty_departments vlfd ON vlfd.id = vl.faculty_department_id
      ),
      all_external_participants AS (
        SELECT * FROM external_main_authors
        UNION ALL
        SELECT * FROM external_members
      ),
      member_hours_calc AS (
        SELECT
          ap.*,
          CASE
            WHEN ap."divideEqually" THEN 
              ROUND(ap."typeStandardHours" / GREATEST(ap."mainAuthorsCount" + ap."membersCount", 1), 2)
            WHEN ap."membersCount" = 0 THEN 0
            WHEN ap."mainAuthorsCount" + ap."membersCount" = 2 THEN ROUND(ap."typeStandardHours" / (3.0 * ap."membersCount"), 2)
            WHEN ap."mainAuthorsCount" + ap."membersCount" = 3 THEN ROUND(ap."typeStandardHours" / (2.0 * ap."membersCount"), 2)
            ELSE ROUND((2.0 * ap."typeStandardHours") / (3 * (ap."mainAuthorsCount" + ap."membersCount")), 2)
          END AS "memberHoursPerPerson"
        FROM all_external_participants ap
      ),
      calculated_hours AS (
        SELECT
          mh."visitingLecturerId",
          mh."fullName",
          mh."code",
          mh."facultyDepartmentId",
          mh."facultyDepartmentName",
          mh."scientificResearchId",
          mh."scientificResearchName",
          mh."dynamicFields",
          mh."typeId",
          mh."typeName",
          mh."typeStandardHours",
          mh."parentTypeId",
          mh."parentTypeName",
          mh."parentDynamicFieldsSchema",
          mh."researchFacultyDepartmentId",
          mh."researchFacultyDepartmentName",
          mh."researchFacultyDepartmentCode",
          mh."academicYears",
          mh."mainAuthors",
          mh."externalMainAuthors",
          mh."members",
          mh."externalMembers",
          mh."mainAuthorsCount",
          mh."membersCount",
          mh."yearsCount",
          mh."isMainAuthor",
          CASE
            WHEN mh."divideEqually" THEN
              ROUND(mh."memberHoursPerPerson" / mh."yearsCount", 2)
            WHEN mh."isMainAuthor" THEN
              ROUND(
                (mh."typeStandardHours" - mh."membersCount" * mh."memberHoursPerPerson")
                / mh."mainAuthorsCount"
                / mh."yearsCount"
              , 2)
            ELSE
              ROUND(mh."memberHoursPerPerson" / mh."yearsCount", 2)
          END AS "standardHoursPerYear"
        FROM member_hours_calc mh
      )
      SELECT
        ch."visitingLecturerId",
        ch."fullName",
        ch."code",
        ch."facultyDepartmentId",
        ch."facultyDepartmentName",
        ROUND(SUM(ch."standardHoursPerYear"), 2) AS "totalStandardHours",
        COUNT(*) AS "researchCount",
        COUNT(*) FILTER (WHERE ch."isMainAuthor") AS "asMainAuthorCount",
        COUNT(*) FILTER (WHERE NOT ch."isMainAuthor") AS "asMemberCount",
        JSON_AGG(
          JSON_BUILD_OBJECT(
            'scientificResearchId', ch."scientificResearchId",
            'scientificResearchName', ch."scientificResearchName",
            'dynamicFields', ch."dynamicFields",
            'type', JSON_BUILD_OBJECT(
              'id', ch."typeId",
              'name', ch."typeName",
              'standardHours', ch."typeStandardHours",
              'parent', JSON_BUILD_OBJECT(
                'id', ch."parentTypeId",
                'name', ch."parentTypeName",
                'dynamicFieldsSchema', ch."parentDynamicFieldsSchema"
              )
            ),
            'facultyDepartment', CASE WHEN ch."researchFacultyDepartmentId" IS NOT NULL THEN
              JSON_BUILD_OBJECT(
                'id', ch."researchFacultyDepartmentId",
                'name', ch."researchFacultyDepartmentName",
                'code', ch."researchFacultyDepartmentCode"
              )
            ELSE NULL END,
            'academicYears', ch."academicYears",
            'mainAuthors', ch."mainAuthors",
            'externalMainAuthors', ch."externalMainAuthors",
            'members', ch."members",
            'externalMembers', ch."externalMembers",
            'isMainAuthor', ch."isMainAuthor",
            'standardHoursPerYear', ch."standardHoursPerYear",
            'totalMembersCount', ch."mainAuthorsCount" + ch."membersCount",
            'yearsCount', ch."yearsCount"
          ) ORDER BY ch."scientificResearchName"
        ) AS "researches"
      FROM calculated_hours ch
      GROUP BY ch."visitingLecturerId", ch."fullName", ch."code", ch."facultyDepartmentId", ch."facultyDepartmentName"
      ORDER BY "totalStandardHours" DESC
    `;

    return this.dataSource.query(query);
  }

  /**
   * Thống kê tổng hợp theo loại nghiên cứu
   */
  async getStatsByType(): Promise<any[]> {
    const yearFilter = this.filters.academicYearId
      ? `AND EXISTS (
          SELECT 1 FROM tbl_scientific_research_academic_years sray
          WHERE sray.scientific_research_id = sr.id
          AND sray.academic_year_id = '${this.filters.academicYearId}'
        )`
      : '';

    const facultyFilter = this.filters.facultyDepartmentId
      ? Array.isArray(this.filters.facultyDepartmentId)
        ? `AND sr.faculty_department_id IN (${this.filters.facultyDepartmentId.map((id) => `'${id}'`).join(',')})`
        : `AND sr.faculty_department_id = '${this.filters.facultyDepartmentId}'`
      : '';

    const query = `
      WITH research_data AS (
        SELECT
          sr.id,
          srt.id AS "typeId",
          srt.name AS "typeName",
          srtp.id AS "parentTypeId",
          srtp.name AS "parentTypeName",
          srt.standard_hours AS "typeStandardHours",

          -- Đếm số năm
          GREATEST((
            SELECT COUNT(*)::int FROM tbl_scientific_research_academic_years ay
            WHERE ay.scientific_research_id = sr.id
          ), 1) AS "yearsCount"

        FROM tbl_scientific_research sr
        LEFT JOIN tbl_scientific_research_types srt ON srt.id = sr.type_id
        LEFT JOIN tbl_scientific_research_types srtp ON srtp.id = srt.parent_id
        WHERE sr.deleted_at IS NULL
        ${yearFilter}
        ${facultyFilter}
      )
      SELECT
        rd."parentTypeId",
        rd."parentTypeName",
        rd."typeId",
        rd."typeName",
        COUNT(*) AS "researchCount",
        ROUND(SUM(rd."typeStandardHours" / rd."yearsCount"), 2) AS "totalStandardHoursPerYear",
        ROUND(SUM(rd."typeStandardHours"), 2) AS "totalStandardHours"
      FROM research_data rd
      GROUP BY rd."parentTypeId", rd."parentTypeName", rd."typeId", rd."typeName"
      ORDER BY rd."parentTypeName", rd."typeName"
    `;

    return this.dataSource.query(query);
  }

  /**
   * Thống kê tổng hợp theo khoa/phòng ban
   *
   * Logic:
   * - Nếu type có withFacultyDepartment = true: thống kê theo khoa của ScientificResearch
   * - Nếu withFacultyDepartment = false: thống kê theo khoa của TẤT CẢ thành viên
   *   (một ScientificResearch được tính cho nhiều khoa nếu thành viên thuộc nhiều khoa khác nhau)
   * - Nếu divideEqually = true: chia đều giờ chuẩn cho tất cả thành viên
   */
  async getStatsByFacultyDepartment(): Promise<any[]> {
    const yearFilter = this.filters.academicYearId
      ? `AND EXISTS (
          SELECT 1 FROM tbl_scientific_research_academic_years sray
          WHERE sray.scientific_research_id = sr.id
          AND sray.academic_year_id = '${this.filters.academicYearId}'
        )`
      : '';

    const typeFilter = this.filters.typeId
      ? `AND (sr.type_id = '${this.filters.typeId}' OR srt.parent_id = '${this.filters.typeId}')`
      : '';

    const query = `
      WITH research_base AS (
        SELECT
          sr.id AS "scientificResearchId",
          sr.name AS "scientificResearchName",
          sr.faculty_department_id AS "researchFacultyDepartmentId",
          srt.standard_hours AS "typeStandardHours",
          -- Kiểm tra withFacultyDepartment từ type (ưu tiên parent)
          COALESCE(srtp.with_faculty_department, false) AS "withFacultyDepartment",
          -- Kiểm tra divideEqually từ type parent
          COALESCE(srtp.divide_equally, false) AS "divideEqually",

          -- Đếm tác giả chính (cả trong và ngoài)
          (
            SELECT COUNT(*)::int FROM tbl_scientific_research_main_authors ma
            WHERE ma.scientific_research_id = sr.id
          ) + (
            SELECT COUNT(*)::int FROM tbl_scientific_research_external_main_authors mae
            WHERE mae.scientific_research_id = sr.id
          ) AS "mainAuthorsCount",

          -- Đếm thành viên (cả trong và ngoài)
          (
            SELECT COUNT(*)::int FROM tbl_scientific_research_members m
            WHERE m.scientific_research_id = sr.id
          ) + (
            SELECT COUNT(*)::int FROM tbl_scientific_research_external_members me
            WHERE me.scientific_research_id = sr.id
          ) AS "membersCount",

          -- Đếm số năm
          GREATEST((
            SELECT COUNT(*)::int FROM tbl_scientific_research_academic_years ay
            WHERE ay.scientific_research_id = sr.id
          ), 1) AS "yearsCount"

        FROM tbl_scientific_research sr
        LEFT JOIN tbl_scientific_research_types srt ON srt.id = sr.type_id
        LEFT JOIN tbl_scientific_research_types srtp ON srtp.id = srt.parent_id
        WHERE sr.deleted_at IS NULL
        ${yearFilter}
        ${typeFilter}
      ),
      -- TH1: withFacultyDepartment = true -> TẤT CẢ giờ chuẩn gán cho khoa của research
      -- Cần liệt kê TẤT CẢ tác giả/thành viên (bất kể khoa nào) và gán cho khoa của research
      research_faculty_main_authors AS (
        SELECT
          rb."scientificResearchId",
          rb."researchFacultyDepartmentId" AS "facultyDepartmentId",
          rb."typeStandardHours",
          rb."divideEqually",
          rb."mainAuthorsCount",
          rb."membersCount",
          rb."yearsCount",
          TRUE AS "isMainAuthor",
          1 AS "participantCount"
        FROM research_base rb
        INNER JOIN tbl_scientific_research_main_authors srma
          ON srma.scientific_research_id = rb."scientificResearchId"
        WHERE rb."withFacultyDepartment" = TRUE
        AND rb."researchFacultyDepartmentId" IS NOT NULL
      ),
      research_faculty_members AS (
        SELECT
          rb."scientificResearchId",
          rb."researchFacultyDepartmentId" AS "facultyDepartmentId",
          rb."typeStandardHours",
          rb."divideEqually",
          rb."mainAuthorsCount",
          rb."membersCount",
          rb."yearsCount",
          FALSE AS "isMainAuthor",
          1 AS "participantCount"
        FROM research_base rb
        INNER JOIN tbl_scientific_research_members srm
          ON srm.scientific_research_id = rb."scientificResearchId"
        WHERE rb."withFacultyDepartment" = TRUE
        AND rb."researchFacultyDepartmentId" IS NOT NULL
      ),
      research_faculty_external_main_authors AS (
        SELECT
          rb."scientificResearchId",
          rb."researchFacultyDepartmentId" AS "facultyDepartmentId",
          rb."typeStandardHours",
          rb."divideEqually",
          rb."mainAuthorsCount",
          rb."membersCount",
          rb."yearsCount",
          TRUE AS "isMainAuthor",
          1 AS "participantCount"
        FROM research_base rb
        INNER JOIN tbl_scientific_research_external_main_authors sremaa
          ON sremaa.scientific_research_id = rb."scientificResearchId"
        WHERE rb."withFacultyDepartment" = TRUE
        AND rb."researchFacultyDepartmentId" IS NOT NULL
      ),
      research_faculty_external_members AS (
        SELECT
          rb."scientificResearchId",
          rb."researchFacultyDepartmentId" AS "facultyDepartmentId",
          rb."typeStandardHours",
          rb."divideEqually",
          rb."mainAuthorsCount",
          rb."membersCount",
          rb."yearsCount",
          FALSE AS "isMainAuthor",
          1 AS "participantCount"
        FROM research_base rb
        INNER JOIN tbl_scientific_research_external_members srem
          ON srem.scientific_research_id = rb."scientificResearchId"
        WHERE rb."withFacultyDepartment" = TRUE
        AND rb."researchFacultyDepartmentId" IS NOT NULL
      ),
      -- TH2: withFacultyDepartment = false -> lấy khoa từ thành viên
      -- Lấy tất cả tác giả chính trong học viện với khoa của họ
      internal_main_authors AS (
        SELECT
          rb."scientificResearchId",
          u.faculty_department_id AS "facultyDepartmentId",
          rb."typeStandardHours",
          rb."divideEqually",
          rb."mainAuthorsCount",
          rb."membersCount",
          rb."yearsCount",
          TRUE AS "isMainAuthor",
          1 AS "participantCount"
        FROM research_base rb
        INNER JOIN tbl_scientific_research_main_authors srma
          ON srma.scientific_research_id = rb."scientificResearchId"
        INNER JOIN tbl_users u ON u.id = srma.user_id
        WHERE rb."withFacultyDepartment" = FALSE
        AND u.faculty_department_id IS NOT NULL
      ),
      -- Lấy tất cả thành viên trong học viện với khoa của họ
      internal_members AS (
        SELECT
          rb."scientificResearchId",
          u.faculty_department_id AS "facultyDepartmentId",
          rb."typeStandardHours",
          rb."divideEqually",
          rb."mainAuthorsCount",
          rb."membersCount",
          rb."yearsCount",
          FALSE AS "isMainAuthor",
          1 AS "participantCount"
        FROM research_base rb
        INNER JOIN tbl_scientific_research_members srm
          ON srm.scientific_research_id = rb."scientificResearchId"
        INNER JOIN tbl_users u ON u.id = srm.user_id
        WHERE rb."withFacultyDepartment" = FALSE
        AND u.faculty_department_id IS NOT NULL
      ),
      -- Lấy tất cả tác giả chính ngoài học viện với khoa của họ
      external_main_authors AS (
        SELECT
          rb."scientificResearchId",
          vl.faculty_department_id AS "facultyDepartmentId",
          rb."typeStandardHours",
          rb."divideEqually",
          rb."mainAuthorsCount",
          rb."membersCount",
          rb."yearsCount",
          TRUE AS "isMainAuthor",
          1 AS "participantCount"
        FROM research_base rb
        INNER JOIN tbl_scientific_research_external_main_authors sremaa
          ON sremaa.scientific_research_id = rb."scientificResearchId"
        INNER JOIN tbl_visiting_lecturers vl ON vl.id = sremaa.visiting_lecturer_id
        WHERE rb."withFacultyDepartment" = FALSE
        AND vl.faculty_department_id IS NOT NULL
      ),
      -- Lấy tất cả thành viên ngoài học viện với khoa của họ
      external_members AS (
        SELECT
          rb."scientificResearchId",
          vl.faculty_department_id AS "facultyDepartmentId",
          rb."typeStandardHours",
          rb."divideEqually",
          rb."mainAuthorsCount",
          rb."membersCount",
          rb."yearsCount",
          FALSE AS "isMainAuthor",
          1 AS "participantCount"
        FROM research_base rb
        INNER JOIN tbl_scientific_research_external_members srem
          ON srem.scientific_research_id = rb."scientificResearchId"
        INNER JOIN tbl_visiting_lecturers vl ON vl.id = srem.visiting_lecturer_id
        WHERE rb."withFacultyDepartment" = FALSE
        AND vl.faculty_department_id IS NOT NULL
      ),
      -- Kết hợp tất cả
      all_faculty_participants AS (
        SELECT * FROM research_faculty_main_authors
        UNION ALL
        SELECT * FROM research_faculty_members
        UNION ALL
        SELECT * FROM research_faculty_external_main_authors
        UNION ALL
        SELECT * FROM research_faculty_external_members
        UNION ALL
        SELECT * FROM internal_main_authors
        UNION ALL
        SELECT * FROM internal_members
        UNION ALL
        SELECT * FROM external_main_authors
        UNION ALL
        SELECT * FROM external_members
      ),
      -- Tính giờ chuẩn cho mỗi người theo khoa
      calculated_hours AS (
        SELECT
          afp."scientificResearchId",
          afp."facultyDepartmentId",
          afp."isMainAuthor",
          afp."yearsCount",
          -- Tính giờ chuẩn mỗi thành viên
          CASE
            -- divideEqually = true: chia đều cho tất cả
            WHEN afp."divideEqually" THEN 
              ROUND(afp."typeStandardHours" / GREATEST(afp."mainAuthorsCount" + afp."membersCount", 1), 2)
            WHEN afp."membersCount" = 0 THEN 0
            WHEN afp."mainAuthorsCount" + afp."membersCount" = 2 THEN ROUND(afp."typeStandardHours" / (3.0 * afp."membersCount"), 2)
            WHEN afp."mainAuthorsCount" + afp."membersCount" = 3 THEN ROUND(afp."typeStandardHours" / (2.0 * afp."membersCount"), 2)
            ELSE ROUND((2.0 * afp."typeStandardHours") / (3 * (afp."mainAuthorsCount" + afp."membersCount")), 2)
          END AS "memberHoursPerPerson",
          afp."typeStandardHours",
          afp."divideEqually",
          afp."mainAuthorsCount",
          afp."membersCount"
        FROM all_faculty_participants afp
      ),
      -- Tính giờ chuẩn cho từng người
      person_hours AS (
        SELECT
          ch."scientificResearchId",
          ch."facultyDepartmentId",
          CASE
            -- divideEqually = true: tất cả đều được chia đều
            WHEN ch."divideEqually" THEN
              ROUND(ch."memberHoursPerPerson" / ch."yearsCount", 2)
            WHEN ch."isMainAuthor" THEN
              -- Chủ nhiệm: tổng = T - n×memberHoursPerPerson, chia đều
              ROUND(
                (ch."typeStandardHours" - ch."membersCount" * ch."memberHoursPerPerson")
                / ch."mainAuthorsCount"
                / ch."yearsCount"
              , 2)
            ELSE
              -- Thành viên
              ROUND(ch."memberHoursPerPerson" / ch."yearsCount", 2)
          END AS "standardHoursPerYear"
        FROM calculated_hours ch
      ),
      -- Gom theo khoa
      grouped_by_faculty AS (
        SELECT
          ph."facultyDepartmentId",
          COUNT(DISTINCT ph."scientificResearchId") AS "researchCount",
          ROUND(SUM(ph."standardHoursPerYear"), 2) AS "totalStandardHoursPerYear"
        FROM person_hours ph
        GROUP BY ph."facultyDepartmentId"
      )
      SELECT
        gbf."facultyDepartmentId",
        fd.name AS "facultyDepartmentName",
        fd.code AS "facultyDepartmentCode",
        gbf."researchCount",
        gbf."totalStandardHoursPerYear"
      FROM grouped_by_faculty gbf
      LEFT JOIN tbl_faculty_departments fd ON fd.id = gbf."facultyDepartmentId"
      ORDER BY fd.code
    `;

    return this.dataSource.query(query);
  }

  /**
   * Tạo filter where clause
   */
  private getFilterWhereClause(filters?: {
    scientificResearchId?: string;
    facultyDepartmentId?: string | string[];
  }): ScientificResearchFilterResult {
    const filterConditions: string[] = [];
    const whereParams: Record<string, any> = {};

    if (filters?.scientificResearchId) {
      filterConditions.push(`id = :scientificResearchId`);
      whereParams.scientificResearchId = filters.scientificResearchId;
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

    return {
      filterConditions,
      whereParams,
    };
  }

  private prefixFilterConditions(conditions: string, alias: string): string {
    if (!conditions) return conditions;
    return conditions.replace(
      /(\w+)\s*(=|IN)/g,
      (_m, col, op) => `${alias}.${col} ${op}`,
    );
  }

  /**
   * Build và trả về query builder
   */
  build(): SelectQueryBuilder<ScientificResearchEntity> {
    return this.queryBuilder;
  }

  /**
   * Thực thi query và trả về kết quả
   */
  async getMany(): Promise<any[]> {
    return this.queryBuilder.getRawMany();
  }

  /**
   * Thực thi query và trả về một kết quả
   */
  async getOne(): Promise<any> {
    return this.queryBuilder.getRawOne();
  }
}
