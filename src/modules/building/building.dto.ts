import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Trim } from 'src/shared/decorators/string-trim.decorator';
import { PaginationDto } from 'src/shared/dto/PaginationDto';

export class BuildingDto {
  @ApiProperty({
    description: 'Tên tòa nhà',
    example: 'Nhà A',
  })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name: string;

  @ApiPropertyOptional({
    description: 'Mô tả tòa nhà',
    example: 'Tòa nhà A - Khu giảng đường chính',
  })
  @IsOptional()
  @Trim()
  @IsString()
  description?: string;
}

export class UpdateBuildingItemDto extends BuildingDto {
  @ApiProperty({
    description: 'ID tòa nhà',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsUUID()
  @IsNotEmpty()
  id: string;
}

export class UpdateBuildingDto {
  @ApiProperty({
    description: 'Danh sách tòa nhà cần cập nhật',
    type: [UpdateBuildingItemDto],
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique((item: UpdateBuildingItemDto) => item.id, { message: 'Danh sách tòa nhà không được trùng ID' })
  @ValidateNested({ each: true })
  @Type(() => UpdateBuildingItemDto)
  data: UpdateBuildingItemDto[];
}

export class BatchDeleteBuildingsDto {
  @ApiProperty({
    description: 'Danh sách ID tòa nhà cần xóa',
    type: [String],
    example: ['550e8400-e29b-41d4-a716-446655440000'],
  })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique({ message: 'Danh sách ID không được trùng lặp' })
  @IsUUID('4', { each: true })
  ids: string[];
}

export class BuildingQueryDto extends PaginationDto {
  @ApiPropertyOptional({
    description: 'Từ khóa tìm kiếm (tìm trong tên)',
  })
  @IsOptional()
  @Trim()
  @IsString()
  search?: string;
}

export class BuildingResponseDto {
  @ApiProperty({ description: 'ID tòa nhà', example: '550e8400-e29b-41d4-a716-446655440000' })
  id: string;

  @ApiProperty({ description: 'Tên tòa nhà', example: 'Nhà A' })
  name: string;

  @ApiPropertyOptional({ description: 'Mô tả tòa nhà', example: 'Tòa nhà A - Khu giảng đường chính' })
  description?: string;
}

export class BuildingPaginationMetaDto {
  @ApiProperty({ description: 'Trang hiện tại', example: 1 })
  page: number;

  @ApiProperty({ description: 'Số bản ghi trên một trang', example: 50 })
  limit: number;

  @ApiProperty({ description: 'Tổng số bản ghi', example: 120 })
  total: number;

  @ApiProperty({ description: 'Tổng số trang', example: 3 })
  totalPages: number;
}

export class PaginatedBuildingResponseDto {
  @ApiProperty({ description: 'Danh sách tòa nhà', type: [BuildingResponseDto] })
  data: BuildingResponseDto[];

  @ApiProperty({ description: 'Thông tin phân trang', type: BuildingPaginationMetaDto })
  meta: BuildingPaginationMetaDto;
}
