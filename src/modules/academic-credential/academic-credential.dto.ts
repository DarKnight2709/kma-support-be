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

export class AcademicCredentialDto {
  @ApiProperty({
    description: 'Tên học hàm/học vị',
    example: 'Tiến sĩ',
  })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name: string;

  @ApiPropertyOptional({
    description: 'Mô tả học hàm/học vị',
    example: 'Bằng tiến sĩ về khoa học máy tính',
  })
  @IsOptional()
  @Trim()
  @IsString()
  description?: string;
}

export class UpdateAcademicCredentialItemDto extends AcademicCredentialDto {
  @ApiProperty({
    description: 'ID học hàm/học vị',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsUUID()
  @IsNotEmpty()
  id: string;
}

export class UpdateAcademicCredentialDto {
  @ApiProperty({
    description: 'Danh sách học hàm/học vị cần cập nhật',
    type: [UpdateAcademicCredentialItemDto],
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique((item: UpdateAcademicCredentialItemDto) => item.id, {
    message: 'Danh sách học hàm/học vị không được trùng ID',
  })
  @ValidateNested({ each: true })
  @Type(() => UpdateAcademicCredentialItemDto)
  data: UpdateAcademicCredentialItemDto[];
}

export class BatchDeleteAcademicCredentialsDto {
  @ApiProperty({
    description: 'Danh sách ID học hàm/học vị cần xóa',
    type: [String],
    example: ['550e8400-e29b-41d4-a716-446655440000'],
  })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique({ message: 'Danh sách ID không được trùng lặp' })
  @IsUUID('4', { each: true })
  ids: string[];
}

export class AcademicCredentialQueryDto extends PaginationDto {
  @ApiPropertyOptional({
    description: 'Từ khóa tìm kiếm (tìm trong tên)',
  })
  @IsOptional()
  @Trim()
  @IsString()
  search?: string;
}

export class AcademicCredentialResponseDto {
  @ApiProperty({ description: 'ID học hàm/học vị', example: '550e8400-e29b-41d4-a716-446655440000' })
  id: string;

  @ApiProperty({ description: 'Tên học hàm/học vị', example: 'Tiến sĩ' })
  name: string;

  @ApiPropertyOptional({ description: 'Mô tả học hàm/học vị' })
  description?: string;
}

export class AcademicCredentialPaginationMetaDto {
  @ApiProperty({ description: 'Trang hiện tại', example: 1 })
  page: number;

  @ApiProperty({ description: 'Số bản ghi trên một trang', example: 50 })
  limit: number;

  @ApiProperty({ description: 'Tổng số bản ghi', example: 120 })
  total: number;

  @ApiProperty({ description: 'Tổng số trang', example: 3 })
  totalPages: number;
}

export class PaginatedAcademicCredentialResponseDto {
  @ApiProperty({ description: 'Danh sách học hàm/học vị', type: [AcademicCredentialResponseDto] })
  data: AcademicCredentialResponseDto[];

  @ApiProperty({ description: 'Thông tin phân trang', type: AcademicCredentialPaginationMetaDto })
  meta: AcademicCredentialPaginationMetaDto;
}
