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
  Min,
  ValidateNested,
} from 'class-validator';
import { ExamManagementType } from '../../database/entities/exam-management.entity';
import { PaginationDto } from 'src/shared/dto/PaginationDto';
import { IsBooleanCustom } from 'src/shared/decorators/is-boolean-custom.decorator';

export class ExamManagementQueryDto extends PaginationDto {
  @ApiPropertyOptional({ description: 'Loại: Ra đề, Coi thi, Chấm thi' })
  @IsOptional()
  @IsEnum(ExamManagementType)
  type?: ExamManagementType;

  @ApiPropertyOptional({ description: 'Tìm theo tên giảng viên' })
  @IsOptional()
  @IsString()
  lecturerName?: string;

  @ApiPropertyOptional({ description: 'ID năm học' })
  @IsOptional()
  @IsUUID()
  academicYearId?: string;

  @ApiPropertyOptional({ description: 'ID kì học' })
  @IsOptional()
  @IsUUID()
  semesterId?: string;

  @ApiPropertyOptional({ description: 'ID khoa' })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string;

  @ApiPropertyOptional({ description: 'Tên học phần' })
  @IsOptional()
  @IsString()
  courseName?: string;

  @ApiPropertyOptional({ description: 'Lớp học phần' })
  @IsOptional()
  @IsString()
  className?: string;
}

export class ExamManagementDto {
  @ApiProperty({ description: 'Loại', enum: ExamManagementType })
  @IsEnum(ExamManagementType)
  type: ExamManagementType;

  @ApiProperty({ description: 'Họ và tên giảng viên' })
  @IsString()
  lecturerName: string;

  @ApiPropertyOptional({ description: 'Tên khoa' })
  @IsOptional()
  @IsString()
  facultyDepartmentName?: string;

  @ApiPropertyOptional({ description: 'Tên học phần' })
  @IsOptional()
  @IsString()
  courseName?: string;

  @ApiPropertyOptional({ description: 'Lớp học phần' })
  @IsOptional()
  @IsString()
  className?: string;

  @ApiPropertyOptional({ description: 'Đối tượng' })
  @IsOptional()
  @IsString()
  targetGroup?: string;

