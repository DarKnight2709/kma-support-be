-- Script chuẩn hóa mã code cho tbl_users và tbl_visiting_lecturers (Phiên bản an toàn)
-- Format: 
--   Users: {facultyCode}_{number} (ví dụ: CNTT_001)
--   Visiting Lecturers: GVM_{facultyCode}_{number} (ví dụ: GVM_CNTT_001)
--
-- Phiên bản này sử dụng cột tạm để tránh vi phạm unique constraint

BEGIN;

-- ============================================
-- 1. CHUẨN HÓA MÃ CHO tbl_users
-- ============================================

-- Bước 1: Tạo cột tạm để lưu code mới
ALTER TABLE tbl_users ADD COLUMN IF NOT EXISTS code_new VARCHAR(50);

-- Bước 2: Tính toán và gán code mới vào cột tạm
WITH user_ranking AS (
    SELECT 
        u.id,
        fd.code AS faculty_code,
        ROW_NUMBER() OVER (
            PARTITION BY u.faculty_department_id 
            ORDER BY u.created_at ASC, u.id ASC
        ) AS seq_num
    FROM tbl_users u
    INNER JOIN tbl_faculty_departments fd ON u.faculty_department_id = fd.id
    WHERE u.deleted_at IS NULL
)
UPDATE tbl_users u
SET code_new = ur.faculty_code || '_' || LPAD(ur.seq_num::text, 3, '0')
FROM user_ranking ur
WHERE u.id = ur.id;

-- Bước 3: Kiểm tra xem có trùng lặp không (nên không có kết quả)
SELECT code_new, COUNT(*) 
FROM tbl_users 
WHERE code_new IS NOT NULL AND deleted_at IS NULL
GROUP BY code_new 
HAVING COUNT(*) > 1;

-- Bước 4: Nếu không có trùng lặp, cập nhật code chính thức
UPDATE tbl_users
SET code = code_new
WHERE code_new IS NOT NULL AND deleted_at IS NULL;

-- Bước 5: Xóa cột tạm
ALTER TABLE tbl_users DROP COLUMN IF EXISTS code_new;

-- ============================================
-- 2. CHUẨN HÓA MÃ CHO tbl_visiting_lecturers
-- ============================================

-- Bước 1: Tạo cột tạm để lưu code mới
ALTER TABLE tbl_visiting_lecturers ADD COLUMN IF NOT EXISTS code_new VARCHAR(50);

-- Bước 2: Tính toán và gán code mới vào cột tạm
WITH visiting_lecturer_ranking AS (
    SELECT 
        vl.id,
        fd.code AS faculty_code,
        ROW_NUMBER() OVER (
            PARTITION BY vl.faculty_department_id 
            ORDER BY vl.created_at ASC, vl.id ASC
        ) AS seq_num
    FROM tbl_visiting_lecturers vl
    INNER JOIN tbl_faculty_departments fd ON vl.faculty_department_id = fd.id
    WHERE vl.deleted_at IS NULL
)
UPDATE tbl_visiting_lecturers vl
SET code_new = 'GVM_' || vlr.faculty_code || '_' || LPAD(vlr.seq_num::text, 3, '0')
FROM visiting_lecturer_ranking vlr
WHERE vl.id = vlr.id;

-- Bước 3: Kiểm tra xem có trùng lặp không (nên không có kết quả)
SELECT code_new, COUNT(*) 
FROM tbl_visiting_lecturers 
WHERE code_new IS NOT NULL AND deleted_at IS NULL
GROUP BY code_new 
HAVING COUNT(*) > 1;

-- Bước 4: Nếu không có trùng lặp, cập nhật code chính thức
UPDATE tbl_visiting_lecturers
SET code = code_new
WHERE code_new IS NOT NULL AND deleted_at IS NULL;

-- Bước 5: Xóa cột tạm
ALTER TABLE tbl_visiting_lecturers DROP COLUMN IF EXISTS code_new;

-- ============================================
-- 3. KIỂM TRA KẾT QUẢ
-- ============================================

-- Hiển thị thống kê users theo khoa
SELECT 
    fd.code AS faculty_code,
    fd.name AS faculty_name,
    COUNT(u.id) AS user_count,
    MIN(u.code) AS min_code,
    MAX(u.code) AS max_code
FROM tbl_users u
INNER JOIN tbl_faculty_departments fd ON u.faculty_department_id = fd.id
WHERE u.deleted_at IS NULL
GROUP BY fd.id, fd.code, fd.name
ORDER BY fd.code;

-- Hiển thị thống kê visiting lecturers theo khoa
SELECT 
    fd.code AS faculty_code,
    fd.name AS faculty_name,
    COUNT(vl.id) AS lecturer_count,
    MIN(vl.code) AS min_code,
    MAX(vl.code) AS max_code
FROM tbl_visiting_lecturers vl
INNER JOIN tbl_faculty_departments fd ON vl.faculty_department_id = fd.id
WHERE vl.deleted_at IS NULL
GROUP BY fd.id, fd.code, fd.name
ORDER BY fd.code;

-- Kiểm tra format code users (nên tất cả đều match pattern)
SELECT 
    code,
    CASE 
        WHEN code ~ '^[A-Z0-9_]+_[0-9]{3}$' THEN 'OK'
        ELSE 'INVALID'
    END AS status
FROM tbl_users
WHERE deleted_at IS NULL
ORDER BY code;

-- Kiểm tra format code visiting lecturers (nên tất cả đều match pattern)
SELECT 
    code,
    CASE 
        WHEN code ~ '^GVM_[A-Z0-9_]+_[0-9]{3}$' THEN 'OK'
        ELSE 'INVALID'
    END AS status
FROM tbl_visiting_lecturers
WHERE deleted_at IS NULL
ORDER BY code;

COMMIT;

-- ============================================
-- LƯU Ý:
-- 1. Script này sử dụng cột tạm (code_new) để tránh vi phạm unique constraint
-- 2. Script chỉ xử lý các bản ghi chưa bị xóa mềm (deleted_at IS NULL)
-- 3. Thứ tự đánh số dựa trên created_at và id để đảm bảo tính nhất quán
-- 4. Nếu có lỗi, chạy ROLLBACK để hoàn nguyên
-- 5. Kiểm tra kết quả ở bước 3 trước khi commit
-- ============================================

