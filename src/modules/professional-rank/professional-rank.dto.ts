import { ApiProperty, PartialType } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, IsUUID } from 'class-validator';
import { Trim } from 'src/shared/decorators/string-trim.decorator';

export class CreateProfessionalRankDto {
  @ApiProperty({ description: 'Hạng chứ danh nghề nghiệp' })
  @Trim()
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
  @Trim()
  @IsString()
  search?: string;
}