  @ApiPropertyOptional({ description: 'Số đề (Ra đề)' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Transform(({ value }) => (value !== undefined && value !== null ? Number(value) : undefined))
  numberOfExams?: number;

  @ApiPropertyOptional({ description: 'Số ca (Coi thi)' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Transform(({ value }) => (value !== undefined && value !== null ? Number(value) : undefined))
  numberOfSessions?: number;

  @ApiPropertyOptional({ description: 'Số bài chấm 1 (Chấm thi)' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Transform(({ value }) => (value !== undefined && value !== null ? Number(value) : undefined))
  gradingCount1?: number;

  @ApiPropertyOptional({ description: 'Số bài chấm 2 (Chấm thi)' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Transform(({ value }) => (value !== undefined && value !== null ? Number(value) : undefined))
  gradingCount2?: number;

  @ApiPropertyOptional({ description: 'Tổng số bài (Chấm thi)' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Transform(({ value }) => (value !== undefined && value !== null ? Number(value) : undefined))
  totalGradingCount?: number;

  @ApiProperty({ description: 'Số tiết QC' })
  @IsNumber()
  @Min(0)
  @Transform(({ value }) => Number(value))
  standardHoursQC: number;

  @ApiPropertyOptional({ description: 'ID giảng viên' })
  @IsOptional()
  @IsUUID()
  lecturerId?: string;

  @ApiPropertyOptional({ description: 'ID khoa' })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string;

  @ApiPropertyOptional({ description: 'ID năm học' })
  @IsOptional()
  @IsUUID()
  academicYearId?: string;

  @ApiPropertyOptional({ description: 'ID kì học' })
  @IsOptional()
  @IsUUID()
  semesterId?: string;
}

export class UpdateExamManagementItemDto extends ExamManagementDto {
  @ApiProperty({ description: 'ID bản ghi', example: '123e4567-e89b-12d3-a456-426614174000' })
  @IsUUID()
  @IsNotEmpty()
  id: string;
}

export class UpdateExamManagementDto {
  @ApiProperty({ description: 'Danh sách bản ghi cần cập nhật', type: [UpdateExamManagementItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique((item: UpdateExamManagementItemDto) => item.id, {
    message: 'Danh sách bản ghi không được trùng ID',
  })
  @ValidateNested({ each: true })
  @Type(() => UpdateExamManagementItemDto)
  data: UpdateExamManagementItemDto[];
}

export class BatchDeleteExamManagementDto {
  @ApiProperty({
    description: 'Danh sách ID bản ghi cần xóa',
    type: [String],
    example: ['123e4567-e89b-12d3-a456-426614174000'],
  })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique({ message: 'Danh sách ID không được trùng lặp' })
  @IsUUID('4', { each: true })
  ids: string[];
}

export class ExamManagementResponseDto {
  @ApiProperty({ description: 'ID bản ghi' })
  id: string;

  @ApiProperty({ description: 'Loại', enum: ExamManagementType })
  type: ExamManagementType;

  @ApiProperty({ description: 'Họ và tên giảng viên' })
  lecturerName: string;

  @ApiPropertyOptional({ description: 'Tên khoa' })
  facultyDepartmentName?: string | null;

  @ApiPropertyOptional({ description: 'Tên học phần' })
  courseName?: string | null;

  @ApiPropertyOptional({ description: 'Lớp học phần' })
  className?: string | null;

  @ApiPropertyOptional({ description: 'Đối tượng' })
  targetGroup?: string | null;

  @ApiProperty({ description: 'Số tiết QC' })
  standardHoursQC: number;

  @ApiPropertyOptional({ description: 'ID giảng viên' })
  lecturerId?: string | null;

  @ApiPropertyOptional({ description: 'ID khoa' })
  facultyDepartmentId?: string | null;

  @ApiPropertyOptional({ description: 'ID năm học' })
  academicYearId?: string | null;

  @ApiPropertyOptional({ description: 'ID kì học' })
  semesterId?: string | null;
}

export class ExamManagementPaginationMetaDto {
  @ApiProperty({ description: 'Trang hiện tại', example: 1 })
  page: number;

  @ApiProperty({ description: 'Số bản ghi trên một trang', example: 50 })
  limit: number;

  @ApiProperty({ description: 'Tổng số bản ghi', example: 120 })
  total: number;

  @ApiProperty({ description: 'Tổng số trang', example: 3 })
  totalPages: number;
}

export class PaginatedExamManagementResponseDto {
  @ApiProperty({ description: 'Danh sách ra đề/coi thi/chấm thi', type: [ExamManagementResponseDto] })
  data: ExamManagementResponseDto[];

  @ApiProperty({ description: 'Thông tin phân trang', type: ExamManagementPaginationMetaDto })
  meta: ExamManagementPaginationMetaDto;
}

export class RDCTCTBatchApprovalActionDto {
  @ApiProperty({
    description: 'Danh sách ra đề / coi thi / chấm thi cần duyệt',
    example: [
      {
        id: '123e4567-e89b-12d3-a456-426614174000',
        notes: 'Đã kiểm tra và phù hợp',
        isApprove: 1,
      },
      {
        id: '123e4567-e89b-12d3-a456-426614174001',
        notes: 'Đã kiểm tra và phù hợp',
        isApprove: 1,
      },
    ],
  })
  @IsArray()
  @ValidateNested({ each: true })
  data: BatchApproveRaDeCoiThiChamThiItemDto[];
}

export class BatchApproveRaDeCoiThiChamThiItemDto {
  @ApiProperty({
    description: 'ID ra đề / coi thi / chấm thi cần duyệt',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsUUID()
  id: string;

  @ApiPropertyOptional({
    description: 'Ghi chú khi duyệt',
    example: 'Đã kiểm tra và phù hợp',
  })
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional({
    description: 'trạng thái duyệt',
    example: 1,
  })
  @IsOptional()
  @IsBooleanCustom()
  isApprove?: boolean;
}

export class RaDeCoiThiChamThiApprovalQueryDto extends PaginationDto {
  @ApiPropertyOptional({ description: 'Loại' })
  @IsOptional()
  @IsEnum(ExamManagementType)
  type?: ExamManagementType;

  @ApiPropertyOptional({ description: 'Tìm theo tên giảng viên' })
  @IsOptional()
  @IsString()
  lecturerName?: string;

  @ApiPropertyOptional({ description: 'ID năm học' })
  @IsOptional()
  @IsUUID()
  academicYearId?: string;

  @ApiPropertyOptional({ description: 'ID kì học' })
  @IsOptional()
  @IsUUID()
  semesterId?: string;

  @ApiPropertyOptional({ description: 'ID khoa' })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string;

  @ApiPropertyOptional({ description: 'Mức duyệt tối đa cần hiển thị (0: chưa duyệt, 1: khoa đã duyệt)' })
  @IsOptional()
  @IsInt()
  @Transform(({ value }) => (value !== undefined && value !== null ? Number(value) : undefined))
  maxApproval?: number;
}

export class UploadRaDeCoiThiChamThiFormDto {
  @ApiProperty({ description: 'ID năm học', format: 'uuid' })
  @IsUUID()
  academicYearId: string;

  @ApiProperty({ description: 'ID kì học', format: 'uuid' })
  @IsUUID()
  semesterId: string;
}
