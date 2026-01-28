import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';
import { Trim } from 'src/shared/decorators/string-trim.decorator';
import { EducationLevels } from '../../shared/enums/education-levels.enum';
import { Tuitions } from '../../shared/enums/tuitions.enum';
import { PaginationDto } from '../../shared/dto/PaginationDto';
import { IsBooleanCustom } from '../../shared/decorators/is-boolean-custom.decorator';

export class CreateEducationalSystemDto {
  @ApiProperty({
    description: 'Mã hệ đào tạo',
    example: 'CQ',
  })
  @Trim()
  @IsString()
  @IsOptional()
  code: string;

  @ApiProperty({
    description: 'Tên lớp',
    example: 'Lớp CQ2023',
  })
  @Trim()
  @IsString()
  @IsOptional()
  nameClass: string;

  @ApiProperty({
    description: 'Số giảng viên',
    example: 1,
  })
  @IsInt()
  @IsNotEmpty()
  @Min(1)
  @Max(2)
  countLecturer: number;

  @ApiProperty({
    description: 'Hệ số',
    example: 1.0,
  })
  @IsNumber()
  @IsNotEmpty()
  @Min(0.1)
  coefficient: number;

  @ApiProperty({
    description: 'Trình độ đào tạo',
    enum: EducationLevels,
  })
  @IsEnum(EducationLevels)
  @IsNotEmpty()
  educationLevels: EducationLevels;

  @ApiProperty({
    description: 'Học phí',
    enum: Tuitions,
  })
  @IsEnum(Tuitions)
  @IsNotEmpty()
  tuitions: Tuitions;

  @ApiProperty({
    description: 'Loại sinh viên',
    example: 'Sinh viên chính quy',
  })
  @Trim()
  @IsString()
  @IsOptional()
  studentCategory: string;
}

export class UpdateEducationalSystemDto extends CreateEducationalSystemDto {}

export class QueryEducationalSystemDto extends PaginationDto {
  @ApiProperty({
    description: 'Từ khóa tìm kiếm',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  search?: string;

  @ApiProperty({
    description: 'Trình độ đào tạo để lọc',
    enum: EducationLevels,
    required: false,
  })
  @IsOptional()
  @IsEnum(EducationLevels)
  educationLevels?: EducationLevels;

  @ApiProperty({
    description: 'Học phí để lọc',
    enum: Tuitions,
    required: false,
  })
  @IsOptional()
  @IsEnum(Tuitions)
  tuitions?: Tuitions;

  @ApiProperty({
    description: 'Có phải là hệ đào tạo của đồ án không',
    required: false,
  })
  @IsOptional()
  @IsBooleanCustom()
  isProject?: boolean;
}
