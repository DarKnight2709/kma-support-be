import { BadRequestException, HttpStatus } from '@nestjs/common';
import { DynamicFieldsSchema } from 'src/database/interface/scientific-research-types.types';

/**
 * Validate dynamic fields schema structure
 */
export function validateDynamicFieldsSchema(schema: DynamicFieldsSchema): void {
  if (!schema || typeof schema !== 'object') {
    throw new BadRequestException({
      statusCode: HttpStatus.BAD_REQUEST,
      message: 'Schema phải là một object',
    });
  }

  const validTypes = ['string', 'number', 'date', 'boolean', 'select'];

  for (const [fieldName, fieldDef] of Object.entries(schema)) {
    if (!fieldDef || typeof fieldDef !== 'object') {
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: `Field "${fieldName}" phải là một object`,
      });
    }

    // Validate type
    if (!fieldDef.type || !validTypes.includes(fieldDef.type)) {
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: `Field "${fieldName}" có type không hợp lệ. Type phải là một trong: ${validTypes.join(', ')}`,
      });
    }

    // Validate label
    if (!fieldDef.label || typeof fieldDef.label !== 'string') {
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: `Field "${fieldName}" phải có label là string`,
      });
    }

    // Validate required (optional, but must be boolean if provided)
    if (
      fieldDef.required !== undefined &&
      typeof fieldDef.required !== 'boolean'
    ) {
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: `Field "${fieldName}" có required phải là boolean`,
      });
    }

    // Validate description (optional, but must be string if provided)
    if (
      fieldDef.description !== undefined &&
      typeof fieldDef.description !== 'string'
    ) {
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: `Field "${fieldName}" có description phải là string`,
      });
    }

    // Validate validation object
    if (fieldDef.validation !== undefined) {
      if (typeof fieldDef.validation !== 'object') {
        throw new BadRequestException({
          statusCode: HttpStatus.BAD_REQUEST,
          message: `Field "${fieldName}" có validation phải là object`,
        });
      }

      // Validate min/max for number type
      if (fieldDef.type === 'number') {
        if (
          fieldDef.validation.min !== undefined &&
          typeof fieldDef.validation.min !== 'number'
        ) {
          throw new BadRequestException({
            statusCode: HttpStatus.BAD_REQUEST,
            message: `Field "${fieldName}" có validation.min phải là number`,
          });
        }
        if (
          fieldDef.validation.max !== undefined &&
          typeof fieldDef.validation.max !== 'number'
        ) {
          throw new BadRequestException({
            statusCode: HttpStatus.BAD_REQUEST,
            message: `Field "${fieldName}" có validation.max phải là number`,
          });
        }
        if (
          fieldDef.validation.min !== undefined &&
          fieldDef.validation.max !== undefined &&
          fieldDef.validation.min > fieldDef.validation.max
        ) {
          throw new BadRequestException({
            statusCode: HttpStatus.BAD_REQUEST,
            message: `Field "${fieldName}" có validation.min không được lớn hơn validation.max`,
          });
        }
      }

      // Validate pattern for string type
      if (
        fieldDef.validation.pattern !== undefined &&
        fieldDef.type !== 'string'
      ) {
        throw new BadRequestException({
          statusCode: HttpStatus.BAD_REQUEST,
          message: `Field "${fieldName}" chỉ có thể có pattern khi type là string`,
        });
      }
      if (
        fieldDef.validation.pattern !== undefined &&
        typeof fieldDef.validation.pattern !== 'string'
      ) {
        throw new BadRequestException({
          statusCode: HttpStatus.BAD_REQUEST,
          message: `Field "${fieldName}" có validation.pattern phải là string`,
        });
      }

      // Validate enum
      if (
        fieldDef.validation.enum !== undefined &&
        !Array.isArray(fieldDef.validation.enum)
      ) {
        throw new BadRequestException({
          statusCode: HttpStatus.BAD_REQUEST,
          message: `Field "${fieldName}" có validation.enum phải là array`,
        });
      }
    }
  }
}

/**
 * Validate and process dynamic fields according to schema
 */
