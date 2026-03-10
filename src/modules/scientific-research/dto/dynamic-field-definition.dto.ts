import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { DynamicFieldType } from '../enums/dynamic-field-type.enum';

export class DynamicFieldDefinitionDto {
  /**
   * Khóa độc nhất máy đọc được cho trường này (snake_case, không có khoảng trắng).
   * Được sử dụng làm khóa trong JSON fieldValues.
   */
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  @Matches(/^[a-z][a-z0-9_]*$/, {
    message: 'key phải là snake_case, bắt đầu bằng một chữ cái, và chỉ chứa a-z, 0-9, _',
  })
  key: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  label: string;

  @IsEnum(DynamicFieldType)
  type: DynamicFieldType;

  @IsBoolean()
  required: boolean;

  /**
   * Chỉ yêu cầu (và xác minh) khi type === SELECT.
   */
  @ValidateIf((o) => o.type === DynamicFieldType.SELECT)
  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  options?: string[];

  @IsOptional()
  defaultValue?: string | number | boolean | null;
}
