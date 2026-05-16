import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Trim } from 'src/shared/decorators/string-trim.decorator';
import { PaginationDto } from 'src/shared/dto/PaginationDto';
import { IsBooleanCustom } from 'src/shared/decorators/is-boolean-custom.decorator';

export class FacultyDepartmentDto {
  @ApiProperty({
    description: 'Mã khoa/phòng ban',
    example: 'CNTT',
  })
  @IsNotEmpty()
  @Trim()
  @IsString()
  @MaxLength(255)
  code: string;

  @ApiProperty({
    description: 'Ký hiệu khoa/phòng ban',
    example: 'KH',
  })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(255)
  symbol?: string;

  @ApiProperty({
    description: 'Tên khoa/phòng ban',
    example: 'Công nghệ thông tin',
  })
  @IsNotEmpty()
  @Trim()
  @IsString()
  @MaxLength(255)
  name: string;

  @ApiProperty({
    description: 'Mô tả khoa/phòng ban',
    example: 'Khoa Công nghệ thông tin',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  description?: string;

  @ApiProperty({
    description: 'Có phải là khoa không (true: khoa, false: phòng ban)',
    example: true,
  })
  @IsBoolean()
  isFaculty: boolean;
}

export class QueryFacultyDepartmentDto extends PaginationDto {
  @ApiProperty({
    description: 'Từ khóa tìm kiếm (tìm trong tên và mã)',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  search?: string;

  @ApiProperty({
    description: 'Lọc theo loại (true: chỉ khoa, false: chỉ phòng ban)',
    required: false,
  })
  @IsOptional()
  @IsBooleanCustom()
  isFaculty?: boolean;
}

export class UpdateFacultyDepartmentItemDto extends FacultyDepartmentDto {
  @ApiProperty({ description: 'ID khoa/phòng ban', example: '123e4567-e89b-12d3-a456-426614174000' })
  @IsUUID()
  @IsNotEmpty()
  id: string;
}

export class UpdateFacultyDepartmentDto {
  @ApiProperty({ description: 'Danh sách khoa/phòng ban cần cập nhật', type: [UpdateFacultyDepartmentItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique((item: UpdateFacultyDepartmentItemDto) => item.id, {
    message: 'Danh sách khoa/phòng ban không được trùng ID',
  })
  @ValidateNested({ each: true })
  @Type(() => UpdateFacultyDepartmentItemDto)
  data: UpdateFacultyDepartmentItemDto[];
}

export class BatchDeleteFacultyDepartmentsDto {
  @ApiProperty({
    description: 'Danh sách ID khoa/phòng ban cần xóa',
    type: [String],
    example: ['123e4567-e89b-12d3-a456-426614174000'],
  })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique({ message: 'Danh sách ID không được trùng lặp' })
  @IsUUID('4', { each: true })
  ids: string[];
}

export class FacultyDepartmentResponseDto {
  @ApiProperty({ description: 'ID khoa/phòng ban' })
  id: string;

  @ApiProperty({ description: 'Mã khoa/phòng ban' })
  code: string;

  @ApiProperty({ description: 'Tên khoa/phòng ban' })
  name: string;

  @ApiProperty({ description: 'Ký hiệu khoa/phòng ban', required: false })
  symbol?: string;

  @ApiProperty({ description: 'Mô tả khoa/phòng ban', required: false })
  description?: string;

  @ApiProperty({ description: 'Có phải là khoa không' })
  isFaculty: boolean;
}

export class FacultyDepartmentPaginationMetaDto {
  @ApiProperty({ description: 'Trang hiện tại', example: 1 })
  page: number;

  @ApiProperty({ description: 'Số bản ghi trên một trang', example: 50 })
  limit: number;

  @ApiProperty({ description: 'Tổng số bản ghi', example: 120 })
  total: number;

  @ApiProperty({ description: 'Tổng số trang', example: 3 })
  totalPages: number;
}

export class PaginatedFacultyDepartmentResponseDto {
  @ApiProperty({ description: 'Danh sách khoa/phòng ban', type: [FacultyDepartmentResponseDto] })
  data: FacultyDepartmentResponseDto[];

  @ApiProperty({ description: 'Thông tin phân trang', type: FacultyDepartmentPaginationMetaDto })
  meta: FacultyDepartmentPaginationMetaDto;
}
