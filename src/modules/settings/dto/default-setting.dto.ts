import { ApiProperty } from '@nestjs/swagger';
import { IsNumber, IsUUID } from 'class-validator';

export class DefaultSettingDto {
  // Default chung cho năm học và kỳ học
  @ApiProperty({ description: 'ID năm học mặc định' })
  @IsUUID()
  academicYearId: string;

  @ApiProperty({ description: 'ID hệ đào tạo mặc định' })
  @IsUUID()
  educationalSystemId: string;

  @ApiProperty({ description: 'ID hệ đào tạo đồ án mặc định' })
  @IsUUID()
  educationalSystemProjectId: string;

  @ApiProperty({ description: 'ID hạng chứ danh nghề nghiệp mặc định' })
  @IsUUID()
  professionalRankId: string;

  @ApiProperty({
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: true,
  })
  @IsUUID()
  semesterId: string;

  @ApiProperty({
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: true,
  })
  @IsUUID()
  projectBatchId: string;

  @ApiProperty({
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: true,
  })
  @IsUUID()
  semesterChildId: string;

  @ApiProperty({ description: 'Giới hạn mặc định' })
  @IsNumber()
  limit: number;
}
