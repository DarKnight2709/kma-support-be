import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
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
import { ApprovalAction } from 'src/shared/approval/approval-workflow.types';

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
    description: 'ID kì học',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: true,
  })
  @IsNotEmpty()
  @IsUUID()
  semesterId!: string;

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
    description: 'ID kì học',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: true,
  })
  @IsNotEmpty()
  @IsUUID()
  semesterId!: string;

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
    description: 'ID hệ đào tạo',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsNotEmpty()
  @IsUUID()
  educationalSystemId!: string;

  @ApiProperty({
    description: 'Quyết định duyệt',
    enum: ApprovalAction,
    example: ApprovalAction.Approve,
  })
  @IsEnum(ApprovalAction)
  @IsNotEmpty()
  decision!: ApprovalAction;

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

// Export DTOs
export class ExportContractsDto {
  @ApiProperty({
    description: 'Tại đâu xuất hợp đồng',
    example: 'Học viện Kỹ thuật Mật mã',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  where?: string;

  @ApiProperty({
    description: 'ID giảng viên mời',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  visitingLecturerId?: string;

  @ApiProperty({
    description: 'ID năm học',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: true,
  })
  @IsUUID()
  academicYearId: string;

  @ApiProperty({
    description: 'ID hệ đào tạo',
    example: '123e4567-e89b-12d3-a456-426614174001',
    required: true,
  })
  @IsUUID()
  educationalSystemId: string;

  @ApiProperty({ description: 'ID kì học', example: '123e4567-e89b-12d3-a456-426614174000', required: true })
  @IsNotEmpty()
  @IsUUID()
  semesterId!: string;

  @ApiProperty({
    description: 'ID khoa/phòng ban',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string;
}

export class PreviewContractDto {
  @ApiProperty({
    description: 'ID giảng viên mời',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: false,
  })
  @IsUUID()
  visitingLecturerId?: string;

  @ApiProperty({
    description: 'ID năm học',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: true,
  })
  @IsUUID()
  academicYearId: string;

  @ApiProperty({
    description: 'ID hệ đào tạo',
    example: '123e4567-e89b-12d3-a456-426614174001',
    required: true,
  })
  @IsUUID()
  educationalSystemId: string;

  @ApiProperty({ description: 'ID kì học', example: '123e4567-e89b-12d3-a456-426614174000', required: true })
  @IsNotEmpty()
  @IsUUID()
  semesterId!: string;
}

export class ExportAppendixDto {
  @IsNotEmpty()
  @IsString()
  @ApiProperty({
    description: 'ID năm học (bắt buộc)',
    example: 'e614f2ea-35df-4800-bedf-64eb466a961c',
    required: true,
  })
  academicYearId: string;

  @ApiProperty({
    description: 'Kỳ học để lọc',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: true,
  })
  @IsNotEmpty()
  @IsUUID()
  semesterId!: string;

  @IsNotEmpty()
  @IsString()
  @ApiProperty({
    description: 'ID hệ đào tạo (bắt buộc)',
    example: '9a3d720a-924a-4053-aea0-7623bd7a5bd8',
    required: true,
  })
  educationalSystemId?: string;

  @IsOptional()
  @Trim()
  @IsString()
  @ApiProperty({
    description: 'ID khoa (không bắt buộc)',
    example: '90022085-81c9-4b89-aaa8-5284ad0e96f6',
    required: false,
  })
  facultyDepartmentId?: string;

  @IsOptional()
  @Trim()
  @IsString()
  @ApiProperty({
    description: 'ID của giảng viên mời (không bắt buộc)',
    example: '90022085-81c9-4b89-aaa8-5284ad0e96f6',
    required: false,
  })
  visitingLecturerId?: string;
}

export class ExportSupportingAppendixDto {
  @ApiProperty({
    description: 'ID giảng viên mời để lọc',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  visitingLecturerId?: string;

  @ApiProperty({
    description: 'ID phòng ban/khoa để lọc',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string;

  @ApiProperty({
    description: 'ID năm học để lọc',
    required: true,
  })
  @IsUUID()
  academicYearId: string;

  @ApiProperty({
    description: 'ID hệ đào tạo để lọc',
    required: true,
  })
  @IsUUID()
  educationalSystemId: string;

  @ApiProperty({
    description: 'ID kì học để lọc',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: true,
  })
  @IsUUID()
  semesterId: string;
}

// DTOs for export
export class ExportAppendixProjectDto {
  @ApiProperty({ description: 'ID năm học' })
  @IsUUID()
  @IsNotEmpty()
  academicYearId!: string;

  @ApiProperty({ description: 'ID đợt đồ án' })
  @IsUUID()
  @IsNotEmpty()
  projectBatchId!: string;

  @ApiPropertyOptional({ description: 'ID khoa/phòng ban' })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string;

  @ApiPropertyOptional({ description: 'ID hệ đào tạo' })
  @IsOptional()
  @IsUUID()
  educationalSystemId?: string;

  @ApiPropertyOptional({ description: 'ID giảng viên mời' })
  @IsOptional()
  @IsUUID()
  visitingLecturerId?: string;
}

export class ExportSupportingAppendixProjectDto {
  @ApiProperty({ description: 'ID năm học' })
  @IsUUID()
  @IsNotEmpty()
  academicYearId!: string;

  @ApiPropertyOptional({ description: 'ID đợt đồ án' })
  @IsOptional()
  @IsUUID()
  projectBatchId?: string;

  @ApiPropertyOptional({ description: 'ID khoa/phòng ban' })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string;

  @ApiPropertyOptional({ description: 'ID hệ đào tạo' })
  @IsOptional()
  @IsUUID()
  educationalSystemId?: string;

  @ApiPropertyOptional({ description: 'ID giảng viên mời' })
  @IsOptional()
  @IsUUID()
  visitingLecturerId?: string;
}

export class PreviewProjectContractNumberDto {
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
    example: 'DA',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  @Length(0, 50)
  firstCharacter?: string;

  @ApiProperty({
    description: 'Ký tự cuối',
    example: '/2024',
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
    description: 'ID đợt đồ án',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: true,
  })
  @IsNotEmpty()
  @IsUUID()
  projectBatchId!: string;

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

export class CreateProjectContractNumberDto {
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
    example: 'DA',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  @Length(0, 50)
  firstCharacter?: string;

  @ApiProperty({
    description: 'Ký tự cuối',
    example: '/2024',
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
    description: 'ID đợt đồ án',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: true,
  })
  @IsNotEmpty()
  @IsUUID()
  projectBatchId!: string;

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

export class ExportProjectContractsDto {
  @ApiProperty({
    description: 'Tại đâu xuất hợp đồng',
    example: 'Học viện Kỹ thuật Mật mã',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  where?: string;

  @ApiProperty({
    description: 'ID giảng viên mời',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  visitingLecturerId?: string;

  @ApiProperty({
    description: 'ID năm học',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: true,
  })
  @IsUUID()
  academicYearId: string;

  @ApiProperty({
    description: 'ID hệ đào tạo',
    example: '123e4567-e89b-12d3-a456-426614174001',
    required: true,
  })
  @IsUUID()
  educationalSystemId: string;

  @ApiProperty({
    description: 'ID đợt đồ án',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: true,
  })
  @IsNotEmpty()
  @IsUUID()
  projectBatchId: string;

  @ApiProperty({
    description: 'ID khoa/phòng ban',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string;
}

export class PreviewContractProjectDto {
  @ApiProperty({
    description: 'ID giảng viên mời',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: false,
  })
  @IsUUID()
  visitingLecturerId: string;

  @ApiProperty({
    description: 'ID năm học',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: true,
  })
  @IsUUID()
  academicYearId: string;

  @ApiProperty({
    description: 'ID hệ đào tạo',
    example: '123e4567-e89b-12d3-a456-426614174001',
    required: true,
  })
  @IsUUID()
  educationalSystemId: string;

  @ApiProperty({
    description: 'ID đợt đồ án',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: true,
  })
  @IsNotEmpty()
  @IsUUID()
  projectBatchId: string;
}

export class LecturerProjectContractInfoDto {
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
    example: 'DA001/2024',
    required: false,
  })
  currentContractNumberFormatted?: string;

  @ApiProperty({
    description: 'Số thanh lý hiện tại có format (với ký tự đầu/cuối)',
    example: 'DA001/2024',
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
    example: 'DA001/2024',
  })
  previewContractNumberFormatted: string;

  @ApiProperty({
    description: 'Số thanh lý preview có format (với ký tự đầu/cuối)',
    example: 'DA001/2024',
  })
  previewLiquidationNumberFormatted: string;
}

export class ProjectContractNumberPreviewResponseDto {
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
    type: [LecturerProjectContractInfoDto],
  })
  lecturers: LecturerProjectContractInfoDto[];
}

export class BatchApproveProjectItemDto {
  @ApiProperty({
    description: 'ID giảng viên hướng dẫn',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsNotEmpty()
  @IsUUID()
  visitingLecturerId!: string;

  @ApiProperty({
    description: 'ID hệ đào tạo',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsNotEmpty()
  @IsUUID()
  educationalSystemId!: string;

  @ApiProperty({
    description: 'Quyết định duyệt',
    enum: ApprovalAction,
    example: ApprovalAction.Approve,
  })
  @IsEnum(ApprovalAction)
  @IsNotEmpty()
  decision!: ApprovalAction;

  @ApiProperty({
    description: 'Ghi chú',
    example: 'Đã duyệt',
    required: false,
  })
  @IsOptional()
  @IsString()
  notes?: string;
}

export class BatchApproveProjectDto {
  @ApiProperty({
    description: 'Danh sách các hợp đồng cần duyệt',
    type: [BatchApproveProjectItemDto],
  })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BatchApproveProjectItemDto)
  items!: BatchApproveProjectItemDto[];
}

export class SaveStandardContractsDto {
  @ApiProperty({
    description: 'Học kỳ',
  })
  @IsUUID()
  @IsNotEmpty()
  semesterId: string;

  @ApiProperty({
    description: 'Năm học',
  })
  @IsUUID()
  @IsNotEmpty()
  academicYearId: string;
}

export class SaveProjectContractsDto {
  @ApiProperty({
    description: 'Đợt đồ án',
  })
  @IsUUID()
  @IsNotEmpty()
  projectBatchId: string;

  @ApiProperty({
    description: 'Năm học',
  })
  @IsUUID()
  @IsNotEmpty()
  academicYearId: string;
}