export function validateAndProcessDynamicFields(
  dynamicFields: Record<string, any> | undefined,
  schema: DynamicFieldsSchema,
): Record<string, any> | undefined {
  // If no schema, return dynamicFields as is (or undefined)
  if (!schema || Object.keys(schema).length === 0) {
    if (dynamicFields && Object.keys(dynamicFields).length > 0) {
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Loại nghiên cứu này không hỗ trợ dynamic fields',
      });
    }
    return undefined;
  }

  // If no dynamicFields provided, check required fields
  if (!dynamicFields || Object.keys(dynamicFields).length === 0) {
    const requiredFields = Object.entries(schema)
      .filter(([_, def]) => def.required)
      .map(([key]) => key);

    if (requiredFields.length > 0) {
      const fieldLabels = requiredFields
        .map((key) => `${schema[key].label} (${key})`)
        .join(', ');
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: `Các trường bắt buộc chưa được cung cấp: ${fieldLabels}`,
      });
    }
    return undefined;
  }

  const processedFields: Record<string, any> = {};

  // Validate and process each field
  for (const [fieldName, fieldDef] of Object.entries(schema)) {
    const value = dynamicFields[fieldName];

    // Check required fields
    if (fieldDef.required) {
      if (value === null || value === undefined) {
        throw new BadRequestException({
          statusCode: HttpStatus.BAD_REQUEST,
          message: `Trường bắt buộc "${fieldDef.label}" (${fieldName}) chưa được cung cấp`,
        });
      }
    }

    // If value provided, validate and process
    if (value !== null && value !== undefined) {
      // Type validation
      validateFieldType(fieldName, value, fieldDef);

      // Use defaultValue if value is not provided and defaultValue exists
      processedFields[fieldName] = value;
    } else if (fieldDef.defaultValue !== undefined) {
      // Use default value if provided
      processedFields[fieldName] = fieldDef.defaultValue;
    }
  }

  // Check for unknown fields
  for (const fieldName of Object.keys(dynamicFields)) {
    if (!(fieldName in schema)) {
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: `Trường "${fieldName}" không được định nghĩa trong schema của loại nghiên cứu này`,
      });
    }
  }

  return Object.keys(processedFields).length > 0 ? processedFields : undefined;
}

/**
 * Validate field type and value
 */
function validateFieldType(
  fieldName: string,
  value: any,
  fieldDef: {
    type: 'string' | 'number' | 'date' | 'boolean' | 'select';
    label: string;
    validation?: {
      min?: number;
      max?: number;
      pattern?: string;
      enum?: any[];
    };
  },
): void {
  const actualType = typeof value;

  switch (fieldDef.type) {
    case 'string':
      if (actualType !== 'string') {
        throw new BadRequestException({
          statusCode: HttpStatus.BAD_REQUEST,
          message: `Trường "${fieldDef.label}" phải là kiểu string`,
        });
      }
      if (fieldDef.validation?.pattern) {
        const regex = new RegExp(fieldDef.validation.pattern);
        if (!regex.test(value)) {
          throw new BadRequestException({
            statusCode: HttpStatus.BAD_REQUEST,
            message: `Trường "${fieldDef.label}" không đúng định dạng`,
          });
        }
      }
      if (
        fieldDef.validation?.enum &&
        !fieldDef.validation.enum.includes(value)
      ) {
        throw new BadRequestException({
          statusCode: HttpStatus.BAD_REQUEST,
          message: `Trường "${fieldDef.label}" phải là một trong các giá trị: ${fieldDef.validation.enum.join(', ')}`,
        });
      }
      break;
    case 'number':
      if (actualType !== 'number') {
        throw new BadRequestException({
          statusCode: HttpStatus.BAD_REQUEST,
          message: `Trường "${fieldDef.label}" phải là kiểu number`,
        });
      }
      if (
        fieldDef.validation?.min !== undefined &&
        value < fieldDef.validation.min
      ) {
        throw new BadRequestException({
          statusCode: HttpStatus.BAD_REQUEST,
          message: `Trường "${fieldDef.label}" phải lớn hơn hoặc bằng ${fieldDef.validation.min}`,
        });
      }
      if (
        fieldDef.validation?.max !== undefined &&
        value > fieldDef.validation.max
      ) {
        throw new BadRequestException({
          statusCode: HttpStatus.BAD_REQUEST,
          message: `Trường "${fieldDef.label}" phải nhỏ hơn hoặc bằng ${fieldDef.validation.max}`,
        });
      }
      break;
    case 'boolean':
      if (actualType !== 'boolean') {
        throw new BadRequestException({
          statusCode: HttpStatus.BAD_REQUEST,
          message: `Trường "${fieldDef.label}" phải là kiểu boolean`,
        });
      }
      break;
    case 'date':
      // Can be string (ISO date) or Date object
      if (actualType !== 'string' && !(value instanceof Date)) {
        throw new BadRequestException({
          statusCode: HttpStatus.BAD_REQUEST,
          message: `Trường "${fieldDef.label}" phải là kiểu date`,
        });
      }
      break;
    case 'select':
      if (actualType !== 'string') {
        throw new BadRequestException({
          statusCode: HttpStatus.BAD_REQUEST,
          message: `Trường "${fieldDef.label}" phải là kiểu string`,
        });
      }
      if (
        fieldDef.validation?.enum &&
        !fieldDef.validation.enum.includes(value)
      ) {
        throw new BadRequestException({
          statusCode: HttpStatus.BAD_REQUEST,
          message: `Trường "${fieldDef.label}" phải là một trong các giá trị: ${fieldDef.validation.enum.join(', ')}`,
        });
      }
      break;
    default:
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: `Trường "${fieldDef.label}" có type không hợp lệ`,
      });
  }
}
