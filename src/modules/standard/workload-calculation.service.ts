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
   * @param params actualHours: Số giờ lên lớp thực tế
   * crowdClassCoefficient: Hệ số lớp đông
   * overtimeCoefficient: Hệ số dạy ngoài giờ
   * educationalSystemCoefficient: Hệ số hệ đào tạo
   * @returns Số giờ quy chuẩn được tính toán dựa trên các tham số đầu vào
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
   * @param studentCount
   * @param crowdClassCoefficientConvention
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

  static calculateOverTimeCoefficientWithConvention(
    overTimeCoefficientConvention: OvertimeCoefficientDto,
    educationLevels: EducationLevels,
    isWeekend: boolean,
    isOverTime: boolean,
  ): number {
    let overtimeCoefficient = 0.0;
    if (isWeekend || isOverTime) {
      overtimeCoefficient = overTimeCoefficientConvention[educationLevels].outsideOfficeHours;
    } else {
      overtimeCoefficient = overTimeCoefficientConvention[educationLevels].officeHours;
    }

    return overtimeCoefficient;
  }
}
