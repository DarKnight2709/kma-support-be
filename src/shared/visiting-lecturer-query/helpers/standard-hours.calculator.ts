import { StandardEntity } from 'src/database/entities/standard.entity';
import { round2 } from 'src/shared/utils/utils';
import { StandardHoursRatio } from '../types';

/**
 * Tính số tiết quy chuẩn cho giảng viên chính (first lecturer)
 *
 * Logic:
 * - Nếu có giảng viên phụ: hours * (numerator / (numerator + denominator))
 * - Nếu không có giảng viên phụ: hours nguyên
 */
export function calcFirstLecturerHours(
  standardHours: number,
  hasSecondLecturer: boolean,
  ratio: StandardHoursRatio,
): number {
  if (!hasSecondLecturer) {
    return round2(standardHours);
  }
  const total = ratio.numerator + ratio.denominator;
  if (total === 0) return 0;
  return round2(standardHours * (ratio.numerator / total));
}

/**
 * Tính số tiết quy chuẩn cho giảng viên phụ (second lecturer)
 *
 * Logic: hours - firstLecturerPortion
 */
export function calcSecondLecturerHours(standardHours: number, ratio: StandardHoursRatio): number {
  const firstPortion = calcFirstLecturerHours(standardHours, true, ratio);
  return round2(standardHours - firstPortion);
}

/**
 * Tính số tiết quy chuẩn cho 1 standard record dựa trên vai trò của lecturer
 */
export function calcStandardHoursForLecturer(
  standard: StandardEntity,
  lecturerId: string,
  ratio: StandardHoursRatio,
): number {
  const hours = Number(standard.standardHours) || 0;

  if (standard.firstVisitingLecturerId === lecturerId) {
    const hasSecond = !!(standard.secondVisitingLecturerId || standard.secondLecturerId);
    return calcFirstLecturerHours(hours, hasSecond, ratio);
  }

  if (standard.secondVisitingLecturerId === lecturerId) {
    return calcSecondLecturerHours(hours, ratio);
  }

  return 0;
}

/**
 * Tính tổng số tiết quy chuẩn từ danh sách standards cho 1 lecturer
 */
export function calcTotalStandardHours(
  standards: StandardEntity[],
  lecturerId: string,
  ratio: StandardHoursRatio,
): number {
  const total = standards.reduce((sum, s) => sum + calcStandardHoursForLecturer(s, lecturerId, ratio), 0);
  return round2(total);
}

/**
 * Phân loại standards thành first/second cho 1 lecturer,
 * đồng thời tính standardHours cho từng record
 */
export function classifyStandards(
  standards: StandardEntity[],
  lecturerId: string,
  ratio: StandardHoursRatio,
): {
  firstVisiting: Array<StandardEntity & { calculatedHours: number }>;
  secondVisiting: Array<StandardEntity & { calculatedHours: number }>;
} {
  const firstVisiting: Array<StandardEntity & { calculatedHours: number }> = [];
  const secondVisiting: Array<StandardEntity & { calculatedHours: number }> = [];

  for (const s of standards) {
    const hours = calcStandardHoursForLecturer(s, lecturerId, ratio);

    if (s.firstVisitingLecturerId === lecturerId) {
      firstVisiting.push({ ...s, calculatedHours: hours });
    } else if (s.secondVisitingLecturerId === lecturerId) {
      secondVisiting.push({ ...s, calculatedHours: hours });
    }
  }

  return { firstVisiting, secondVisiting };
}
