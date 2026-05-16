import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMinSize,
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { Trim } from 'src/shared/decorators/string-trim.decorator';
import { PaginationDto } from 'src/shared/dto/PaginationDto';

export class ExemptionPercentageDto {
  @ApiProperty({ description: 'Phần trăm miễn giảm', example: 50, minimum: 0, maximum: 100 })
  @Type(() => Number)
  @IsNumber()
  @IsNotEmpty()
  @Min(0)
  @Max(100)
  percentage: number;

  @ApiProperty({ description: 'Lý do miễn giảm', example: 'Giảng viên có bằng tiến sĩ' })
  @Trim()
  @IsString()
  @IsNotEmpty()
  reason: string;
}

export class UpdateExemptionPercentageItemDto extends ExemptionPercentageDto {
  @ApiProperty({ description: 'ID phần trăm miễn giảm', example: '550e8400-e29b-41d4-a716-446655440000' })
  @IsUUID()
  @IsNotEmpty()
  id: string;
}

export class UpdateExemptionPercentageDto {
  @ApiProperty({ description: 'Danh sách phần trăm miễn giảm cần cập nhật', type: [UpdateExemptionPercentageItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique((item: UpdateExemptionPercentageItemDto) => item.id, {
    message: 'Danh sách phần trăm miễn giảm không được trùng ID',
  })
  @ValidateNested({ each: true })
  @Type(() => UpdateExemptionPercentageItemDto)
  data: UpdateExemptionPercentageItemDto[];
}

export class BatchDeleteExemptionPercentagesDto {
  @ApiProperty({
    description: 'Danh sách ID phần trăm miễn giảm cần xóa',
    type: [String],
    example: ['550e8400-e29b-41d4-a716-446655440000'],
  })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique({ message: 'Danh sách ID không được trùng lặp' })
  @IsUUID('4', { each: true })
  ids: string[];
}

export class QueryExemptionPercentageDto extends PaginationDto {
  @ApiPropertyOptional({ description: 'Từ khóa tìm kiếm (tìm trong lý do miễn giảm)' })
  @IsOptional()
  @Trim()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ description: 'Phần trăm miễn giảm để lọc' })
  @IsOptional()
  @Transform(({ value }) => (value === undefined || value === null || value === '' ? undefined : Number(value)))
  @IsNumber()
  @Min(0)
  @Max(100)
  percentage?: number;
}

export class ExemptionPercentageResponseDto {
  @ApiProperty({ description: 'ID phần trăm miễn giảm', example: '550e8400-e29b-41d4-a716-446655440000' })
  id: string;

  @ApiProperty({ description: 'Phần trăm miễn giảm', example: 50 })
  percentage: number;

  @ApiProperty({ description: 'Lý do miễn giảm', example: 'Giảng viên có bằng tiến sĩ' })
  reason: string;
}

export class ExemptionPercentagePaginationMetaDto {
  @ApiProperty({ description: 'Trang hiện tại', example: 1 })
  page: number;

  @ApiProperty({ description: 'Số bản ghi trên một trang', example: 50 })
  limit: number;

  @ApiProperty({ description: 'Tổng số bản ghi', example: 120 })
  total: number;

  @ApiProperty({ description: 'Tổng số trang', example: 3 })
  totalPages: number;
}

export class PaginatedExemptionPercentageResponseDto {
  @ApiProperty({ description: 'Danh sách phần trăm miễn giảm', type: [ExemptionPercentageResponseDto] })
  data: ExemptionPercentageResponseDto[];

  @ApiProperty({ description: 'Thông tin phân trang', type: ExemptionPercentagePaginationMetaDto })
  meta: ExemptionPercentagePaginationMetaDto;
}
