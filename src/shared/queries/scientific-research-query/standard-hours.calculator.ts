import { StandardHoursBreakdown } from './scientific-research-hours.interfaces';

/**
 * Helper tính toán giờ chuẩn nghiên cứu khoa học.
 *
 * Quy tắc tính (xem chi tiết tại ScientificResearchQueryBuilder):
 *
 *  T = standardHours của type
 *  m = số tác giả chính (trong + ngoài)
 *  n = số thành viên còn lại (trong + ngoài)
 *  s = m + n
 *  yearsCount = số năm học liên kết (≥ 1)
 *
 *  divideEqually = true  →  mỗi người = round(T / s, 2)
 *
 *  divideEqually = false:
 *    n = 0        → mỗi chủ nhiệm = round(T / m, 2)
 *    s = 2        → mỗi thành viên = round(T / (3n), 2)
 *    s = 3        → mỗi thành viên = round(T / (2n), 2)
 *    s > 3        → mỗi thành viên = round(2T / (3s), 2)
 *
 *  Đảm bảo tổng = T:
 *    Làm tròn phần thành viên trước
 *    Tổng chủ nhiệm = T − (n × memberHoursPerPerson)
 *    Chia đều cho m chủ nhiệm (làm tròn, đảm bảo tổng)
 *
 *  Chia theo năm: giờ / yearsCount (làm tròn 2 chữ số)
 */
export class StandardHoursCalculator {
  /**
   * Làm tròn đến 2 chữ số thập phân.
   */
  static round2(value: number): number {
    return Math.round(value * 100) / 100;
  }

  /**
   * Tính giờ chuẩn cho mỗi thành viên (không chia năm).
   * Đây là bước "làm tròn trước" để đảm bảo tổng = T.
   */
  static calcMemberHoursPerPerson(T: number, m: number, n: number, divideEqually: boolean): number {
    const s = m + n;

    if (divideEqually) {
      return this.round2(T / Math.max(s, 1));
    }

    if (n === 0) return 0;
    if (s === 2) return this.round2(T / (3 * n));
    if (s === 3) return this.round2(T / (2 * n));
    return this.round2((2 * T) / (3 * s));
  }

  /**
   * Tính giờ chuẩn cho mỗi tác giả chính (không chia năm).
   * Tổng chủ nhiệm = T - n × memberHoursPerPerson → chia đều cho m.
   */
  static calcLeaderHoursPerPerson(
    T: number,
    m: number,
    n: number,
    divideEqually: boolean,
    memberHoursPerPerson: number,
  ): number {
    if (divideEqually) {
      // Đã tính đều rồi, giống thành viên
      return memberHoursPerPerson;
    }

    if (m === 0) return 0;

    const totalMemberHours = n * memberHoursPerPerson;
    const totalLeaderHours = T - totalMemberHours;
    return this.round2(totalLeaderHours / m);
  }

  /**
   * Tính toán toàn bộ breakdown giờ chuẩn cho một NCKH.
   *
   * @param T              - standardHours của type
   * @param m              - số tác giả chính (trong + ngoài)
   * @param n              - số thành viên (trong + ngoài)
   * @param yearsCount     - số năm học (≥ 1)
   * @param divideEqually  - chia đều hay theo công thức
   */
  static calc(T: number, m: number, n: number, yearsCount: number, divideEqually: boolean): StandardHoursBreakdown {
    const safeYears = Math.max(yearsCount, 1);
    const s = m + n;

    const memberHoursPerPerson = this.calcMemberHoursPerPerson(T, m, n, divideEqually);
    const leaderHoursPerPerson = this.calcLeaderHoursPerPerson(T, m, n, divideEqually, memberHoursPerPerson);

    const totalMemberHours = this.round2(n * memberHoursPerPerson);
    const totalLeaderHours = this.round2(T - totalMemberHours);

    return {
      totalStandardHours: T,
      standardHoursPerYear: this.round2(T / safeYears),
      mainAuthorsCount: m,
      membersCount: n,
      totalMembersCount: s,
      yearsCount: safeYears,
      leaderHoursPerPerson,
      leaderHoursPerPersonPerYear: this.round2(leaderHoursPerPerson / safeYears),
      totalLeaderHours,
      memberHoursPerPerson,
      memberHoursPerPersonPerYear: this.round2(memberHoursPerPerson / safeYears),
      totalMemberHours,
    };
  }

  /**
   * Tính giờ chuẩn / năm cho một người cụ thể (isMainAuthor / member).
   * Dùng khi đã có breakdown.
   */
  static getPersonHoursPerYear(breakdown: StandardHoursBreakdown, isMainAuthor: boolean): number {
    return isMainAuthor ? breakdown.leaderHoursPerPersonPerYear : breakdown.memberHoursPerPersonPerYear;
  }
}
