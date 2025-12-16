import { ApiProperty, PartialType } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, IsUUID } from 'class-validator';

export class CreateProfessionalRankDto {
  @ApiProperty({ description: 'Hạng chứ danh nghề nghiệp' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiProperty({ description: 'Mô tả' })
  @IsString()
  @IsOptional()
  description?: string;
}

export class UpdateProfessionalRankDto extends PartialType(
  CreateProfessionalRankDto,
) {}

export class ProfessionalRankQueryDto {
  @ApiProperty({ description: 'ID' })
  @IsUUID()
  id: string;
}

export class QueryProfessionalRankDto {
  @ApiProperty({ description: 'Từ khóa tìm kiếm' })
  @IsOptional()
  @IsString()
  search?: string;
}
