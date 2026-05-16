import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsUUID,
  Min,
  ValidateNested,
} from 'class-validator';
import { PaginationDto } from 'src/shared/dto/PaginationDto';

export class LectureInvitationMoneyDto {
  @ApiProperty({
    description: 'Số tiền mời giảng',
    example: 500000,
  })
  @Type(() => Number)
  @IsNumber()
  @IsNotEmpty()
  money: number;

  @ApiProperty({
    description: 'Hệ số lương trên',
    example: 0,
    required: false,
  })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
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

export class QueryLectureInvitationMoneyDto extends PaginationDto {
  @ApiProperty({
    description: 'ID hệ đào tạo để lọc',
    required: false,
  })
  @IsOptional()
  @IsUUID()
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
}

export class UpdateLectureInvitationMoneyItemDto extends LectureInvitationMoneyDto {
  @ApiProperty({
    description: 'ID tiền mời giảng',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsUUID()
  @IsNotEmpty()
  id: string;
}

export class UpdateLectureInvitationMoneyDto {
  @ApiProperty({
    description: 'Danh sách tiền mời giảng cần cập nhật',
    type: [UpdateLectureInvitationMoneyItemDto],
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique((item: UpdateLectureInvitationMoneyItemDto) => item.id, {
    message: 'Danh sách tiền mời giảng không được trùng ID',
  })
  @ValidateNested({ each: true })
  @Type(() => UpdateLectureInvitationMoneyItemDto)
  data: UpdateLectureInvitationMoneyItemDto[];
}

export class BatchDeleteLectureInvitationMoneyDto {
  @ApiProperty({
    description: 'Danh sách ID tiền mời giảng cần xóa',
    type: [String],
    example: ['123e4567-e89b-12d3-a456-426614174000'],
  })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique({ message: 'Danh sách ID không được trùng lặp' })
  @IsUUID('4', { each: true })
  ids: string[];
}

export class NamedRelationResponseDto {
  @ApiProperty({ description: 'ID' })
  id: string;

  @ApiProperty({ description: 'Tên' })
  name: string;
}

export class EducationalSystemInLectureInvitationMoneyResponseDto {
  @ApiProperty({ description: 'ID hệ đào tạo' })
  id: string;

  @ApiProperty({ description: 'Trình độ đào tạo' })
  educationLevels: string;

  @ApiProperty({ description: 'Học phí' })
  tuitions: string;

  @ApiProperty({ description: 'Loại sinh viên', required: false })
  studentCategory?: string;
}

export class LectureInvitationMoneyResponseDto {
  @ApiProperty({ description: 'ID tiền mời giảng' })
  id: string;

  @ApiProperty({ description: 'Số tiền mời giảng' })
  money: number;

  @ApiProperty({ description: 'Hệ số lương trên' })
  salaryCoefficientAbove: number;

  @ApiProperty({ description: 'ID hệ đào tạo', required: false })
  educationalSystemId?: string | null;

  @ApiProperty({ description: 'ID học hàm/học vị', required: false })
  academicCredentialId?: string | null;

  @ApiProperty({ description: 'ID hạng chức danh nghề nghiệp', required: false })
  professionalRankId?: string | null;

  @ApiProperty({ description: 'Hệ đào tạo', type: EducationalSystemInLectureInvitationMoneyResponseDto })
  educationalSystem: EducationalSystemInLectureInvitationMoneyResponseDto;

  @ApiProperty({ description: 'Học hàm/học vị', type: NamedRelationResponseDto })
  academicCredential: NamedRelationResponseDto;

  @ApiProperty({ description: 'Hạng chức danh nghề nghiệp', type: NamedRelationResponseDto, required: false })
  professionalRank?: NamedRelationResponseDto | null;
}

export class LectureInvitationMoneyPaginationMetaDto {
  @ApiProperty({ description: 'Trang hiện tại', example: 1 })
  page: number;

  @ApiProperty({ description: 'Số bản ghi trên một trang', example: 50 })
  limit: number;

  @ApiProperty({ description: 'Tổng số bản ghi', example: 120 })
  total: number;

  @ApiProperty({ description: 'Tổng số trang', example: 3 })
  totalPages: number;
}

export class PaginatedLectureInvitationMoneyResponseDto {
  @ApiProperty({ description: 'Danh sách tiền mời giảng', type: [LectureInvitationMoneyResponseDto] })
  data: LectureInvitationMoneyResponseDto[];

  @ApiProperty({ description: 'Thông tin phân trang', type: LectureInvitationMoneyPaginationMetaDto })
  meta: LectureInvitationMoneyPaginationMetaDto;
}
