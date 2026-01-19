import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, IsUUID } from 'class-validator';
import { Trim } from 'src/shared/decorators/string-trim.decorator';
import { PaginationDto } from '../../shared/dto/PaginationDto';

export class CreateAcademicCredentialDto {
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
  description: string;
}

export class UpdateAcademicCredentialDto extends CreateAcademicCredentialDto {}

export class QueryAcademicCredentialDto extends PaginationDto {
  @ApiProperty({
    description: 'Từ khóa tìm kiếm (tìm trong tên)',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  search?: string;
}

export class AcademicCredentialParamDto {
  @ApiProperty({
    description: 'ID của học hàm/học vị',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsUUID()
  id: string;
}
