import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsNotEmpty, IsNumber, IsOptional, IsString } from 'class-validator';
import { Trim } from 'src/shared/decorators/string-trim.decorator';
import { PaginationDto } from '../../shared/dto/PaginationDto';

export class CreateExemptionPercentageDto {
  @ApiProperty({
    description: 'Phần trăm miễn giảm',
    example: 50,
  })
  @IsNumber()
  @IsNotEmpty()
  percentage: number;

  @ApiProperty({
    description: 'Lý do miễn giảm',
    example: 'Giảng viên có bằng tiến sĩ',
  })
  @Trim()
  @IsString()
  @IsNotEmpty()
  reason: string;
}

export class UpdateExemptionPercentageDto extends CreateExemptionPercentageDto {}

export class QueryExemptionPercentageDto extends PaginationDto {
  @ApiProperty({
    description: 'Từ khóa tìm kiếm (tìm trong lý do miễn giảm)',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  search?: string;

  @ApiProperty({
    description: 'Phần trăm miễn giảm để lọc',
    required: false,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  percentage?: number;
}
