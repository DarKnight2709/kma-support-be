-- =========================================================
-- PostgreSQL search config for Vietnamese fuzzy search
-- Tables:
--   tbl_users
--   tbl_visiting_lecturers
-- Fields:
--   full_name
--   code
-- =========================================================

-- 1. Enable required extensions
CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- 2. Immutable wrapper for unaccent
-- Required for functional index
CREATE OR REPLACE FUNCTION immutable_unaccent(text)
    RETURNS text
    LANGUAGE sql
    IMMUTABLE
    PARALLEL SAFE
AS
$$
SELECT unaccent('unaccent', $1)
$$;

-- 3. Indexes for tbl_users
CREATE INDEX IF NOT EXISTS idx_tbl_users_full_name_trgm
    ON tbl_users
        USING gin (immutable_unaccent(lower(full_name)) gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_tbl_users_code_trgm
    ON tbl_users
        USING gin (immutable_unaccent(lower(code)) gin_trgm_ops);

-- 4. Indexes for tbl_visiting_lecturers
CREATE INDEX IF NOT EXISTS idx_tbl_visiting_lecturers_full_name_trgm
    ON tbl_visiting_lecturers
        USING gin (immutable_unaccent(lower(full_name)) gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_tbl_visiting_lecturers_code_trgm
    ON tbl_visiting_lecturers
        USING gin (immutable_unaccent(lower(code)) gin_trgm_ops);

-- 5. Optional: set trigram similarity threshold
-- Default is usually 0.3
-- You can tune it per session if needed:
-- SELECT set_limit(0.2);

-- 6. Test query
-- Replace 'tuan' with your search keyword
SELECT *
FROM (SELECT u.id,
             u.full_name AS "fullName",
             u.code,
             'USER'      AS "sourceType",
             GREATEST(
                     similarity(immutable_unaccent(lower(u.full_name)), immutable_unaccent(lower('tuan'))),
                     similarity(immutable_unaccent(lower(u.code)), immutable_unaccent(lower('tuan')))
             )           AS score
      FROM tbl_users u
      WHERE immutable_unaccent(lower(u.full_name)) ILIKE '%' || immutable_unaccent(lower('tuan')) || '%'
         OR immutable_unaccent(lower(u.code)) ILIKE '%' || immutable_unaccent(lower('tuan')) || '%'
         OR immutable_unaccent(lower(u.full_name)) % immutable_unaccent(lower('tuan'))
         OR immutable_unaccent(lower(u.code)) % immutable_unaccent(lower('tuan'))

      UNION ALL

      SELECT vl.id,
             CONCAT(vl.full_name, ' (GVM)') AS "fullName",
             vl.code,
             'VISITING_LECTURER'            AS "sourceType",
             GREATEST(
                     similarity(immutable_unaccent(lower(vl.full_name)), immutable_unaccent(lower('tuan'))),
                     similarity(immutable_unaccent(lower(vl.code)), immutable_unaccent(lower('tuan')))
             )                              AS score
      FROM tbl_visiting_lecturers vl
      WHERE immutable_unaccent(lower(vl.full_name)) ILIKE '%' || immutable_unaccent(lower('tuan')) || '%'
         OR immutable_unaccent(lower(vl.code)) ILIKE '%' || immutable_unaccent(lower('tuan')) || '%'
         OR immutable_unaccent(lower(vl.full_name)) % immutable_unaccent(lower('tuan'))
         OR immutable_unaccent(lower(vl.code)) % immutable_unaccent(lower('tuan'))) t
ORDER BY score DESC, "fullName"
LIMIT 20;