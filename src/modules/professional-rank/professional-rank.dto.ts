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

export class ProfessionalRankDto {
  @ApiProperty({ description: 'Hạng chức danh nghề nghiệp', example: 'Hạng III' })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name: string;

  @ApiPropertyOptional({ description: 'Mô tả', example: 'Giảng viên hạng III' })
  @IsOptional()
  @Trim()
  @IsString()
  description?: string;
}

export class UpdateProfessionalRankItemDto extends ProfessionalRankDto {
  @ApiProperty({ description: 'ID hạng chức danh nghề nghiệp', example: '550e8400-e29b-41d4-a716-446655440000' })
  @IsUUID()
  @IsNotEmpty()
  id: string;
}

export class UpdateProfessionalRankDto {
  @ApiProperty({
    description: 'Danh sách hạng chức danh nghề nghiệp cần cập nhật',
    type: [UpdateProfessionalRankItemDto],
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique((item: UpdateProfessionalRankItemDto) => item.id, { message: 'Danh sách hạng không được trùng ID' })
  @ValidateNested({ each: true })
  @Type(() => UpdateProfessionalRankItemDto)
  data: UpdateProfessionalRankItemDto[];
}

export class BatchDeleteProfessionalRanksDto {
  @ApiProperty({
    description: 'Danh sách ID hạng chức danh nghề nghiệp cần xóa',
    type: [String],
    example: ['550e8400-e29b-41d4-a716-446655440000'],
  })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique({ message: 'Danh sách ID không được trùng lặp' })
  @IsUUID('4', { each: true })
  ids: string[];
}

export class QueryProfessionalRankDto extends PaginationDto {
  @ApiPropertyOptional({ description: 'Từ khóa tìm kiếm' })
  @IsOptional()
  @Trim()
  @IsString()
  search?: string;
}

export class ProfessionalRankResponseDto {
  @ApiProperty({ description: 'ID hạng chức danh nghề nghiệp', example: '550e8400-e29b-41d4-a716-446655440000' })
  id: string;

  @ApiProperty({ description: 'Hạng chức danh nghề nghiệp', example: 'Hạng III' })
  name: string;

  @ApiPropertyOptional({ description: 'Mô tả', example: 'Giảng viên hạng III' })
  description?: string;
}

export class ProfessionalRankPaginationMetaDto {
  @ApiProperty({ description: 'Trang hiện tại', example: 1 })
  page: number;

  @ApiProperty({ description: 'Số bản ghi trên một trang', example: 50 })
  limit: number;

  @ApiProperty({ description: 'Tổng số bản ghi', example: 120 })
  total: number;

  @ApiProperty({ description: 'Tổng số trang', example: 3 })
  totalPages: number;
}

export class PaginatedProfessionalRankResponseDto {
  @ApiProperty({ description: 'Danh sách hạng chức danh nghề nghiệp', type: [ProfessionalRankResponseDto] })
  data: ProfessionalRankResponseDto[];

  @ApiProperty({ description: 'Thông tin phân trang', type: ProfessionalRankPaginationMetaDto })
  meta: ProfessionalRankPaginationMetaDto;
}
