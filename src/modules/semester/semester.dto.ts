import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsNumber, IsOptional, IsString } from 'class-validator';
import { Trim } from 'src/shared/decorators/string-trim.decorator';
import { PaginationDto } from 'src/shared/dto/PaginationDto';

export class SemesterDto {
  @ApiProperty({
    description: 'Tên kì học',
    example: 'Học kỳ 1 năm 2025-2026',
  })
  @Trim()
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiProperty({
    description: 'ID kì học cha (null nếu là kì học gốc)',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  parentId?: string | null;
}

export class SemesterQueryDto extends PaginationDto {
  @ApiProperty({
    description: 'Từ khóa tìm kiếm (tìm trong tên kì học)',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  search?: string;

  @ApiProperty({
    description: 'Cấp độ của kì học',
    required: false,
  })
  @IsOptional()
  @IsNumber()
  level?: number;
}
