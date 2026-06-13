import { Injectable } from '@nestjs/common';
import { computeFullyApproved } from 'src/database/entities/approval-workflow-instance.entity';
import { PaginatedResult } from 'src/shared/dto/PaginationDto';
import { NormalizeNameUtils } from 'src/shared/utils/normalize-name';
import { DataSource } from 'typeorm';
import { LecturerSearchResult } from './commons.type';

@Injectable()
export class CommonsService {
  private readonly lecturerSimilarityThreshold = 0.85; // Ngưỡng similarity để coi là match, có thể điều chỉnh sau khi thử nghiệm thực tế
  private readonly GVM_KEYWORDS = ['giảng viên mời', 'gvm', 'gv mời'];

  constructor(private readonly dataSource: DataSource) {}

  async searchLecturerOrUser(keyword: string) {
    const q = keyword.trim();
    const minScore = 0.5;

    return this.dataSource.query(
      `
          SELECT *
          FROM (SELECT u.id,
                       u.full_name AS "fullName",
                       u.code,
                       'USER'      AS "sourceType",
                       GREATEST(
                               similarity(immutable_unaccent(lower(u.full_name)), immutable_unaccent(lower($1))),
                               similarity(immutable_unaccent(lower(u.code)), immutable_unaccent(lower($1)))
                       )           AS score
                FROM tbl_users u
                WHERE immutable_unaccent(lower(u.full_name)) ILIKE immutable_unaccent(lower('%' || $1 || '%'))
                   OR immutable_unaccent(lower(u.code)) ILIKE immutable_unaccent(lower('%' || $1 || '%'))
                   OR similarity(immutable_unaccent(lower(u.full_name)), immutable_unaccent(lower($1))) > $2
                   OR similarity(immutable_unaccent(lower(u.code)), immutable_unaccent(lower($1))) > $2

                UNION ALL

                SELECT vl.id,
                       CONCAT(vl.full_name, ' (GVM)') AS "fullName",
                       vl.code,
                       'VISITING_LECTURER'            AS "sourceType",
                       GREATEST(
                               similarity(immutable_unaccent(lower(vl.full_name)), immutable_unaccent(lower($1))),
                               similarity(immutable_unaccent(lower(vl.code)), immutable_unaccent(lower($1)))
                       )                              AS score
                FROM tbl_visiting_lecturers vl
                WHERE immutable_unaccent(lower(vl.full_name)) ILIKE immutable_unaccent(lower('%' || $1 || '%'))
                   OR immutable_unaccent(lower(vl.code)) ILIKE immutable_unaccent(lower('%' || $1 || '%'))
                   OR similarity(immutable_unaccent(lower(vl.full_name)), immutable_unaccent(lower($1))) > $2
                   OR similarity(immutable_unaccent(lower(vl.code)), immutable_unaccent(lower($1))) > $2) t
          ORDER BY t.score DESC, "fullName"
          LIMIT 50
      `,
      [q, minScore],
    );
  }

