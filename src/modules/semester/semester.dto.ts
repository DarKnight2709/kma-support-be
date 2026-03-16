import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty, IsNumber, IsOptional, IsString, IsUUID } from 'class-validator';
import { Trim } from 'src/shared/decorators/string-trim.decorator';
import { EntityStatus } from 'src/shared/enums/entity-status';
import { PaginationDto } from 'src/shared/dto/PaginationDto';

export class SemesterDto {
  @ApiProperty({
    description: 'Tên kì học',
    example: 'Học kỳ 1 năm 2025-2026',
  })
  @Trim()
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiPropertyOptional({
    description: 'ID kì học cha (null nếu là kì học gốc)',
  })
  @IsOptional()
  @Trim()
  @IsString()
  parentId?: string | null;

  @ApiPropertyOptional({
    description: 'ID năm học (bắt buộc cho level 0, null cho level 1)',
  })
  @IsOptional()
  @IsUUID()
  academicYearId?: string | null;

  @ApiPropertyOptional({
    description: 'Trạng thái kì học',
    example: EntityStatus.OPEN,
    enum: EntityStatus,
  })
  @IsOptional()
  @IsEnum(EntityStatus)
  status?: EntityStatus;
}

export class SemesterQueryDto extends PaginationDto {
  @ApiPropertyOptional({
    description: 'Từ khóa tìm kiếm (tìm trong tên kì học)',
  })
  @IsOptional()
  @Trim()
  @IsString()
  search?: string;

  @ApiPropertyOptional({
    description: 'Cấp độ của kì học',
  })
  @IsOptional()
  @IsNumber()
  level?: number;

  @ApiPropertyOptional({
    description: 'ID năm học',
  })
  @IsOptional()
  @IsUUID()
  academicYearId?: string;
}
