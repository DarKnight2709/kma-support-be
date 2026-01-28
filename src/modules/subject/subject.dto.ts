import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, IsUUID } from 'class-validator';
import { Trim } from 'src/shared/decorators/string-trim.decorator';
import { PaginationDto } from '../../shared/dto/PaginationDto';

export class CreateSubjectDto {
  @ApiProperty({
    description: 'Mã bộ môn',
    example: 'CNTT101',
  })
  @IsNotEmpty()
  @Trim()
  @IsString()
  code: string;

  @ApiProperty({
    description: 'Tên bộ môn',
    example: 'Lập trình căn bản',
  })
  @IsNotEmpty()
  @Trim()
  @IsString()
  name: string;

  @ApiProperty({
    description: 'Mô tả bộ môn',
    example: 'Bộ môn về lập trình cơ bản',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  description?: string;

  @ApiProperty({
    description: 'ID của phòng ban (chỉ chọn phòng ban, không thể chọn khoa)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsNotEmpty()
  @IsUUID()
  facultyDepartmentId: string;

  @ApiProperty({
    description: 'ID của trưởng bộ môn',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  headOfDepartmentId?: string;
}

export class UpdateSubjectDto extends CreateSubjectDto {}

export class QuerySubjectDto extends PaginationDto {
  @ApiProperty({
    description: 'Từ khóa tìm kiếm (tìm trong tên và mã bộ môn)',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  search?: string;

  @ApiProperty({
    description: 'Lọc theo phòng ban',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string;
}
