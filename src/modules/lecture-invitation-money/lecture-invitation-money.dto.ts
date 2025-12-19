import { ApiProperty, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
} from 'class-validator';
import { Trim } from 'src/shared/decorators/string-trim.decorator';

export class CreateLectureInvitationMoneyDto {
  @ApiProperty({
    description: 'Số tiền mời giảng',
    example: 500000,
  })
  @IsNumber()
  @IsNotEmpty()
  money: number;

  @ApiProperty({
    description: 'Hệ số lương trên',
    example: 0,
    required: false,
  })
  @IsNumber()
  @Min(0)
  @IsOptional()
  salaryCoefficientAbove: number = 0;

  @ApiProperty({
    description: 'ID hệ đào tạo',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsUUID()
  @IsOptional()
  educationalSystemId: string;

  @ApiProperty({
    description: 'ID học hàm/học vị',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsUUID()
  @IsOptional()
  academicCredentialId: string;

  @ApiProperty({
    description: 'ID hạng chứ danh nghề nghiệp',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsUUID()
  @IsOptional()
  professionalRankId: string;
}

export class UpdateLectureInvitationMoneyDto extends PartialType(
  CreateLectureInvitationMoneyDto,
) {}

export class QueryLectureInvitationMoneyDto {
  @ApiProperty({
    description: 'Số trang',
    example: 1,
    required: false,
    minimum: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiProperty({
    description: 'Số lượng bản ghi trên một trang',
    example: 10,
    required: false,
    minimum: 1,
    maximum: 100,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 24;

  @ApiProperty({
    description: 'ID hệ đào tạo để lọc',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  educationalSystemId?: string;

  @ApiProperty({
    description: 'ID học hàm/học vị để lọc',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  academicCredentialId?: string;

  @ApiProperty({
    description: 'ID hạng chứ danh nghề nghiệp để lọc',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  professionalRankId?: string;

  @ApiProperty({
    description: 'Bao gồm các bản ghi đã xóa mềm',
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  @Transform(({ obj, key }) => {
    const val = obj[key];
    if (val === 'true' || val === '1' || val === 'yes') return true;
    if (val === 'false' || val === '0' || val === 'no') return false;
    return val;
  })
  includeDeleted?: boolean = false;
}

export class QueryLectureInvitationMoneyDeletedDto {
  @ApiProperty({
    description: 'Số trang',
    example: 1,
    required: false,
    minimum: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiProperty({
    description: 'Số lượng bản ghi trên một trang',
    example: 10,
    required: false,
    minimum: 1,
    maximum: 100,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 24;

  @ApiProperty({
    description: 'Từ khóa tìm kiếm (tìm trong hệ đào tạo)',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  search?: string;

  @ApiProperty({
    description: 'ID học hàm/học vị để lọc',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  academicCredentialId?: string;

  @ApiProperty({
    description: 'ID hạng chứ danh nghề nghiệp để lọc',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  professionalRankId?: string;
}

export class LectureInvitationMoneyParamDto {
  @ApiProperty({
    description: 'ID của tiền mời giảng',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsUUID()
  id: string;
}