  async searchLecturersByKeywords(
    keyword: string,
    page = 1,
    limit = 50,
    searchText?: string,
  ): Promise<PaginatedResult<LecturerSearchResult>> {
    const offset = (page - 1) * limit;

    const parsedLecturers = NormalizeNameUtils.parseLecturerNames(keyword, true);
    const normalizedParsedLecturers = parsedLecturers
      .map((lecturer) => ({
        name: NormalizeNameUtils.normalizeLecturerName(lecturer.name),
        isVisiting: lecturer.isVisiting,
      }))
      .filter((lecturer) => lecturer.name);

    const hasGvmKeyword = normalizedParsedLecturers.some((lecturer) => this.isGvmKeyword(lecturer.name));
    const userKeywords = [
      ...new Set(
        normalizedParsedLecturers
          .filter((lecturer) => !lecturer.isVisiting && !this.isGvmKeyword(lecturer.name))
          .map((lecturer) => lecturer.name),
      ),
    ];
    const visitingKeywords = [
      ...new Set(
        normalizedParsedLecturers
          .filter((lecturer) => lecturer.isVisiting && !this.isGvmKeyword(lecturer.name))
          .map((lecturer) => lecturer.name),
      ),
    ];

    if (!hasGvmKeyword && userKeywords.length === 0 && visitingKeywords.length === 0) {
      return { data: [], meta: { page, limit, total: 0, totalPages: 0 } };
    }

    type Row = {
      is_visiting_lecturer: boolean;
      id: string;
      full_name: string;
      code: string;
      score: number;
      total_count: string;
      faculty_department_id: string | null;
      faculty_department_code: string | null;
      faculty_department_name: string | null;
    };

    const rows = await this.dataSource.query<Row[]>(
      `
        WITH
        user_input AS (
          SELECT immutable_unaccent(lower(trim(k))) AS normalized_keyword
          FROM unnest($1::text[]) AS t(k)
          WHERE trim(k) <> ''
        ),
        visiting_input AS (
          SELECT immutable_unaccent(lower(trim(k))) AS normalized_keyword
          FROM unnest($2::text[]) AS t(k)
          WHERE trim(k) <> ''
        ),
        similarity_candidates AS (
          SELECT
            FALSE           AS is_visiting_lecturer,
            u.id,
            u.full_name,
            u.code,
            fd.id           AS faculty_department_id,
            fd.code         AS faculty_department_code,
            fd.name         AS faculty_department_name,
            MAX(similarity(
              immutable_unaccent(lower(trim(u.full_name))),
              i.normalized_keyword
            ))              AS score
          FROM user_input i
          JOIN tbl_users u
            ON immutable_unaccent(lower(trim(u.full_name))) % i.normalized_keyword
            OR immutable_unaccent(lower(trim(u.full_name))) ILIKE '%' || i.normalized_keyword || '%'
            OR immutable_unaccent(lower(trim(u.full_name))) = i.normalized_keyword
          LEFT JOIN tbl_faculty_departments fd ON fd.id = u.faculty_department_id
          WHERE similarity(immutable_unaccent(lower(trim(u.full_name))), i.normalized_keyword)
                  > $3
            OR immutable_unaccent(lower(trim(u.full_name))) ILIKE '%' || i.normalized_keyword || '%'
            OR immutable_unaccent(lower(trim(u.full_name))) = i.normalized_keyword
          GROUP BY u.id, u.full_name, u.code, fd.id, fd.code, fd.name

          UNION ALL

          SELECT
            TRUE            AS is_visiting_lecturer,
            vl.id,
            vl.full_name,
            vl.code,
            fd.id           AS faculty_department_id,
            fd.code         AS faculty_department_code,
            fd.name         AS faculty_department_name,
            MAX(similarity(
              immutable_unaccent(lower(trim(vl.full_name))),
              i.normalized_keyword
            ))              AS score
          FROM visiting_input i
          JOIN tbl_visiting_lecturers vl
            ON immutable_unaccent(lower(trim(vl.full_name))) % i.normalized_keyword
            OR immutable_unaccent(lower(trim(vl.full_name))) ILIKE '%' || i.normalized_keyword || '%'
            OR immutable_unaccent(lower(trim(vl.full_name))) = i.normalized_keyword
          LEFT JOIN tbl_faculty_departments fd ON fd.id = vl.faculty_department_id
          WHERE similarity(immutable_unaccent(lower(trim(vl.full_name))), i.normalized_keyword)
                  > $3
            OR immutable_unaccent(lower(trim(vl.full_name))) ILIKE '%' || i.normalized_keyword || '%'
            OR immutable_unaccent(lower(trim(vl.full_name))) = i.normalized_keyword
          GROUP BY vl.id, vl.full_name, vl.code, fd.id, fd.code, fd.name
        ),

        gvm_candidates AS (
          SELECT
            TRUE    AS is_visiting_lecturer,
            vl.id,
            vl.full_name,
            vl.code,
            fd.id   AS faculty_department_id,
            fd.code AS faculty_department_code,
            fd.name AS faculty_department_name,
            0.0     AS score
          FROM tbl_visiting_lecturers vl
          LEFT JOIN tbl_faculty_departments fd ON fd.id = vl.faculty_department_id
          WHERE $4 = TRUE
        ),

        merged AS (
          SELECT DISTINCT ON (is_visiting_lecturer, id)
            is_visiting_lecturer,
            id,
            full_name,
            code,
            faculty_department_id,
            faculty_department_code,
            faculty_department_name,
            score
          FROM (
            SELECT * FROM similarity_candidates
            UNION ALL
            SELECT * FROM gvm_candidates
          ) combined
          ORDER BY is_visiting_lecturer, id, score DESC
        )

        SELECT
          is_visiting_lecturer,
          id,
          full_name,
          code,
          faculty_department_id,
          faculty_department_code,
          faculty_department_name,
          score,
          COUNT(*) OVER () AS total_count
        FROM merged
        WHERE $7::text IS NULL
          OR immutable_unaccent(lower(trim(full_name)))
                ILIKE '%' || immutable_unaccent(lower(trim($7::text))) || '%'
        ORDER BY score DESC, full_name
        LIMIT $5 OFFSET $6
    `,
      [
        userKeywords,
        visitingKeywords,
        this.lecturerSimilarityThreshold,
        hasGvmKeyword,
        limit,
        offset,
        searchText ?? null,
      ],
    );

    const total = rows.length > 0 ? Number(rows[0].total_count) : 0;

    const data: LecturerSearchResult[] = rows.map((row) => ({
      id: row.id,
      fullName: row.full_name,
      code: row.code,
      sourceType: row.is_visiting_lecturer ? 'VISITING_LECTURER' : 'USER',
      score: row.score,
      facultyDepartment: row.faculty_department_id
        ? {
            id: row.faculty_department_id,
            code: row.faculty_department_code!,
            name: row.faculty_department_name!,
          }
        : null,
    }));

    return {
      data,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async searchLecturersByKeywordsV2(
    keyword: string,
    page = 1,
    limit = 50,
    searchText?: string,
  ): Promise<PaginatedResult<LecturerSearchResult>> {
    const offset = (page - 1) * limit;

    const parsedLecturers = NormalizeNameUtils.parseLecturerNames(keyword, true);
    const normalizedKeywords = [
      ...new Set(
        parsedLecturers
          .map((lecturer) => NormalizeNameUtils.normalizeLecturerName(lecturer.name))
          .filter((name): name is string => !!name && !this.isGvmKeyword(name)),
      ),
    ];

    const hasGvmKeyword = parsedLecturers.some((lecturer) =>
      this.isGvmKeyword(NormalizeNameUtils.normalizeLecturerName(lecturer.name) ?? ''),
    );

    if (!hasGvmKeyword && normalizedKeywords.length === 0) {
      return { data: [], meta: { page, limit, total: 0, totalPages: 0 } };
    }

    type Row = {
      is_visiting_lecturer: boolean;
      id: string;
      full_name: string;
      code: string;
      score: number;
      total_count: string;
      faculty_department_id: string | null;
      faculty_department_code: string | null;
      faculty_department_name: string | null;
      approval_instance_id: string | null;
      approval_instance_resource_type: string | null;
      approval_instance_current_level: string | null;
      approval_instance_approval_status: string | null;
      approval_instance_status: string | null;
    };

    const rows = await this.dataSource.query<Row[]>(
      `
        WITH
          keywords AS (
            SELECT immutable_unaccent(lower(trim(k))) AS normalized_keyword
            FROM unnest($1::text[]) AS t(k)
            WHERE trim(k) <> ''
          ),
          similarity_candidates AS (
            SELECT
              FALSE           AS is_visiting_lecturer,
              u.id,
              u.full_name,
              u.code,
              fd.id           AS faculty_department_id,
              fd.code         AS faculty_department_code,
              fd.name         AS faculty_department_name,
              NULL::uuid      AS approval_instance_id,
              NULL::text      AS approval_instance_resource_type,
              NULL::text      AS approval_instance_current_level,
              NULL::text      AS approval_instance_approval_status,
              NULL::text      AS approval_instance_status,
              MAX(similarity(
                immutable_unaccent(lower(trim(u.full_name))),
                i.normalized_keyword
                  ))              AS score
            FROM keywords i
                   JOIN tbl_users u
                        ON immutable_unaccent(lower(trim(u.full_name))) % i.normalized_keyword
                          OR immutable_unaccent(lower(trim(u.full_name))) ILIKE '%' || i.normalized_keyword || '%'
                          OR immutable_unaccent(lower(trim(u.full_name))) = i.normalized_keyword
                   LEFT JOIN tbl_faculty_departments fd ON fd.id = u.faculty_department_id
            WHERE similarity(immutable_unaccent(lower(trim(u.full_name))), i.normalized_keyword) > $2
               OR immutable_unaccent(lower(trim(u.full_name))) ILIKE '%' || i.normalized_keyword || '%'
               OR immutable_unaccent(lower(trim(u.full_name))) = i.normalized_keyword
            GROUP BY u.id, u.full_name, u.code, fd.id, fd.code, fd.name

            UNION ALL

            SELECT
              TRUE            AS is_visiting_lecturer,
              vl.id,
              vl.full_name,
              vl.code,
              fd.id           AS faculty_department_id,
              fd.code         AS faculty_department_code,
              fd.name         AS faculty_department_name,
              awi.id          AS approval_instance_id,
              awi.resource_type::text     AS approval_instance_resource_type,
              awi.current_level::text     AS approval_instance_current_level,
              awi.approval_status::text   AS approval_instance_approval_status,
              awi.status::text            AS approval_instance_status,
              MAX(similarity(
                immutable_unaccent(lower(trim(vl.full_name))),
                i.normalized_keyword
                  ))              AS score
            FROM keywords i
                   JOIN tbl_visiting_lecturers vl
                        ON immutable_unaccent(lower(trim(vl.full_name))) % i.normalized_keyword
                          OR immutable_unaccent(lower(trim(vl.full_name))) ILIKE '%' || i.normalized_keyword || '%'
                          OR immutable_unaccent(lower(trim(vl.full_name))) = i.normalized_keyword
                   LEFT JOIN tbl_faculty_departments fd ON fd.id = vl.faculty_department_id
                   LEFT JOIN tbl_approval_workflow_instances awi ON awi.resource_id = vl.id
            WHERE similarity(immutable_unaccent(lower(trim(vl.full_name))), i.normalized_keyword) > $2
               OR immutable_unaccent(lower(trim(vl.full_name))) ILIKE '%' || i.normalized_keyword || '%'
               OR immutable_unaccent(lower(trim(vl.full_name))) = i.normalized_keyword
            GROUP BY vl.id, vl.full_name, vl.code, fd.id, fd.code, fd.name, awi.id, awi.resource_type, awi.current_level, awi.approval_status, awi.status
          ),

          gvm_candidates AS (
            SELECT
              TRUE    AS is_visiting_lecturer,
              vl.id,
              vl.full_name,
              vl.code,
              fd.id   AS faculty_department_id,
              fd.code AS faculty_department_code,
              fd.name AS faculty_department_name,
              awi.id          AS approval_instance_id,
              awi.resource_type::text     AS approval_instance_resource_type,
              awi.current_level::text     AS approval_instance_current_level,
              awi.approval_status::text   AS approval_instance_approval_status,
              awi.status::text            AS approval_instance_status,
              0.0     AS score
            FROM tbl_visiting_lecturers vl
                   LEFT JOIN tbl_faculty_departments fd ON fd.id = vl.faculty_department_id
                   LEFT JOIN tbl_approval_workflow_instances awi ON awi.resource_id = vl.id
            WHERE $3 = TRUE
          ),

          merged AS (
            SELECT DISTINCT ON (is_visiting_lecturer, id)
              is_visiting_lecturer,
              id,
              full_name,
              code,
              faculty_department_id,
              faculty_department_code,
              faculty_department_name,
              approval_instance_id,
              approval_instance_resource_type,
              approval_instance_current_level,
              approval_instance_approval_status,
              approval_instance_status,
              score
            FROM (
                   SELECT * FROM similarity_candidates
                   UNION ALL
                   SELECT * FROM gvm_candidates
                 ) combined
            ORDER BY is_visiting_lecturer, id, score DESC
          )

        SELECT
          is_visiting_lecturer,
          id,
          full_name,
          code,
          faculty_department_id,
          faculty_department_code,
          faculty_department_name,
          approval_instance_id,
          approval_instance_resource_type,
          approval_instance_current_level,
          approval_instance_approval_status,
          approval_instance_status,
          score,
          COUNT(*) OVER () AS total_count
        FROM merged
        WHERE $6::text IS NULL
           OR immutable_unaccent(lower(trim(full_name)))
          ILIKE '%' || immutable_unaccent(lower(trim($6::text))) || '%'
        ORDER BY score DESC, full_name
        LIMIT $4 OFFSET $5
      `,
      [normalizedKeywords, this.lecturerSimilarityThreshold, hasGvmKeyword, limit, offset, searchText ?? null],
    );

    const total = rows.length > 0 ? Number(rows[0].total_count) : 0;

    const data: LecturerSearchResult[] = rows.map((row) => ({
      id: row.id,
      fullName: row.full_name,
      code: row.code,
      sourceType: row.is_visiting_lecturer ? 'VISITING_LECTURER' : 'USER',
      score: row.score,
      facultyDepartment: row.faculty_department_id
        ? {
            id: row.faculty_department_id,
            code: row.faculty_department_code!,
            name: row.faculty_department_name!,
          }
        : null,
      approvalWorkflowInstance: row.approval_instance_id
        ? {
            id: row.approval_instance_id,
            resourceType: row.approval_instance_resource_type,
            currentLevel: Number(row.approval_instance_current_level) || 0,
            approvalStatus: row.approval_instance_approval_status,
            fullyApproved: computeFullyApproved(
              row.approval_instance_resource_type,
              Number(row.approval_instance_current_level) || 0,
            ),
            status: row.approval_instance_status,
          }
        : null,
    }));

    return {
      data,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  private isGvmKeyword(keyword: string): boolean {
    const normalized = NormalizeNameUtils.normalizeLecturerName(keyword).toLowerCase() ?? '';
    return this.GVM_KEYWORDS.some((gvm) => normalized === gvm || normalized.includes(gvm));
  }
}
