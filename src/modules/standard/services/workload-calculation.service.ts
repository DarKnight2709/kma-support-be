import { Injectable } from '@nestjs/common';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { CrowdedClassCoefficient } from 'src/modules/settings/dto/crowded-class-coefficient.dto';

export type CalculatorStandardHoursParams = {
  actualHours: number;
  crowdClassCoefficient: number;
  overtimeCoefficient: number;
  educationalSystemCoefficient: number;
};

@Injectable()
export class WorkloadCalculationService {
  /**
   * Tính số giờ quy chuẩn dựa trên các hệ số điều chỉnh.
   *
   * @param params - Tham số tính toán
   * @param params.actualHours - Số giờ giảng dạy thực tế
   * @param params.crowdClassCoefficient - Hệ số lớp đông
   * @param params.overtimeCoefficient - Hệ số dạy ngoài giờ
   * @param params.educationalSystemCoefficient - Hệ số theo hệ đào tạo
   *
   * @returns Số giờ quy chuẩn sau khi áp dụng các hệ số
   */
  static calculateStandardHours(params: CalculatorStandardHoursParams): number {
    return (
      params.actualHours *
      params.crowdClassCoefficient *
      params.overtimeCoefficient *
      params.educationalSystemCoefficient
    );
  }

  /**
   * Tính hệ số lớp đông dựa trên số lượng sinh viên và quy ước hệ số lớp đông
   * @param studentCount - Số lượng sinh viên
   * @param crowdClassCoefficientConvention - Quy tắc tính hệ số lớp đông
   */
  static calculateCrowdClassCoefficientWithConvention(
    studentCount: number,
    crowdClassCoefficientConvention: CrowdedClassCoefficient[],
  ): number {
    for (const coefficient of crowdClassCoefficientConvention) {
      if (studentCount >= coefficient.min && studentCount <= (coefficient.max ?? Infinity)) {
        return coefficient.coefficient;
      }
    }
    return 1.0;
  }

  /**
   * Tính hệ số ngoài giờ
   * @param educationalSystem - Hệ đào tạo chứa cấu hình hệ số
   * @param isWeekend - T7/CN ngày nghỉ
   * @param isOverTime - Ngoài giờ (buổi tối, ...)
   */
  static calculateOvertimeCoefficient(
    educationalSystem: EducationalSystemEntity | null | undefined,
    isOutsideOfficeHours: boolean,
  ): number {
    if (!educationalSystem) return 1.0;
    return isOutsideOfficeHours
      ? educationalSystem.outsideOfficeHoursCoefficient
      : educationalSystem.officeHoursCoefficient;
  }

  static inferIsOutsideOfficeHours(
    overtimeCoefficient: number | null | undefined,
    educationalSystem: EducationalSystemEntity | null | undefined,
  ): boolean {
    if (!overtimeCoefficient) return false;
    if (!educationalSystem) return overtimeCoefficient > 1;

    return (
      Math.abs(overtimeCoefficient - educationalSystem.outsideOfficeHoursCoefficient) <
      Math.abs(overtimeCoefficient - educationalSystem.officeHoursCoefficient)
    );
  }
}
