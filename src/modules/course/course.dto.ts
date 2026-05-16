import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Trim } from 'src/shared/decorators/string-trim.decorator';
import { PaginationDto } from 'src/shared/dto/PaginationDto';

export class CourseDto {
  @ApiProperty({
    description: 'Mã học phần',
    example: 'CS101',
  })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  courseCode: string;

  @ApiProperty({
    description: 'Tên học phần',
    example: 'Lập trình cơ bản',
  })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  courseName: string;

  @ApiProperty({
    description: 'Số tín chỉ',
    example: 3,
    minimum: 1,
    maximum: 10,
  })
  @Type(() => Number)
  @IsNumber()
  @IsInt()
  @Min(1)
  @Max(10)
  credits: number;

  @ApiProperty({
    description: 'Kỳ học',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  semesterId?: string;

  @ApiProperty({
    description: 'Mô tả học phần',
    example: 'Học phần cung cấp kiến thức cơ bản về lập trình',
    required: false,
  })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiProperty({
    description: 'ID khoa phụ trách',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string;

  @ApiProperty({
    description: 'ID bộ môn phụ trách',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  subjectId?: string;
}

export class QueryCourseDto extends PaginationDto {
  @ApiProperty({
    description: 'Từ khóa tìm kiếm (tìm trong mã và tên học phần)',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  search?: string;

  @ApiProperty({
    description: 'ID khoa để lọc',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string;

  @ApiProperty({
    description: 'ID bộ môn để lọc',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  subjectId?: string;

  @ApiProperty({
    description: 'Kỳ học',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  semesterId?: string;
}

export class UpdateCourseItemDto extends CourseDto {
  @ApiProperty({
    description: 'ID học phần',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsUUID()
  @IsNotEmpty()
  id: string;
}

export class UpdateCourseDto {
  @ApiProperty({
    description: 'Danh sách học phần cần cập nhật',
    type: [UpdateCourseItemDto],
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique((item: UpdateCourseItemDto) => item.id, { message: 'Danh sách học phần không được trùng ID' })
  @ValidateNested({ each: true })
  @Type(() => UpdateCourseItemDto)
  data: UpdateCourseItemDto[];
}

export class BatchDeleteCoursesDto {
  @ApiProperty({
    description: 'Danh sách ID học phần cần xóa',
    type: [String],
    example: ['123e4567-e89b-12d3-a456-426614174000'],
  })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique({ message: 'Danh sách ID không được trùng lặp' })
  @IsUUID('4', { each: true })
  ids: string[];
}

export class FacultyDepartmentInCourseResponseDto {
  @ApiProperty({ description: 'ID khoa/phòng ban' })
  id: string;

  @ApiProperty({ description: 'Tên khoa/phòng ban' })
  name: string;

  @ApiProperty({ description: 'Mã khoa/phòng ban' })
  code: string;
}

export class SubjectInCourseResponseDto {
  @ApiProperty({ description: 'ID bộ môn' })
  id: string;

  @ApiProperty({ description: 'Tên bộ môn' })
  name: string;

  @ApiProperty({ description: 'Mã bộ môn' })
  code: string;
}

export class SemesterInCourseResponseDto {
  @ApiProperty({ description: 'ID kỳ học' })
  id: string;

  @ApiProperty({ description: 'Tên kỳ học' })
  name: string;
}

export class CourseResponseDto {
  @ApiProperty({ description: 'ID học phần' })
  id: string;

  @ApiProperty({ description: 'Mã học phần' })
  courseCode: string;

  @ApiProperty({ description: 'Tên học phần' })
  courseName: string;

  @ApiProperty({ description: 'Số tín chỉ' })
  credits: number;

  @ApiProperty({ description: 'Mô tả học phần', required: false })
  description?: string;

  @ApiProperty({ description: 'ID khoa phụ trách', required: false })
  facultyDepartmentId?: string | null;

  @ApiProperty({ description: 'ID bộ môn phụ trách', required: false })
  subjectId?: string | null;

  @ApiProperty({ description: 'ID kỳ học', required: false })
  semesterId?: string | null;

  @ApiProperty({ description: 'Khoa phụ trách', type: FacultyDepartmentInCourseResponseDto, required: false })
  facultyDepartment?: FacultyDepartmentInCourseResponseDto;

  @ApiProperty({ description: 'Bộ môn phụ trách', type: SubjectInCourseResponseDto, required: false })
  subject?: SubjectInCourseResponseDto;

  @ApiProperty({ description: 'Kỳ học', type: SemesterInCourseResponseDto, required: false })
  semester?: SemesterInCourseResponseDto;
}

export class CoursePaginationMetaDto {
  @ApiProperty({ description: 'Trang hiện tại', example: 1 })
  page: number;

  @ApiProperty({ description: 'Số bản ghi trên một trang', example: 50 })
  limit: number;

  @ApiProperty({ description: 'Tổng số bản ghi', example: 120 })
  total: number;

  @ApiProperty({ description: 'Tổng số trang', example: 3 })
  totalPages: number;
}

export class PaginatedCourseResponseDto {
  @ApiProperty({ description: 'Danh sách học phần', type: [CourseResponseDto] })
  data: CourseResponseDto[];

  @ApiProperty({ description: 'Thông tin phân trang', type: CoursePaginationMetaDto })
  meta: CoursePaginationMetaDto;
}
