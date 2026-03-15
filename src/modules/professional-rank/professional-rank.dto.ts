import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { Trim } from 'src/shared/decorators/string-trim.decorator';
import { PaginationDto } from '../../shared/dto/PaginationDto';

export class CreateProfessionalRankDto {
  @ApiProperty({ description: 'Hạng chức danh nghề nghiệp' })
  @Trim()
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiProperty({ description: 'Mô tả' })
  @IsString()
  @IsOptional()
  description?: string;
}

export class UpdateProfessionalRankDto extends CreateProfessionalRankDto {}

export class QueryProfessionalRankDto extends PaginationDto {
  @ApiProperty({ description: 'Từ khóa tìm kiếm' })
  @IsOptional()
  @Trim()
  @IsString()
  search?: string;
}
