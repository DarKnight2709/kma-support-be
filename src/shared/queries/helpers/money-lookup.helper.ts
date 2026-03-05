import { LectureInvitationMoneyEntity } from 'src/database/entities/lecture-invitation-money.entity';
import { round2 } from '../../utils/utils';
import { TaxSettingDto } from '../../../modules/settings/dto/tax-setting';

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
): number {
  const key = makeKey(educationalSystemId, academicCredentialId);
  const entries = index.get(key);
  if (!entries || entries.length === 0) return 0;

  // Filter entries: salary_coefficient_above <= salaryCoefficient
  const eligible = entries.filter((e) => Number(e.salaryCoefficientAbove) <= Number(salaryCoefficient));

  if (eligible.length === 0) return 0;

  // Priority 1: entries matching professionalRankId
  if (professionalRankId) {
    const withRank = eligible
      .filter((e) => e.professionalRankId === professionalRankId)
      .sort((a, b) => Number(b.salaryCoefficientAbove) - Number(a.salaryCoefficientAbove));

    if (withRank.length > 0) {
      return Number(withRank[0].money) || 0;
    }
  }

  // Priority 2: fallback - nhưng CHỈ khi không có entry nào match professionalRankId
  // (tức là không tồn tại entry nào có professionalRankId match)
  const hasAnyWithRank = professionalRankId ? eligible.some((e) => e.professionalRankId === professionalRankId) : false;

  if (!hasAnyWithRank) {
    const fallback = eligible.sort((a, b) => Number(b.salaryCoefficientAbove) - Number(a.salaryCoefficientAbove));
    return Number(fallback[0].money) || 0;
  }

  return 0;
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
