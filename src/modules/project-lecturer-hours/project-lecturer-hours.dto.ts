import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsOptional, IsUUID, Min } from 'class-validator';

export class CreateProjectLecturerHoursDto {
  @ApiProperty({
    description: 'Số giờ giảng viên đầu tiên',
    example: 10,
  })
  @IsInt()
  @IsNotEmpty()
  @Min(0)
  firstLecturerHours: number;

  @ApiProperty({
    description: 'Số giờ giảng viên thứ hai',
    example: 5,
  })
  @IsInt()
  @IsNotEmpty()
  @Min(0)
  secondLecturerHours: number;

  @ApiProperty({
    description: 'ID hệ đào tạo',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsUUID()
  @IsNotEmpty()
  educationalSystemId: string;
}

export class UpdateProjectLecturerHoursDto {
  @ApiProperty({
    description: 'Số giờ giảng viên đầu tiên',
    example: 10,
    required: false,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Type(() => Number)
  firstLecturerHours?: number;

  @ApiProperty({
    description: 'Số giờ giảng viên thứ hai',
    example: 5,
    required: false,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Type(() => Number)
  secondLecturerHours?: number;

  @ApiProperty({
    description: 'ID hệ đào tạo',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  educationalSystemId?: string;
}

export class ProjectLecturerHoursParamDto {
  @ApiProperty({
    description: 'ID của cấu hình giờ giảng viên',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsUUID()
  id: string;
}
