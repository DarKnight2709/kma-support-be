import { LectureInvitationMoneyEntity } from 'src/database/entities/lecture-invitation-money.entity';
import { ProjectLecturerHoursEntity } from 'src/database/entities/project-lecturer-hours.entity';
import { TeachingAssignmentsEntity } from 'src/database/entities/teaching-assignments.entity';
import { StandardHoursRatioDto } from 'src/modules/settings/dto/standard-lecture-hours.dto';
import { TaxSettingDto } from 'src/modules/settings/dto/tax-setting';
import { TeachingRole } from '../enums/teaching-assignment.enum';
import { round2 } from './utils';

/**
 * Tính số tiết quy chuẩn cho giảng viên dựa theo số lượng và vai trò.
 *
 * - 1 giảng viên: toàn bộ giờ
 * - 2 giảng viên: chia theo tỉ lệ numerator/(numerator+denominator) cho MAIN, phần còn lại cho SUB
 * - >2 giảng viên: chia đều
 */
export function calculateStandardHours(
  standardHours: number = 0,
  ratio: StandardHoursRatioDto,
  countLecturers: number = 1,
  role: TeachingRole,
): number {
  if (countLecturers <= 1) return round2(standardHours);

  if (countLecturers > 2) return round2(standardHours / countLecturers);

  const total = ratio.numerator + ratio.denominator;
  const mainPortion = total === 0 ? 0 : round2(standardHours * (ratio.numerator / total));

  return role === TeachingRole.MAIN ? mainPortion : round2(standardHours - mainPortion);
}

export function calculateProjectHours(
  projectLecturerHour: ProjectLecturerHoursEntity | null | undefined,
  countLecturers: number = 1,
  role: TeachingRole,
) {
  if (!projectLecturerHour) return 0;

  const total = projectLecturerHour.firstLecturerHours + projectLecturerHour.secondLecturerHours;

  if (countLecturers <= 1) return round2(total);

  if (countLecturers > 2) return round2(total / countLecturers);

  return role === TeachingRole.MAIN
    ? round2(projectLecturerHour.firstLecturerHours)
    : round2(projectLecturerHour.secondLecturerHours);
}

/**
 * Tính ngày ký HĐ và ngày TLHĐ
 */
export function calculateStartDateEndDate(
  assignments: TeachingAssignmentsEntity[],
  options?: { addDayToEndDate?: boolean; isProject?: boolean },
) {
  let minStartTime: number | null = null;
  let maxEndTime: number | null = null;

  for (const assignment of assignments) {
    const { startDate, endDate } = (options?.isProject ? assignment.project : assignment.standard) ?? {};

    if (startDate) {
      const time = new Date(startDate).getTime();
      minStartTime = minStartTime === null ? time : Math.min(minStartTime, time);
    }

    if (endDate) {
      const time = new Date(endDate).getTime();
      maxEndTime = maxEndTime === null ? time : Math.max(maxEndTime, time);
    }
  }

  let endDateResult: Date | null = null;
  if (maxEndTime !== null) {
    const date = new Date(maxEndTime);
    if (options?.addDayToEndDate) date.setDate(date.getDate() + 1);
    endDateResult = date;
  }

  return {
    startDate: minStartTime !== null ? new Date(minStartTime) : null,
    endDate: endDateResult,
  };
}

/**
 * Composite key cho money lookup cache
 */
function makeKey(educationalSystemId: string, academicCredentialId: string): string {
  return `${educationalSystemId}::${academicCredentialId}`;
}

/**
 * Index cho money lookup - nhóm theo (educationalSystemId, academicCredentialId)
 */
export type MoneyLookupIndex = Map<string, LectureInvitationMoneyEntity[]>;

/**
 * Build index từ danh sách LectureInvitationMoneyEntity
 */
export function buildMoneyLookupIndex(items: LectureInvitationMoneyEntity[]): MoneyLookupIndex {
  const index: MoneyLookupIndex = new Map();

  for (const item of items) {
    const key = makeKey(item.educationalSystemId, item.academicCredentialId);
    if (!index.has(key)) {
      index.set(key, []);
    }
    index.get(key)!.push(item);
  }

  return index;
}

/**
 * Tìm số tiền mời giảng cho 1 lecturer tại 1 educational system
 *
 * Logic ưu tiên:
 * 1. Tìm entry có cùng professional_rank_id VÀ salary_coefficient_above <= salary_coefficient
 *    (lấy salary_coefficient_above cao nhất)
 * 2. Nếu không có, tìm entry BẤT KỲ professional_rank_id
 *    với salary_coefficient_above <= salary_coefficient (lấy cao nhất)
 */
export function findMoney(
  index: MoneyLookupIndex,
  educationalSystemId: string,
  academicCredentialId: string,
  salaryCoefficient: number,
  professionalRankId: string | null,
): { money: number; moneyLookup: LectureInvitationMoneyEntity | null } {
  const key = makeKey(educationalSystemId, academicCredentialId);
  const entries = index.get(key);
  if (!entries || entries.length === 0)
    return {
      money: 0,
      moneyLookup: null,
    };

  // Filter entries: salary_coefficient_above <= salaryCoefficient
  const eligible = entries.filter((e) => Number(e.salaryCoefficientAbove) <= Number(salaryCoefficient));

  if (eligible.length === 0)
    return {
      money: 0,
      moneyLookup: null,
    };

  // Priority 1: entries matching professionalRankId
  if (professionalRankId) {
    const withRank = eligible
      .filter((e) => e.professionalRankId === professionalRankId)
      .sort((a, b) => Number(b.salaryCoefficientAbove) - Number(a.salaryCoefficientAbove));

    if (withRank.length > 0) {
      return {
        money: Number(withRank[0].money) || 0,
        moneyLookup: withRank[0],
      };
    }
  }

  // Priority 2: fallback - nhưng CHỈ khi không có entry nào match professionalRankId
  // (tức là không tồn tại entry nào có professionalRankId match)
  const hasAnyWithRank = professionalRankId ? eligible.some((e) => e.professionalRankId === professionalRankId) : false;

  if (!hasAnyWithRank) {
    const fallback = eligible.sort((a, b) => Number(b.salaryCoefficientAbove) - Number(a.salaryCoefficientAbove));
    return {
      money: Number(fallback[0].money) || 0,
      moneyLookup: fallback[0],
    };
  }

  return {
    money: 0,
    moneyLookup: null,
  };
}

export function calucateTax(
  gross: number,
  taxSettings: TaxSettingDto,
  forceSkipTax?: boolean,
): { net: number; tax: number } {
  const isApplyTax = forceSkipTax !== undefined ? !forceSkipTax : gross > taxSettings.minimumTaxableIncome;
  let net = gross;
  let tax = 0;
  if (isApplyTax) {
    tax = round2((gross * taxSettings.taxRate) / 100);
    net = round2(gross - tax);
  }

  return { net, tax };
}
