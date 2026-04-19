import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { Trim } from 'src/shared/decorators/string-trim.decorator';
import { PaginationDto } from 'src/shared/dto/PaginationDto';

export class AcademicCredentialDto {
  @ApiProperty({
    description: 'Tên học hàm/học vị',
  })
  @Trim()
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiProperty({
    description: 'Mô tả học hàm/học vị',
    example: 'Bằng tiến sĩ về khoa học máy tính',
    required: false,
  })
  @IsString()
  description: string = '';
}

export class AcademicCredentialQueryDto extends PaginationDto {
  @ApiProperty({
    description: 'Từ khóa tìm kiếm (tìm trong tên)',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  search?: string;
}
