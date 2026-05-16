import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMinSize,
  ArrayNotEmpty,
  IsArray,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ArrayUnique,
  ValidateNested,
} from 'class-validator';
import { Trim } from 'src/shared/decorators/string-trim.decorator';
import { EntityStatus } from 'src/shared/enums/entity-status';
import { PaginationDto } from 'src/shared/dto/PaginationDto';
import { Type } from 'class-transformer';

export class SemesterDto {
  @ApiProperty({
    description: 'Tên kì học',
    example: 'Học kỳ 1 năm 2025-2026',
  })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name: string;

  @ApiProperty({
    description: 'ID năm học',
  })
  @IsUUID()
  @IsNotEmpty()
  academicYearId: string;

  @ApiPropertyOptional({
    description: 'Trạng thái kì học',
    example: EntityStatus.OPEN,
    enum: EntityStatus,
  })
  @IsOptional()
  @IsEnum(EntityStatus)
  status?: EntityStatus;
}

export class UpdateSemesterItemDto extends SemesterDto {
  @ApiProperty({
    description: 'ID kì học',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsUUID()
  @IsNotEmpty()
  id: string;
}

export class UpdateSemesterDto {
  @ApiProperty({
    description: 'Danh sách kì học cần cập nhật',
    type: [UpdateSemesterItemDto],
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique((item: UpdateSemesterItemDto) => item.id, {
    message: 'Danh sách kì học cập nhật không được trùng ID',
  })
  @ValidateNested({ each: true })
  @Type(() => UpdateSemesterItemDto)
  data: UpdateSemesterItemDto[];
}

export class BatchDeleteSemestersDto {
  @ApiProperty({
    description: 'Danh sách ID',
    type: [String],
    example: ['550e8400-e29b-41d4-a716-446655440000', '550e8400-e29b-41d4-a716-446655440001'],
  })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique({
    message: 'Danh sách ID không được trùng lặp',
  })
  @IsUUID('4', { each: true })
  ids: string[];
}

export class SemesterQueryDto extends PaginationDto {
  @ApiPropertyOptional({
    description: 'Từ khóa tìm kiếm (tìm trong tên kì học)',
  })
  @IsOptional()
  @Trim()
  @IsString()
  search?: string;

  @ApiPropertyOptional({
    description: 'ID năm học',
  })
  @IsOptional()
  @IsUUID()
  academicYearId?: string;
}

export class AcademicYearInSemesterResponseDto {
  @ApiProperty({
    description: 'ID năm học',
    example: '550e8400-e29b-41d4-a716-446655440010',
  })
  id: string;

  @ApiProperty({
    description: 'Mã năm học',
    example: '2025-2026',
  })
  yearCode: string;

  @ApiProperty({
    description: 'Trạng thái năm học',
    enum: EntityStatus,
    example: EntityStatus.OPEN,
  })
  status: EntityStatus;
}

export class SemesterResponseDto {
  @ApiProperty({
    description: 'ID kì học',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  id: string;

  @ApiProperty({
    description: 'Tên kì học',
    example: 'Học kỳ 1 năm 2025-2026',
  })
  name: string;

  @ApiProperty({
    description: 'ID năm học',
    example: '550e8400-e29b-41d4-a716-446655440010',
  })
  academicYearId: string;

  @ApiProperty({
    description: 'Trạng thái kì học',
    enum: EntityStatus,
    example: EntityStatus.OPEN,
  })
  status: EntityStatus;

  @ApiProperty({
    description: 'Thông tin năm học',
    type: AcademicYearInSemesterResponseDto,
  })
  academicYear: AcademicYearInSemesterResponseDto;
}

export class SemesterPaginationMetaDto {
  @ApiProperty({ description: 'Trang hiện tại', example: 1 })
  page: number;

  @ApiProperty({ description: 'Số bản ghi trên một trang', example: 50 })
  limit: number;

  @ApiProperty({ description: 'Tổng số bản ghi', example: 120 })
  total: number;

  @ApiProperty({ description: 'Tổng số trang', example: 3 })
  totalPages: number;
}

export class PaginatedSemesterResponseDto {
  @ApiProperty({
    description: 'Danh sách kì học',
    type: [SemesterResponseDto],
  })
  data: SemesterResponseDto[];

  @ApiProperty({
    description: 'Thông tin phân trang',
    type: SemesterPaginationMetaDto,
  })
  meta: SemesterPaginationMetaDto;
}
