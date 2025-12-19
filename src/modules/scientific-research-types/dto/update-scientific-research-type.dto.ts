import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';
import { DynamicFieldsSchema } from 'src/database/interface/scientific-research-types.types';
import { Trim } from 'src/shared/decorators/string-trim.decorator';

export class UpdateScientificResearchTypeDto {
  @ApiProperty({
    description: 'Tên loại nghiên cứu khoa học',
    example: 'Đề tài cấp Nhà nước',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString({ message: 'Tên phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'Tên không được để trống' })
  name?: string;

  @ApiProperty({
    description: 'Loại nghiên cứu khoa học có liên quan đến khoa/phòng ban',
    example: true,
    required: false,
  })
  @IsOptional()
  @IsBoolean({ message: 'withFacultyDepartment phải là boolean' })
  withFacultyDepartment?: boolean;

  @ApiProperty({
    description:
      'Loại nghiên cứu khoa học có được chia đều số giờ quy chuẩn cho các thành viên tham gia',
    example: false,
    required: false,
  })
  @IsOptional()
  @IsBoolean({ message: 'divideEqually phải là boolean' })
  divideEqually?: boolean;

  @ApiProperty({
    description: 'Số giờ tiêu chuẩn cho loại nghiên cứu khoa học',
    example: 40,
    required: false,
  })
  @IsOptional()
  @IsNumber({}, { message: 'standardHours phải là số' })
  @Min(0, { message: 'Số giờ tiêu chuẩn phải lớn hơn hoặc bằng 0' })
  standardHours?: number;

  @ApiProperty({
    description: 'ID của loại cha',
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
