import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Trim } from 'src/shared/decorators/string-trim.decorator';
import { DynamicFieldDefinitionDto } from './dynamic-field-definition.dto';

export class CreateScientificResearchTypeDto {
  @ApiProperty({
    description: 'Tên loại nghiên cứu khoa học',
    example: 'Đề tài cấp Nhà nước',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  @Trim()
  name: string;

  @ApiProperty({
    description: 'Loại nghiên cứu khoa học có liên quan đến khoa/phòng ban',
    example: true,
    default: false,
  })
  @IsBoolean({ message: 'withFacultyDepartment phải là boolean' })
  @IsOptional()
  withFacultyDepartment?: boolean;

  @ApiProperty({
    description: 'Loại nghiên cứu khoa học có được chia đều số giờ quy chuẩn cho các thành viên tham gia',
    example: false,
    default: false,
  })
  @IsBoolean({ message: 'divideEqually phải là boolean' })
  @IsOptional()
  divideEqually?: boolean;

  @ApiProperty({
    description: 'Số giờ tiêu chuẩn cho loại nghiên cứu khoa học',
    example: 40,
  })
  @IsNumber({}, { message: 'standardHours phải là số' })
  @Min(0, { message: 'Số giờ tiêu chuẩn phải lớn hơn hoặc bằng 0' })
  standardHours: number;

  @ApiProperty({
    description: 'ID của loại cha (không truyền = level 0, có truyền = level 1)',
    example: 'uuid-parent-id',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  parentId?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DynamicFieldDefinitionDto)
  @ArrayUnique<DynamicFieldDefinitionDto>((d) => d.key, {
    message: 'Khóa định nghĩa trường phải là duy nhất',
  })
  fieldDefinitions?: DynamicFieldDefinitionDto[];
}

export class UpdateScientificResearchTypeDto extends CreateScientificResearchTypeDto {}
