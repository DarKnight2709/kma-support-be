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
 * Tính số tiết quy chuẩn cho 1 standard record dựa trên vai trò của user (lecturer)
 *
 * Sử dụng firstLecturerId / secondLecturerId thay vì firstVisitingLecturerId / secondVisitingLecturerId
 */
export function calcStandardHoursForUser(standard: StandardEntity, userId: string, ratio: StandardHoursRatio): number {
  const hours = Number(standard.standardHours) || 0;

  if (standard.firstLecturerId === userId) {
    const hasSecond = !!(standard.secondLecturerId || standard.secondVisitingLecturerId);
    return calcFirstLecturerHours(hours, hasSecond, ratio);
  }

  if (standard.secondLecturerId === userId) {
    return calcSecondLecturerHours(hours, ratio);
  }

  return 0;
}

/**
 * Tính tổng số tiết quy chuẩn từ danh sách standards cho 1 user
 */
export function calcTotalStandardHours(standards: StandardEntity[], userId: string, ratio: StandardHoursRatio): number {
  const total = standards.reduce((sum, s) => sum + calcStandardHoursForUser(s, userId, ratio), 0);
  return round2(total);
}

/**
 * Phân loại standards thành first/second cho 1 user,
 * đồng thời tính standardHours cho từng record
 */
export function classifyStandards(
  standards: StandardEntity[],
  userId: string,
  ratio: StandardHoursRatio,
): {
  firstLecturer: Array<StandardEntity & { calculatedHours: number }>;
  secondLecturer: Array<StandardEntity & { calculatedHours: number }>;
} {
  const firstLecturer: Array<StandardEntity & { calculatedHours: number }> = [];
  const secondLecturer: Array<StandardEntity & { calculatedHours: number }> = [];

  for (const s of standards) {
    const hours = calcStandardHoursForUser(s, userId, ratio);

    if (s.firstLecturerId === userId) {
      firstLecturer.push({ ...s, calculatedHours: hours });
    } else if (s.secondLecturerId === userId) {
      secondLecturer.push({ ...s, calculatedHours: hours });
    }
  }

  return { firstLecturer, secondLecturer };
}
