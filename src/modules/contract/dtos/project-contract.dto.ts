import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, IsUUID } from 'class-validator';
import { Trim } from 'src/shared/decorators/string-trim.decorator';
import { PaginationDto } from 'src/shared/dto/PaginationDto';

export class ExpectedProjectContractDto extends PaginationDto {
  @ApiPropertyOptional({ description: 'Tìm kiếm theo tên giảng viên mời' })
  @IsOptional()
  @Trim()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ description: 'ID giảng viên mời' })
  @IsOptional()
  @IsUUID()
  visitingLecturerId?: string;

  @ApiPropertyOptional({ description: 'ID khoa/phòng ban' })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string;

  @ApiPropertyOptional({ description: 'Đợt đồ án' })
  @IsUUID()
  projectBatchId!: string;

  @ApiPropertyOptional({ description: 'ID hệ đào tạo' })
  @IsUUID()
  educationalSystemId!: string;
}

export class ProjectContractToApproveDto extends PaginationDto {
  @ApiPropertyOptional({ description: 'Tìm kiếm theo tên giảng viên mời' })
  @IsOptional()
  @Trim()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ description: 'ID giảng viên mời' })
  @IsOptional()
  @IsUUID()
  visitingLecturerId?: string;

  @ApiPropertyOptional({ description: 'ID khoa/phòng ban' })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string;

  @ApiPropertyOptional({ description: 'Đợt đồ án' })
  @IsOptional()
  @IsUUID()
  projectBatchId?: string;

  @ApiPropertyOptional({ description: 'ID hệ đào tạo' })
  @IsOptional()
  @IsUUID()
  educationalSystemId?: string;
}

export class VistingLecturerProjectStatisticsDto extends PaginationDto {
  @ApiPropertyOptional({
    description: 'ID giảng viên mời',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsOptional()
  @IsUUID()
  visitingLecturerId?: string;

  @ApiPropertyOptional({
    description: 'ID hệ đào tạo',
    example: '123e4567-e89b-12d3-a456-426614174001',
  })
  @IsOptional()
  @IsUUID()
  educationalSystemId?: string;

  @ApiProperty({
    description: 'ID năm học để lọc',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: true,
  })
  @IsNotEmpty()
  @IsUUID()
  academicYearId!: string;

  @ApiPropertyOptional({
    description: 'ID đợt đồ án để lọc',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsOptional()
  @IsUUID()
  projectBatchId?: string;

  @ApiPropertyOptional({
    description: 'ID khoa/phòng ban',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string;
}

export class ConvertProjectToContractDto {
  @ApiProperty({
    description: 'ID đợt đồ án',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: true,
  })
  @IsNotEmpty()
  @IsUUID()
  projectBatchId!: string;
}
