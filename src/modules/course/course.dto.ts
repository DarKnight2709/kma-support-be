import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';
import { Trim } from 'src/shared/decorators/string-trim.decorator';
import { KyHoc } from 'src/shared/enums/semester.enum';
import { PaginationDto } from '../../shared/dto/PaginationDto';

export class CreateCourseDto {
  @ApiProperty({
    description: 'Mã học phần',
    example: 'CS101',
  })
  @Trim()
  @IsString()
  @IsNotEmpty()
  courseCode: string;

  @ApiProperty({
    description: 'Tên học phần',
    example: 'Lập trình cơ bản',
  })
  @Trim()
  @IsString()
  @IsNotEmpty()
  courseName: string;

  @ApiProperty({
    description: 'Số tín chỉ',
    example: 3,
    minimum: 1,
    maximum: 10,
  })
  @IsNumber()
  @IsInt()
  @Min(1)
  @Max(10)
  credits: number;

  @ApiProperty({
    description: 'Kỳ học',
    enum: KyHoc,
    required: false,
  })
  @IsOptional()
  @IsEnum(KyHoc)
  semester?: KyHoc;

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

export class UpdateCourseDto extends CreateCourseDto {}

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
    description: 'Kỳ học để lọc',
    enum: KyHoc,
    required: false,
  })
  @IsOptional()
  @IsEnum(KyHoc)
  semester?: KyHoc;
}
