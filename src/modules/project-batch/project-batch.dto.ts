import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty, IsOptional, IsString, IsUUID } from 'class-validator';
import { Trim } from 'src/shared/decorators/string-trim.decorator';
import { EntityStatus } from 'src/shared/enums/entity-status';
import { PaginationDto } from 'src/shared/dto/PaginationDto';

export class ProjectBatchDto {
  @ApiProperty({
    description: 'Tên đợt đồ án',
    example: 'Đợt đồ án 1 năm 2025-2026',
  })
  @Trim()
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiProperty({
    description: 'ID năm học',
  })
  @IsUUID()
  @IsNotEmpty()
  academicYearId!: string;

  @ApiPropertyOptional({
    description: 'Trạng thái đợt đồ án',
    example: EntityStatus.OPEN,
    enum: EntityStatus,
  })
  @IsOptional()
  @IsEnum(EntityStatus)
  status?: EntityStatus;
}

export class ProjectBatchQueryDto extends PaginationDto {
  @ApiProperty({
    description: 'Từ khóa tìm kiếm theo tên đợt đồ án',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  search?: string;

  @ApiProperty({
    description: 'ID năm học',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  academicYearId?: string;
}
