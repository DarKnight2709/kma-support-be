import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, IsUUID } from 'class-validator';
import { Trim } from 'src/shared/decorators/string-trim.decorator';
import { PaginationDto } from '../../shared/dto/PaginationDto';

export class CreateBuildingDto {
  @ApiProperty({
    description: 'Tên tòa nhà',
  })
  @Trim()
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiProperty({
    description: 'Mô tả tòa nhà',
    example: 'Tòa nhà A - Khu giảng đường chính',
    required: false,
  })
  @IsString()
  description: string;
}

export class UpdateBuildingDto extends CreateBuildingDto {}

export class QueryBuildingDto extends PaginationDto {
  @ApiProperty({
    description: 'Từ khóa tìm kiếm (tìm trong tên)',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  search?: string;
}

export class BuildingParamDto {
  @ApiProperty({
    description: 'ID của tòa nhà',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsUUID()
  id: string;
}
