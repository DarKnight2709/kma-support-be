import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Trim } from 'src/shared/decorators/string-trim.decorator';
import { PaginationDto } from 'src/shared/dto/PaginationDto';
import { EntityStatus } from 'src/shared/enums/entity-status';

export class ProjectBatchDto {
  @ApiProperty({ description: 'Tên đợt đồ án', example: 'Đợt đồ án 1 năm 2025-2026' })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name!: string;

  @ApiProperty({ description: 'ID năm học', example: '550e8400-e29b-41d4-a716-446655440000' })
  @IsUUID()
  @IsNotEmpty()
  academicYearId!: string;

  @ApiPropertyOptional({ description: 'Trạng thái đợt đồ án', enum: EntityStatus, example: EntityStatus.OPEN })
  @IsOptional()
  @IsEnum(EntityStatus)
  status?: EntityStatus;
}

export class UpdateProjectBatchItemDto extends ProjectBatchDto {
  @ApiProperty({ description: 'ID đợt đồ án', example: '550e8400-e29b-41d4-a716-446655440001' })
  @IsUUID()
  @IsNotEmpty()
  id: string;
}

export class UpdateProjectBatchDto {
  @ApiProperty({ description: 'Danh sách đợt đồ án cần cập nhật', type: [UpdateProjectBatchItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique((item: UpdateProjectBatchItemDto) => item.id, {
    message: 'Danh sách đợt đồ án không được trùng ID',
  })
  @ValidateNested({ each: true })
  @Type(() => UpdateProjectBatchItemDto)
  data: UpdateProjectBatchItemDto[];
}

export class BatchDeleteProjectBatchesDto {
  @ApiProperty({
    description: 'Danh sách ID đợt đồ án cần xóa',
    type: [String],
    example: ['550e8400-e29b-41d4-a716-446655440001'],
  })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique({ message: 'Danh sách ID không được trùng lặp' })
  @IsUUID('4', { each: true })
  ids: string[];
}

export class ProjectBatchQueryDto extends PaginationDto {
  @ApiPropertyOptional({ description: 'Từ khóa tìm kiếm theo tên đợt đồ án' })
  @IsOptional()
  @Trim()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ description: 'ID năm học' })
  @IsOptional()
  @IsUUID()
  academicYearId?: string;
}

export class AcademicYearInProjectBatchResponseDto {
  @ApiProperty({ description: 'ID năm học', example: '550e8400-e29b-41d4-a716-446655440000' })
  id: string;

  @ApiProperty({ description: 'Mã năm học', example: '2025-2026' })
  yearCode: string;

  @ApiProperty({ description: 'Trạng thái năm học', enum: EntityStatus, example: EntityStatus.OPEN })
  status: EntityStatus;
}

export class ProjectBatchResponseDto {
  @ApiProperty({ description: 'ID đợt đồ án', example: '550e8400-e29b-41d4-a716-446655440001' })
  id: string;

  @ApiProperty({ description: 'Tên đợt đồ án', example: 'Đợt đồ án 1 năm 2025-2026' })
  name: string;

  @ApiProperty({ description: 'ID năm học', example: '550e8400-e29b-41d4-a716-446655440000' })
  academicYearId: string;

  @ApiProperty({ description: 'Trạng thái đợt đồ án', enum: EntityStatus, example: EntityStatus.OPEN })
  status: EntityStatus;

  @ApiProperty({ description: 'Thông tin năm học', type: AcademicYearInProjectBatchResponseDto })
  academicYear: AcademicYearInProjectBatchResponseDto;
}

export class ProjectBatchPaginationMetaDto {
  @ApiProperty({ description: 'Trang hiện tại', example: 1 })
  page: number;

  @ApiProperty({ description: 'Số bản ghi trên một trang', example: 50 })
  limit: number;

  @ApiProperty({ description: 'Tổng số bản ghi', example: 120 })
  total: number;

  @ApiProperty({ description: 'Tổng số trang', example: 3 })
  totalPages: number;
}

export class PaginatedProjectBatchResponseDto {
  @ApiProperty({ description: 'Danh sách đợt đồ án', type: [ProjectBatchResponseDto] })
  data: ProjectBatchResponseDto[];

  @ApiProperty({ description: 'Thông tin phân trang', type: ProjectBatchPaginationMetaDto })
  meta: ProjectBatchPaginationMetaDto;
}
