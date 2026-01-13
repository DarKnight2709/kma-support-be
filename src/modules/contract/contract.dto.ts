import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Min,
  ValidateNested,
} from 'class-validator';
import { Trim } from 'src/shared/decorators/string-trim.decorator';
import { KyHoc } from 'src/shared/enums/semester.enum';

export class PreviewContractNumberDto {
  @ApiProperty({
    description: 'Số hợp đồng bắt đầu',
    example: 1,
    required: true,
  })
  @IsNotEmpty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  startNumber!: number;

  @ApiProperty({
    description: 'Ký tự đầu',
    example: 'A',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  @Length(0, 50)
  firstCharacter?: string;

  @ApiProperty({
    description: 'Ký tự cuối',
    example: 'Z',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  @Length(0, 50)
  lastCharacter?: string;

  @ApiProperty({
    description: 'ID năm học',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: true,
  })
  @IsNotEmpty()
  @IsUUID()
  academicYearId!: string;

  @ApiProperty({
    description: 'Kỳ học',
    enum: KyHoc,
    required: true,
  })
  @IsNotEmpty()
  semester!: KyHoc;

  @ApiProperty({
    description: 'Danh sách ID hệ đào tạo',
    example: ['123e4567-e89b-12d3-a456-426614174000'],
    required: false,
    type: [String],
  })
  @IsArray()
  @IsUUID('4', { each: true })
  @IsOptional()
  @Type(() => String)
  @Transform(({ value }) => (Array.isArray(value) ? value : [value]))
  educationalSystemIds?: string[];

  @ApiProperty({
    description: 'Danh sách ID khoa',
    example: ['123e4567-e89b-12d3-a456-426614174000'],
    required: false,
    type: [String],
  })
  @IsArray()
  @IsOptional()
  @Type(() => String)
  @IsUUID('4', { each: true })
  @Transform(({ value }) => (Array.isArray(value) ? value : [value]))
  facultyDepartmentIds?: string[];
}

export class CreateContractNumberDto {
  @ApiProperty({
    description: 'Số hợp đồng bắt đầu',
    example: 1,
    required: true,
  })
  @IsNotEmpty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  startNumber!: number;

  @ApiProperty({
    description: 'Ký tự đầu',
    example: 'A',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  @Length(0, 50)
  firstCharacter?: string;

  @ApiProperty({
    description: 'Ký tự cuối',
    example: 'Z',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  @Length(0, 50)
  lastCharacter?: string;

  @ApiProperty({
    description: 'ID năm học',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: true,
  })
  @IsNotEmpty()
  @IsUUID()
  academicYearId!: string;

  @ApiProperty({
    description: 'Kỳ học',
    enum: KyHoc,
    required: true,
  })
  @IsNotEmpty()
  semester!: KyHoc;

  @ApiProperty({
    description: 'Danh sách ID hệ đào tạo',
    example: ['123e4567-e89b-12d3-a456-426614174000'],
    required: false,
    type: [String],
  })
  @IsOptional()
  @IsUUID('4', { each: true })
  educationalSystemIds?: string[];

  @ApiProperty({
    description: 'Danh sách ID khoa',
    example: ['123e4567-e89b-12d3-a456-426614174000'],
    required: false,
    type: [String],
  })
  @IsOptional()
  @IsUUID('4', { each: true })
  facultyDepartmentIds?: string[];
}

export class LecturerContractInfoDto {
  @ApiProperty({
    description: 'Mã giảng viên',
    example: 'GVM001',
  })
  lecturerCode: string;

  @ApiProperty({
    description: 'Tên giảng viên',
    example: 'Nguyễn Văn A',
  })
  lecturerName: string;

  @ApiProperty({
    description: 'Số hợp đồng hiện tại',
    example: 1,
    required: false,
  })
  currentContractNumber?: number;

  @ApiProperty({
    description: 'Số thanh lý hiện tại',
    example: 1,
    required: false,
  })
  currentLiquidationNumber?: number;

  @ApiProperty({
    description: 'Số hợp đồng hiện tại có format (với ký tự đầu/cuối)',
    example: 'K001B',
    required: false,
  })
  currentContractNumberFormatted?: string;

  @ApiProperty({
    description: 'Số thanh lý hiện tại có format (với ký tự đầu/cuối)',
    example: 'K001B',
    required: false,
  })
  currentLiquidationNumberFormatted?: string;

  @ApiProperty({
    description: 'Số hợp đồng preview (sẽ tạo mới)',
    example: 1,
  })
  previewContractNumber: number;

  @ApiProperty({
    description: 'Số thanh lý preview (sẽ tạo mới)',
    example: 1,
  })
  previewLiquidationNumber: number;

  @ApiProperty({
    description: 'Số hợp đồng preview có format (với ký tự đầu/cuối)',
    example: 'K001B',
  })
  previewContractNumberFormatted: string;

  @ApiProperty({
    description: 'Số thanh lý preview có format (với ký tự đầu/cuối)',
    example: 'K001B',
  })
  previewLiquidationNumberFormatted: string;
}

export class ContractNumberPreviewResponseDto {
  @ApiProperty({
    description: 'Mã khoa',
    example: 'CNTT',
  })
  facultyDepartmentCode: string;

  @ApiProperty({
    description: 'Tên khoa',
    example: 'Khoa Công nghệ thông tin',
  })
  facultyDepartmentName: string;

  @ApiProperty({
    description: 'Trình độ đào tạo',
    example: 'Đại học',
  })
  educationLevels: string;

  @ApiProperty({
    description: 'Học phí',
    example: 'Miễn phí',
  })
  tuitions: string;

  @ApiProperty({
    description: 'Danh sách giảng viên trong nhóm',
    type: [LecturerContractInfoDto],
  })
  lecturers: LecturerContractInfoDto[];
}

export class UploadContractFormDto {
  @ApiProperty({
    description: 'ID hệ đào tạo',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: true,
  })
  @IsNotEmpty()
  @IsUUID()
  educationSystemId!: string;
}

// Batch Approve DTOs
export class BatchApproveItemDto {
  @ApiProperty({
    description: 'ID giảng viên mời',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsNotEmpty()
  @IsUUID()
  visitingLecturerId!: string;

  @ApiProperty({
    description: 'ID năm học',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsNotEmpty()
  @IsUUID()
  academicYearId!: string;

  @ApiProperty({
    description: 'ID hệ đào tạo',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsNotEmpty()
  @IsUUID()
  educationalSystemId!: string;

  @ApiProperty({
    description: 'Kỳ học',
    enum: KyHoc,
  })
  @IsNotEmpty()
  @IsEnum(KyHoc)
  semester!: KyHoc;

  @ApiProperty({
    description: 'Trạng thái duyệt',
    example: true,
  })
  @IsBoolean()
  @IsNotEmpty()
  isApproved!: boolean;

  @ApiProperty({
    description: 'Ghi chú',
    example: 'Đã duyệt',
    required: false,
  })
  @IsOptional()
  @IsString()
  notes?: string;
}

export class BatchApproveDto {
  @ApiProperty({
    description: 'Danh sách các hợp đồng cần duyệt',
    type: [BatchApproveItemDto],
  })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BatchApproveItemDto)
  items!: BatchApproveItemDto[];
}

export class BatchApproveSuccessItemDto {
  @ApiProperty({
    description: 'ID giảng viên mời',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  visitingLecturerId: string;

  @ApiProperty({
    description: 'Số bản ghi đã cập nhật',
    example: 3,
  })
  updatedRecords: number;
}

export class BatchApproveErrorItemDto {
  @ApiProperty({
    description: 'ID giảng viên mời',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  visitingLecturerId: string;

  @ApiProperty({
    description: 'Lý do lỗi',
    example: 'NO_STANDARD_FOUND',
  })
  reason: string;

  @ApiProperty({
    description: 'Danh sách ID các quy chuẩn không được khoa duyệt',
    example: ['123e4567-e89b-12d3-a456-426614174000'],
    required: false,
  })
  failedStandardIds?: string[];
}

export class BatchApproveResponseDto {
  @ApiProperty({
    description: 'Tổng số yêu cầu',
    example: 5,
  })
  total: number;

  @ApiProperty({
    description: 'Số lượng thành công',
    example: 3,
  })
  successCount: number;

  @ApiProperty({
    description: 'Số lượng lỗi',
    example: 2,
  })
  errorCount: number;

  @ApiProperty({
    description: 'Danh sách thành công',
    type: [BatchApproveSuccessItemDto],
  })
  success: BatchApproveSuccessItemDto[];

  @ApiProperty({
    description: 'Danh sách lỗi',
    type: [BatchApproveErrorItemDto],
  })
  errors: BatchApproveErrorItemDto[];
}
