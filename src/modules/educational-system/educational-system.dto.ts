import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMinSize,
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { IsBooleanCustom } from 'src/shared/decorators/is-boolean-custom.decorator';
import { Trim } from 'src/shared/decorators/string-trim.decorator';
import { PaginationDto } from 'src/shared/dto/PaginationDto';
import { EducationLevels } from 'src/shared/enums/education-levels.enum';
import { Tuitions } from 'src/shared/enums/tuitions.enum';

export class CreateEducationalSystemDto {
  @ApiProperty({ description: 'Danh sách mã viết tắt của hệ đào tạo', type: [String], example: ['CQ', 'CLC'] })
  @Transform(({ value }) =>
    Array.isArray(value) ? value.map((item) => (typeof item === 'string' ? item.trim() : item)) : value,
  )
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique({ message: 'Danh sách mã viết tắt không được trùng lặp' })
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  code: string[];

  @ApiPropertyOptional({ description: 'Tên lớp', example: 'Lớp CQ2023' })
  @Trim()
  @IsString()
  @IsOptional()
  nameClass?: string;

  @ApiProperty({ description: 'Số giảng viên', example: 1, minimum: 1, maximum: 2 })
  @Type(() => Number)
  @IsInt()
  @IsNotEmpty()
  @Min(1)
  @Max(2)
  countLecturer: number;

  @ApiProperty({ description: 'Hệ số', example: 1.0, minimum: 0.1 })
  @Type(() => Number)
  @IsNumber()
  @IsNotEmpty()
  @Min(0.1)
  coefficient: number;

  @ApiProperty({ description: 'Hệ số trong giờ hành chính', example: 1.0, minimum: 0.1 })
  @Type(() => Number)
  @IsNumber()
  @IsNotEmpty()
  @Min(0.1)
  officeHoursCoefficient: number;

  @ApiProperty({ description: 'Hệ số ngoài giờ hành chính', example: 1.5, minimum: 0.1 })
  @Type(() => Number)
  @IsNumber()
  @IsNotEmpty()
  @Min(0.1)
  outsideOfficeHoursCoefficient: number;

  @ApiProperty({ description: 'Trình độ đào tạo', enum: EducationLevels })
  @IsEnum(EducationLevels)
  @IsNotEmpty()
  educationLevels: EducationLevels;

  @ApiProperty({ description: 'Học phí', enum: Tuitions })
  @IsEnum(Tuitions)
  @IsNotEmpty()
  tuitions: Tuitions;

  @ApiPropertyOptional({ description: 'Loại sinh viên', example: 'Sinh viên chính quy' })
  @Trim()
  @IsString()
  @IsOptional()
  studentCategory?: string;
}

export class UpdateEducationalSystemItemDto extends CreateEducationalSystemDto {
  @ApiProperty({ description: 'ID hệ đào tạo', example: '550e8400-e29b-41d4-a716-446655440000' })
  @IsUUID()
  @IsNotEmpty()
  id: string;
}

export class UpdateEducationalSystemDto {
  @ApiProperty({ description: 'Danh sách hệ đào tạo cần cập nhật', type: [UpdateEducationalSystemItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique((item: UpdateEducationalSystemItemDto) => item.id, {
    message: 'Danh sách hệ đào tạo không được trùng ID',
  })
  @ValidateNested({ each: true })
  @Type(() => UpdateEducationalSystemItemDto)
  data: UpdateEducationalSystemItemDto[];
}

export class BatchDeleteEducationalSystemsDto {
  @ApiProperty({
    description: 'Danh sách ID hệ đào tạo cần xóa',
    type: [String],
    example: ['550e8400-e29b-41d4-a716-446655440000'],
  })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique({ message: 'Danh sách ID không được trùng lặp' })
  @IsUUID('4', { each: true })
  ids: string[];
}

export class QueryEducationalSystemDto extends PaginationDto {
  @ApiPropertyOptional({ description: 'Từ khóa tìm kiếm' })
  @IsOptional()
  @Trim()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ description: 'Trình độ đào tạo để lọc', enum: EducationLevels })
  @IsOptional()
  @IsEnum(EducationLevels)
  educationLevels?: EducationLevels;

  @ApiPropertyOptional({ description: 'Học phí để lọc', enum: Tuitions })
  @IsOptional()
  @IsEnum(Tuitions)
  tuitions?: Tuitions;

  @ApiPropertyOptional({ description: 'Có phải là hệ đào tạo của đồ án không' })
  @IsOptional()
  @IsBooleanCustom()
  isProject?: boolean;
}

export class EducationalSystemResponseDto {
  @ApiProperty({ description: 'ID hệ đào tạo', example: '550e8400-e29b-41d4-a716-446655440000' })
  id: string;

  @ApiProperty({ description: 'Mã hệ đào tạo', type: [String], example: ['CQ', 'CLC'] })
  code: string[];

  @ApiPropertyOptional({ description: 'Tên lớp', example: 'Lớp CQ2023' })
  nameClass?: string;

  @ApiProperty({ description: 'Số giảng viên', example: 1 })
  countLecturer: number;

  @ApiProperty({ description: 'Trình độ đào tạo', enum: EducationLevels })
  educationLevels: EducationLevels;

  @ApiProperty({ description: 'Học phí', enum: Tuitions })
  tuitions: Tuitions;

  @ApiProperty({ description: 'Hệ số', example: 1 })
  coefficient: number;

  @ApiProperty({ description: 'Hệ số trong giờ hành chính', example: 1 })
  officeHoursCoefficient: number;

  @ApiProperty({ description: 'Hệ số ngoài giờ hành chính', example: 1.5 })
  outsideOfficeHoursCoefficient: number;

  @ApiPropertyOptional({ description: 'Loại sinh viên', example: 'Sinh viên chính quy' })
  studentCategory?: string;
}

export class EducationalSystemPaginationMetaDto {
  @ApiProperty({ description: 'Trang hiện tại', example: 1 })
  page: number;

  @ApiProperty({ description: 'Số bản ghi trên một trang', example: 50 })
  limit: number;

  @ApiProperty({ description: 'Tổng số bản ghi', example: 120 })
  total: number;

  @ApiProperty({ description: 'Tổng số trang', example: 3 })
  totalPages: number;
}

export class PaginatedEducationalSystemResponseDto {
  @ApiProperty({ description: 'Danh sách hệ đào tạo', type: [EducationalSystemResponseDto] })
  data: EducationalSystemResponseDto[];

  @ApiProperty({ description: 'Thông tin phân trang', type: EducationalSystemPaginationMetaDto })
  meta: EducationalSystemPaginationMetaDto;
}
