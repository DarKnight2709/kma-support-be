import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, IsUUID } from 'class-validator';
import { Trim } from 'src/shared/decorators/string-trim.decorator';
import { PaginationDto } from 'src/shared/dto/PaginationDto';

export class ExpectedStandardContractDto extends PaginationDto {
  @ApiProperty({
    description: 'ID giảng viên mời',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  visitingLecturerId?: string;

  @ApiProperty({
    description: 'ID hệ đào tạo',
    example: '123e4567-e89b-12d3-a456-426614174001',
    required: true,
  })
  @IsUUID()
  educationalSystemId: string;

  @ApiProperty({
    description: 'ID kì học để lọc',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: true,
  })
  @IsUUID()
  semesterId: string;

  @ApiProperty({
    description: 'ID khoa/phòng ban',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string;

  @ApiProperty({
    description: 'Tìm kiếm theo tên hoặc mã giảng viên',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  search?: string;
}

export class StandardContractToApproveDto extends PaginationDto {
  @ApiProperty({
    description: 'ID giảng viên mời',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  visitingLecturerId?: string;

  @ApiProperty({
    description: 'ID hệ đào tạo',
    example: '123e4567-e89b-12d3-a456-426614174001',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  educationalSystemId?: string;

  @ApiProperty({
    description: 'Kỳ học để lọc',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: true,
  })
  @IsNotEmpty()
  @IsUUID()
  semesterId!: string;

  @ApiProperty({
    description: 'ID khoa/phòng ban',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string;
}

export class VistingLecturerClassStatisticsDto extends PaginationDto {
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
    description: 'Kỳ học để lọc',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsOptional()
  @IsUUID()
  semesterId?: string;

  @ApiPropertyOptional({
    description: 'ID khoa/phòng ban',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string;
}

export class ConvertStandardToContractDto {
  @ApiProperty({
    description: 'ID kỳ học',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: true,
  })
  @IsNotEmpty()
  @IsUUID()
  semesterId!: string;
}
