import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

@Injectable()
export class CommonsService {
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
}
