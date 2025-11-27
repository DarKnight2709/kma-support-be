// class-size-config.validator.ts
import {
  ValidationArguments,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';
import { CrowdedClassCoefficient } from '../dto/crowded-class-coefficient.dto';

@ValidatorConstraint({ name: 'CrowdedClassCoefficientValidator', async: false })
export class CrowdedClassCoefficientValidator
  implements ValidatorConstraintInterface
{
  validate(value: CrowdedClassCoefficient[], args: ValidationArguments) {
    if (!Array.isArray(value) || value.length === 0) return false;

    // Check min/max validity
    for (const r of value) {
      if (r.max !== undefined && r.max < r.min) return false;
      if (!Number.isInteger(r.min) || r.min < 0) return false;
      if (r.max !== undefined && (!Number.isInteger(r.max) || r.max < 0))
        return false;
      if (typeof r.coefficient !== 'number' || r.coefficient <= 0) return false;
    }

    // Sort copy
    const sorted = [...value].sort((a, b) => a.min - b.min);

    // Ensure sorted
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i].min <= sorted[i - 1].min) return false;
    }

    // No overlap
    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i - 1];
      const curr = sorted[i];
      const prevMax = prev.max ?? Number.POSITIVE_INFINITY;
      const currMin = curr.min;

      if (prevMax >= currMin) return false;

      if (currMin !== prevMax + 1) return false;
    }

    return true;
  }

  defaultMessage(args: ValidationArguments) {
    return 'Lỗi cấu hình hệ số lớp đông: các khoảng phải không chồng chéo, min phải là số nguyên không âm, max phải là số nguyên >= min nếu được cung cấp, hệ số phải là số dương';
  }
}
