import { BadRequestException, Injectable } from '@nestjs/common';
import { DynamicFieldType } from '../enums/dynamic-field-type.enum';
import { DynamicFieldDefinition, DynamicFieldValue, DynamicFieldValues } from '../interfaces/dynamic-field.interface';

interface ValidationError {
  field: string;
  message: string;
}

@Injectable()
export class DynamicFieldValidatorService {
  /**
   * Xác minh các giá trị của các trường động được cung cấp so với fieldDefinitions của loại nghiên cứu khoa học.
   * Ném BadRequestException với các lỗi chi tiết nếu xác minh thất bại.
   */
  validateAndSanitize(rawValues: Record<string, unknown>, definitions: DynamicFieldDefinition[]): DynamicFieldValues {
    const errors: ValidationError[] = [];
    const sanitized: DynamicFieldValues = {};

    for (const def of definitions) {
      const raw = rawValues[def.key];
      const isEmpty = raw === undefined || raw === null || raw === '';

      if (isEmpty) {
        if (def.required) {
          errors.push({ field: def.key, message: `Trường "${def.label}" là bắt buộc` });
        } else {
          sanitized[def.key] = def.defaultValue ?? null;
        }
        continue;
      }

      const { value, error } = this.coerceAndValidate(raw, def);
      if (error) {
        errors.push({ field: def.key, message: error });
      } else {
        sanitized[def.key] = value;
      }
    }

    if (errors.length > 0) {
      throw new BadRequestException({ message: 'Xác minh trường động thất bại', errors });
    }

    return sanitized;
  }

  /**
   * Sau khi một định nghĩa trường được xóa khỏi loại,
   * xóa các khóa đó khỏi giá trị của các trường động hiện có.
   */
  stripRemovedKeys(fieldValues: DynamicFieldValues, removedKeys: string[]): DynamicFieldValues {
    const updated = { ...fieldValues };
    for (const key of removedKeys) {
      delete updated[key];
    }
    return updated;
  }

  /**
   * Sau khi các tùy chọn của một trường được cập nhật,
   * hủy bỏ các giá trị không còn khớp với bất kỳ tùy chọn hợp lệ nào.
   * Đặt giá trị null (defaultValue) nếu tùy chọn hợp lệ trước đó đã bị xóa.
   */
  reconcileSelectOptions(
    fieldValues: DynamicFieldValues,
    fieldKey: string,
    newOptions: string[],
    defaultValue: DynamicFieldValue | undefined,
  ): DynamicFieldValues {
    const updated = { ...fieldValues };
    const current = updated[fieldKey];
    if (current !== null && current !== undefined && typeof current === 'string' && !newOptions.includes(current)) {
      updated[fieldKey] = defaultValue ?? null;
    }
    return updated;
  }

  /**
   * Chuyển đổi giá trị gốc sang kiểu mong muốn và xác minh các ràng buộc.
   */
  private coerceAndValidate(raw: unknown, def: DynamicFieldDefinition): { value: DynamicFieldValue; error?: string } {
    switch (def.type) {
      case DynamicFieldType.STRING: {
        if (typeof raw !== 'string') {
          return { value: null, error: `Trường "${def.label}" phải là kiểu string` };
        }
        return { value: raw };
      }

      case DynamicFieldType.NUMBER: {
        const num = Number(raw);
        if (isNaN(num)) {
          return { value: null, error: `Trường "${def.label}" phải là kiểu number` };
        }
        return { value: num };
      }

      case DynamicFieldType.BOOLEAN: {
        if (typeof raw === 'boolean') return { value: raw };
        if (raw === 'true' || raw === '1') return { value: true };
        if (raw === 'false' || raw === '0') return { value: false };
        return { value: null, error: `Trường "${def.label}" phải là kiểu boolean` };
      }

      case DynamicFieldType.DATE: {
        const date = new Date(raw as string | number | Date);
        if (isNaN(date.getTime())) {
          return { value: null, error: `Trường "${def.label}" phải là kiểu date hợp lệ` };
        }
        return { value: date.toISOString() };
      }

      case DynamicFieldType.SELECT: {
        if (typeof raw !== 'string') {
          return { value: null, error: `Trường "${def.label}" phải là kiểu string` };
        }
        if (!def.options?.includes(raw)) {
          return {
            value: null,
            error: `Trường "${def.label}" phải là một trong các giá trị: ${def.options?.join(', ')}`,
          };
        }
        return { value: raw };
      }

      default:
        return { value: null, error: `Không xác định được kiểu trường "${def.label}"` };
    }
  }
}
