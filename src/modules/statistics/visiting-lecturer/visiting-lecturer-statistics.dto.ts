import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';

export class QueryVisitingLecturerStatisticsDto {
  @ApiProperty({
    description: 'ID năm học',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsUUID()
  academicYearId: string;

  @ApiPropertyOptional({ description: 'ID kỳ học của hợp đồng quy chuẩn' })
  @IsOptional()
  @IsUUID()
  semesterId?: string;

  @ApiPropertyOptional({ description: 'ID đợt đồ án của hợp đồng đồ án' })
  @IsOptional()
  @IsUUID()
  projectBatchId?: string;

  @ApiPropertyOptional({ description: 'ID khoa/phòng ban' })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string;

  @ApiPropertyOptional({ description: 'ID hệ đào tạo' })
  @IsOptional()
  @IsUUID()
  educationalSystemId?: string;

  @ApiPropertyOptional({ description: 'ID giảng viên mời' })
  @IsOptional()
  @IsUUID()
  visitingLecturerId?: string;
}
