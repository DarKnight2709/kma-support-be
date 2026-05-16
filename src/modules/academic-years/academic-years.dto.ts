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

export class AcademicYearDto {
  @ApiProperty({ description: 'Mã năm học', example: '2025-2026' })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  yearCode: string;

  @ApiProperty({ description: 'Trạng thái năm học', enum: EntityStatus, example: EntityStatus.OPEN })
  @IsEnum(EntityStatus)
  @IsNotEmpty()
  status: EntityStatus;
}

export class UpdateAcademicYearItemDto extends AcademicYearDto {
  @ApiProperty({ description: 'ID năm học', example: '550e8400-e29b-41d4-a716-446655440000' })
  @IsUUID()
  @IsNotEmpty()
  id: string;
}

export class UpdateAcademicYearDto {
  @ApiProperty({ description: 'Danh sách năm học cần cập nhật', type: [UpdateAcademicYearItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique((item: UpdateAcademicYearItemDto) => item.id, { message: 'Danh sách năm học không được trùng ID' })
  @ValidateNested({ each: true })
  @Type(() => UpdateAcademicYearItemDto)
  data: UpdateAcademicYearItemDto[];
}

export class BatchDeleteAcademicYearsDto {
  @ApiProperty({
    description: 'Danh sách ID năm học cần xóa',
    type: [String],
    example: ['550e8400-e29b-41d4-a716-446655440000'],
  })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique({ message: 'Danh sách ID không được trùng lặp' })
  @IsUUID('4', { each: true })
  ids: string[];
}

export class AcademicYearQueryDto extends PaginationDto {
  @ApiPropertyOptional({ description: 'Từ khóa tìm kiếm (tìm trong mã năm học)' })
  @IsOptional()
  @Trim()
  @IsString()
  search?: string;
}

export class AcademicYearResponseDto {
  @ApiProperty({ description: 'ID năm học', example: '550e8400-e29b-41d4-a716-446655440000' })
  id: string;

  @ApiProperty({ description: 'Mã năm học', example: '2025-2026' })
  yearCode: string;

  @ApiProperty({ description: 'Trạng thái năm học', enum: EntityStatus, example: EntityStatus.OPEN })
  status: EntityStatus;
}

export class AcademicYearPaginationMetaDto {
  @ApiProperty({ description: 'Trang hiện tại', example: 1 })
  page: number;

  @ApiProperty({ description: 'Số bản ghi trên một trang', example: 50 })
  limit: number;

  @ApiProperty({ description: 'Tổng số bản ghi', example: 120 })
  total: number;

  @ApiProperty({ description: 'Tổng số trang', example: 3 })
  totalPages: number;
}

export class PaginatedAcademicYearResponseDto {
  @ApiProperty({ description: 'Danh sách năm học', type: [AcademicYearResponseDto] })
  data: AcademicYearResponseDto[];

  @ApiProperty({ description: 'Thông tin phân trang', type: AcademicYearPaginationMetaDto })
  meta: AcademicYearPaginationMetaDto;
}
