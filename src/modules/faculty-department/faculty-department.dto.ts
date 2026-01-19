import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';
import { Trim } from 'src/shared/decorators/string-trim.decorator';
import { PaginationDto } from 'src/shared/dto/PaginationDto';

export class CreateFacultyDepartmentDto {
  @ApiProperty({
    description: 'Mã khoa/phòng ban',
    example: 'CNTT',
  })
  @IsNotEmpty()
  @Trim()
  @IsString()
  code: string;

  @ApiProperty({
    description: 'Ký hiệu khoa/phòng ban',
    example: 'KH',
  })
  @IsOptional()
  @Trim()
  @IsString()
  symbol: string;

  @ApiProperty({
    description: 'Tên khoa/phòng ban',
    example: 'Công nghệ thông tin',
  })
  @IsNotEmpty()
  @Trim()
  @IsString()
  name: string;

  @ApiProperty({
    description: 'Mô tả khoa/phòng ban',
    example: 'Khoa Công nghệ thông tin',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  description?: string;

  @ApiProperty({
    description: 'Có phải là khoa không (true: khoa, false: phòng ban)',
    example: true,
  })
  @IsBoolean()
  isFaculty: boolean;
}

export class UpdateFacultyDepartmentDto extends CreateFacultyDepartmentDto {}

export class QueryFacultyDepartmentDto extends PaginationDto {
  @ApiProperty({
    description: 'Từ khóa tìm kiếm (tìm trong tên và mã)',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  search?: string;

  @ApiProperty({
    description: 'Lọc theo loại (true: chỉ khoa, false: chỉ phòng ban)',
    required: false,
  })
  @IsOptional()
  @Transform(({ obj, key }) => {
    const val = obj[key];
    if (val === 'true' || val === '1' || val === 'yes') return true;
    if (val === 'false' || val === '0' || val === 'no') return false;
    return val;
  })
  @IsBoolean()
  isFaculty?: boolean;
}

export class FacultyDepartmentParamDto {
  @ApiProperty({
    description: 'ID của khoa/phòng ban',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsUUID()
  id: string;
}
