import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { Trim } from 'src/shared/decorators/string-trim.decorator';
import { PaginationDto } from 'src/shared/dto/PaginationDto';

export class BuildingDto {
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
  description: string = '';
}

export class BuildingQueryDto extends PaginationDto {
  @ApiProperty({
    description: 'Từ khóa tìm kiếm (tìm trong tên)',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  search?: string;
}
