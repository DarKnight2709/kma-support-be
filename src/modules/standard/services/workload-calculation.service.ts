import { Injectable } from '@nestjs/common';
import { CrowdedClassCoefficient } from 'src/modules/settings/dto/crowded-class-coefficient.dto';
import { EducationLevels } from 'src/shared/enums/education-levels.enum';
import { OvertimeCoefficientDto } from 'src/modules/settings/dto/overtime-coefficient.dto';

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
   * @param overTimeCoefficientConvention - Quy tắc tính hệ số ngoài giờ
   * @param educationLevels - Hệ đào tạo
   * @param isWeekend - T7/CN ngày nghỉ
   * @param isOverTime - Ngoài giờ (buổi tối, ...)
   */
  static calculateOverTimeCoefficientWithConvention(
    overTimeCoefficientConvention: OvertimeCoefficientDto,
    educationLevels: EducationLevels,
    isWeekend: boolean,
    isOverTime: boolean,
  ): number {
    let overtimeCoefficient: number;
    if (isWeekend || isOverTime) {
      overtimeCoefficient = overTimeCoefficientConvention[educationLevels].outsideOfficeHours;
    } else {
      overtimeCoefficient = overTimeCoefficientConvention[educationLevels].officeHours;
    }

    return overtimeCoefficient;
  }
}
