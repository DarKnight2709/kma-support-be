import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  ValidateNested,
} from 'class-validator';
import { DynamicFieldsSchema } from 'src/database/interface/scientific-research-types.types';
import { Trim } from 'src/shared/decorators/string-trim.decorator';

export class ScientificResearchTypeItemDto {
  @ApiProperty({
    description: 'Tên loại nghiên cứu khoa học',
    example: 'Đề tài cấp Nhà nước',
  })
  @Trim()
  @IsString()
  @IsNotEmpty({ message: 'Tên loại nghiên cứu khoa học không được để trống' })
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
    description:
      'Loại nghiên cứu khoa học có được chia đều số giờ quy chuẩn cho các thành viên tham gia',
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
    description:
      'ID của loại cha (không truyền = level 0, có truyền = level 1)',
    example: 'uuid-parent-id',
    required: false,
  })
  @IsOptional()
  @IsUUID('4', { message: 'ID cha phải là UUID hợp lệ' })
  parentId?: string;

  @ApiPropertyOptional({
    description:
      'Schema định nghĩa các dynamic fields (chỉ áp dụng cho level 0)',
    type: 'object',
    additionalProperties: true,
    example: {
      publicationDate: {
        type: 'date',
        required: true,
        label: 'Ngày xuất bản',
      },
      journalName: {
        type: 'string',
        required: false,
        label: 'Tên tạp chí',
      },
    },
  })
  @IsOptional()
  @IsObject()
  dynamicFieldsSchema?: DynamicFieldsSchema;
}

export class CreateScientificResearchTypeDto {
  @ApiProperty({
    description: 'Danh sách loại nghiên cứu khoa học cần tạo',
    type: [ScientificResearchTypeItemDto],
  })
  @IsArray({ message: 'Dữ liệu phải là một mảng' })
  @ValidateNested({ each: true })
  @Type(() => ScientificResearchTypeItemDto)
  @ArrayMaxSize(50, { message: 'Tối đa 50 loại nghiên cứu khoa học' })
  items: ScientificResearchTypeItemDto[];
}
