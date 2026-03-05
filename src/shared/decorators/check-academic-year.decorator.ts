import { SetMetadata } from '@nestjs/common';

export const ACADEMIC_YEAR_KEY_METADATA = 'academic_year_check';

export type AcademicYearSource = 'query' | 'body';

export interface AcademicYearCheckOptions {
  key: string;
  in: AcademicYearSource;
}

/**
 * Decorator kiểm tra status năm học trước khi thực hiện thao tác chỉnh sửa/xoá.
 *
 * @param key - Tên field chứa academicYearId trong query hoặc body
 * @param source - Nguồn lấy dữ liệu: 'query' hoặc 'body'
 *
 * @example
 * // Lấy academicYearId từ query params: /lecturers?academicYearId=1
 * @CheckAcademicYearStatus('academicYearId', 'query')
 *
 * @example
 * // Lấy academicYearId từ request body: { academicYearId: 1, ... }
 * @CheckAcademicYearStatus('academicYearId', 'body')
 */
export const CheckAcademicYearStatus = (key: string, source: AcademicYearSource) =>
  SetMetadata(ACADEMIC_YEAR_KEY_METADATA, { key, in: source } as AcademicYearCheckOptions);
