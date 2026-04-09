import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsArray, IsBoolean, IsEnum, IsInt, IsNumber, IsOptional, IsString, IsUUID, Min } from 'class-validator';
import { RaDeCoiThiChamThiType } from 'src/database/entities/ra-de-coi-thi-cham-thi.entity';
import { PaginationDto } from 'src/shared/dto/PaginationDto';

export class RaDeCoiThiChamThiQueryDto extends PaginationDto {
  @ApiPropertyOptional({ description: 'Loại: Ra đề, Coi thi, Chấm thi' })
  @IsOptional()
  @IsEnum(RaDeCoiThiChamThiType)
  type?: RaDeCoiThiChamThiType;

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

export class CreateRaDeCoiThiChamThiDto {
  @ApiProperty({ description: 'Loại', enum: RaDeCoiThiChamThiType })
  @IsEnum(RaDeCoiThiChamThiType)
  type: RaDeCoiThiChamThiType;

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

export class UpdateRaDeCoiThiChamThiDto extends PartialType(CreateRaDeCoiThiChamThiDto) {}

export class BatchApproveRaDeCoiThiChamThiDto {
  @ApiProperty({ description: 'Danh sách ID cần duyệt', type: [String] })
  @IsArray()
  @IsUUID('all', { each: true })
  ids: string[];

  @ApiProperty({ description: 'Duyệt (true) hoặc từ chối (false)' })
  @IsBoolean()
  isApprove: boolean;

  @ApiPropertyOptional({ description: 'Ghi chú' })
  @IsOptional()
  @IsString()
  notes?: string;
}

export class RaDeCoiThiChamThiApprovalQueryDto extends PaginationDto {
  @ApiPropertyOptional({ description: 'Loại' })
  @IsOptional()
  @IsEnum(RaDeCoiThiChamThiType)
  type?: RaDeCoiThiChamThiType;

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
