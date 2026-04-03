import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, IsUUID } from 'class-validator';
import { Trim } from 'src/shared/decorators/string-trim.decorator';

export const StatsScientificRearchType = {
  TYPE: 'type',
  FACULTY_DEPARTMENT: 'facultyDepartment',
  USER: 'user',
} as const;

export type StatsScientificRearchType = (typeof StatsScientificRearchType)[keyof typeof StatsScientificRearchType];

export class GetStatsScientificResearchDto {
  @ApiProperty({
    description: 'Loại thống kê',
    example: StatsScientificRearchType.TYPE,
  })
  @IsEnum(StatsScientificRearchType)
  statsType: StatsScientificRearchType;

  @ApiPropertyOptional({
    description: 'ID năm học',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsOptional()
  @IsUUID()
  academicYearId?: string;

  @ApiPropertyOptional({
    description: 'ID khoa/phòng ban',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string;

  @ApiPropertyOptional({
    description: 'Từ khóa tìm kiếm',
    example: 'Nghiên cứu về AI',
  })
  @IsOptional()
  @Trim()
  @IsString()
  search?: string;

  @ApiPropertyOptional({
    description: 'ID loại nghiên cứu khoa học',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsOptional()
  @IsUUID()
  typeId?: string;

  @ApiPropertyOptional({
    description: 'ID người dùng (để lấy thống kê chi tiết của một user)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsOptional()
  @IsUUID()
  userId?: string;
}
