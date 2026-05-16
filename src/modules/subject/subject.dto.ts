import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Trim } from 'src/shared/decorators/string-trim.decorator';
import { PaginationDto } from '../../shared/dto/PaginationDto';

export class CreateSubjectDto {
  @ApiProperty({
    description: 'Mã bộ môn',
    example: 'CNTT101',
  })
  @IsNotEmpty()
  @Trim()
  @IsString()
  @MaxLength(255)
  code: string;

  @ApiProperty({
    description: 'Tên bộ môn',
    example: 'Lập trình căn bản',
  })
  @IsNotEmpty()
  @Trim()
  @IsString()
  @MaxLength(255)
  name: string;

  @ApiProperty({
    description: 'Mô tả bộ môn',
    example: 'Bộ môn về lập trình cơ bản',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  description?: string;

  @ApiProperty({
    description: 'ID của phòng ban (chỉ chọn phòng ban, không thể chọn khoa)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsNotEmpty()
  @IsUUID()
  facultyDepartmentId: string;

  @ApiProperty({
    description: 'ID của trưởng bộ môn',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  headOfDepartmentId?: string;
}

export class UpdateSubjectItemDto extends CreateSubjectDto {
  @ApiProperty({ description: 'ID bộ môn', example: '123e4567-e89b-12d3-a456-426614174000' })
  @IsUUID()
  @IsNotEmpty()
  id: string;
}

export class BatchUpdateSubjectDto {
  @ApiProperty({ description: 'Danh sách bộ môn cần cập nhật', type: [UpdateSubjectItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique((item: UpdateSubjectItemDto) => item.id, { message: 'Danh sách bộ môn không được trùng ID' })
  @ValidateNested({ each: true })
  @Type(() => UpdateSubjectItemDto)
  data: UpdateSubjectItemDto[];
}

export class BatchDeleteSubjectsDto {
  @ApiProperty({
    description: 'Danh sách ID bộ môn cần xóa',
    type: [String],
    example: ['123e4567-e89b-12d3-a456-426614174000'],
  })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique({ message: 'Danh sách ID không được trùng lặp' })
  @IsUUID('4', { each: true })
  ids: string[];
}

export class QuerySubjectDto extends PaginationDto {
  @ApiProperty({
    description: 'Từ khóa tìm kiếm (tìm trong tên và mã bộ môn)',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  search?: string;

  @ApiProperty({
    description: 'Lọc theo phòng ban',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string;
}

export class FacultyDepartmentInSubjectResponseDto {
  @ApiProperty({ description: 'ID khoa/phòng ban' })
  id: string;

  @ApiProperty({ description: 'Tên khoa/phòng ban' })
  name: string;

  @ApiProperty({ description: 'Mã khoa/phòng ban' })
  code: string;

  @ApiProperty({ description: 'Có phải là khoa không' })
  isFaculty: boolean;
}

export class HeadOfDepartmentInSubjectResponseDto {
  @ApiProperty({ description: 'ID trưởng bộ môn' })
  id: string;

  @ApiProperty({ description: 'Họ tên trưởng bộ môn' })
  fullName: string;

  @ApiProperty({ description: 'Mã nhân viên', required: false })
  code?: string;
}

export class SubjectResponseDto {
  @ApiProperty({ description: 'ID bộ môn' })
  id: string;

  @ApiProperty({ description: 'Mã bộ môn' })
  code: string;

  @ApiProperty({ description: 'Tên bộ môn' })
  name: string;

  @ApiProperty({ description: 'Mô tả bộ môn', required: false })
  description?: string;

  @ApiProperty({ description: 'ID khoa/phòng ban' })
  facultyDepartmentId: string;

  @ApiProperty({ description: 'ID trưởng bộ môn', required: false })
  headOfDepartmentId?: string | null;

  @ApiProperty({ description: 'Khoa/phòng ban', type: FacultyDepartmentInSubjectResponseDto })
  facultyDepartment: FacultyDepartmentInSubjectResponseDto;

  @ApiProperty({ description: 'Trưởng bộ môn', type: HeadOfDepartmentInSubjectResponseDto, required: false })
  headOfDepartment?: HeadOfDepartmentInSubjectResponseDto | null;
}

export class SubjectPaginationMetaDto {
  @ApiProperty({ description: 'Trang hiện tại', example: 1 })
  page: number;

  @ApiProperty({ description: 'Số bản ghi trên một trang', example: 50 })
  limit: number;

  @ApiProperty({ description: 'Tổng số bản ghi', example: 120 })
  total: number;

  @ApiProperty({ description: 'Tổng số trang', example: 3 })
  totalPages: number;
}

export class PaginatedSubjectResponseDto {
  @ApiProperty({ description: 'Danh sách bộ môn', type: [SubjectResponseDto] })
  data: SubjectResponseDto[];

  @ApiProperty({ description: 'Thông tin phân trang', type: SubjectPaginationMetaDto })
  meta: SubjectPaginationMetaDto;
}
