import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDate,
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
import { PaginationDto } from 'src/shared/dto/PaginationDto';

export class CreateProjectDto {
  @ApiProperty({ description: 'Tên sinh viên' })
  @IsNotEmpty()
  @Trim()
  @IsString()
  studentName!: string;

  @ApiProperty({ description: 'Mã sinh viên' })
  @IsNotEmpty()
  @Trim()
  @IsString()
  studentCode!: string;

  @ApiProperty({ description: 'ID hệ đào tạo' })
  @IsUUID()
  @IsNotEmpty()
  educationalSystemId!: string;

  @ApiProperty({ description: 'Tên đề tài' })
  @IsNotEmpty()
  @Trim()
  @IsString()
  topicName!: string;

  @ApiProperty({ description: 'Tên cán bộ/giảng viên hướng dẫn' })
  @IsNotEmpty()
  @Trim()
  @IsString()
  instructorName!: string;

  @ApiProperty({ description: 'Cơ quan/đơn vị công tác' })
  @IsNotEmpty()
  @Trim()
  @IsString()
  workUnit!: string;

  @ApiProperty({ description: 'Đợt đồ án' })
  @IsInt()
  @Min(1)
  @IsNotEmpty()
  projectBatch!: number;

  @ApiProperty({ description: 'ID năm học' })
  @IsUUID()
  @IsNotEmpty()
  academicYearId!: string;

  @ApiProperty({ description: 'Số quyết định' })
  @IsNotEmpty()
  @Trim()
  @IsString()
  decisionNumber!: string;

  @ApiProperty({ description: 'Ngày bắt đầu đồ án', type: Date })
  @Type(() => Date)
  @IsDate()
  @IsNotEmpty()
  startDate!: Date;

  @ApiProperty({ description: 'Ngày kết thúc đồ án', type: Date })
  @Type(() => Date)
  @IsDate()
  @IsNotEmpty()
  endDate!: Date;

  @ApiPropertyOptional({ description: 'Ghi chú' })
  @IsOptional()
  @Trim()
  @IsString()
  notes?: string;

  @ApiPropertyOptional({ description: 'ID khoa/phòng ban' })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string;

  @ApiPropertyOptional({
    description: 'ID giảng viên chính',
    nullable: true,
  })
  @IsOptional()
  @IsUUID()
  firstLecturerId?: string | null;

  @ApiPropertyOptional({
    description: 'ID giảng viên phụ',
    nullable: true,
  })
  @IsOptional()
  @IsUUID()
  secondLecturerId?: string | null;

  @ApiPropertyOptional({
    description: 'ID giảng viên mời chính',
    nullable: true,
  })
  @IsOptional()
  @IsUUID()
  firstVisitingLecturerId?: string | null;

  @ApiPropertyOptional({
    description: 'ID giảng viên mời phụ',
    nullable: true,
  })
  @IsOptional()
  @IsUUID()
  secondVisitingLecturerId?: string | null;

  @ApiPropertyOptional({
    description: 'Giảng viên chính là giảng viên mời',
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  isFirstVisitingLecturer?: boolean;

  @ApiPropertyOptional({
    description: 'Giảng viên phụ là giảng viên mời',
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  isSecondVisitingLecturer?: boolean;
}

export class UpdateProjectDto extends PartialType(CreateProjectDto) {}

export class UpdateProjectNotesDto {
  @ApiProperty({ description: 'Ghi chú', required: false })
  @IsOptional()
  @Trim()
  @IsString()
  notes?: string;
}

export class ProjectInfoLecturersQueryDto extends PaginationDto {
  @ApiPropertyOptional({
    description: 'Tên sinh viên, mã sinh viên (tìm kiếm gần đúng)',
  })
  @IsOptional()
  @Trim()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ description: 'ID hệ đào tạo' })
  @IsOptional()
  @IsUUID()
  educationalSystemId?: string;

  @ApiPropertyOptional({ description: 'Đợt đồ án' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  projectBatch?: number;

  @ApiPropertyOptional({ description: 'ID năm học' })
  @IsOptional()
  @IsUUID()
  academicYearId?: string;

  @ApiPropertyOptional({ description: 'ID khoa/phòng ban' })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string;
}

export class ProjectQueryDto extends PaginationDto {
  @ApiPropertyOptional({
    description: 'Tên sinh viên, mã sinh viên (tìm kiếm gần đúng)',
  })
  @IsOptional()
  @Trim()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ description: 'ID hệ đào tạo' })
  @IsOptional()
  @IsUUID()
  educationalSystemId?: string;

  @ApiPropertyOptional({ description: 'Đợt đồ án' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  projectBatch?: number;

  @ApiPropertyOptional({ description: 'ID năm học' })
  @IsOptional()
  @IsUUID()
  academicYearId?: string;

  @ApiPropertyOptional({ description: 'ID khoa/phòng ban' })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string;

  @ApiPropertyOptional({ description: 'Trạng thái ban hành' })
  @IsOptional()
  @IsBoolean()
  @Transform(({ obj, key }) => {
    const val = obj[key];
    if (val === 'true' || val === '1' || val === 'yes') return true;
    if (val === 'false' || val === '0' || val === 'no') return false;
    return val;
  })
  isPublished?: boolean;
}

export class ProjectUploadDataDto {
  studentName!: string;
  studentCode!: string;
  topicName!: string;
  instructorName!: string;
  workUnit!: string;
}

export class ProjectUploadBodyDto {
  @ApiProperty({ description: 'ID hệ đào tạo' })
  @IsUUID()
  @IsNotEmpty()
  educationalSystemId!: string;

  @ApiProperty({ description: 'Đợt đồ án' })
  @IsInt()
  @Min(1)
  @IsNotEmpty()
  projectBatch!: number;

  @ApiProperty({ description: 'ID năm học' })
  @IsUUID()
  @IsNotEmpty()
  academicYearId!: string;

  @ApiProperty({ description: 'ID khoa/phòng ban' })
  @IsUUID()
  @IsNotEmpty()
  facultyDepartmentId!: string;

  @ApiProperty({ description: 'Số quyết định' })
  @IsNotEmpty()
  @Trim()
  @IsString()
  decisionNumber!: string;

  @ApiProperty({ description: 'Ngày bắt đầu', type: Date })
  @Type(() => Date)
  @IsDate()
  @IsNotEmpty()
  startDate!: Date;

  @ApiProperty({ description: 'Ngày kết thúc', type: Date })
  @Type(() => Date)
  @IsDate()
  @IsNotEmpty()
  endDate!: Date;

  @ApiPropertyOptional({ description: 'Ghi chú' })
  @IsOptional()
  @Trim()
  @IsString()
  notes?: string;
}

export class ProjectUploadDto extends ProjectUploadBodyDto {
  data!: ProjectUploadDataDto[];
}

export class PublishProjectsDto {
  @ApiPropertyOptional({ description: 'ID năm học' })
  @IsOptional()
  @IsUUID()
  academicYearId?: string;

  @ApiPropertyOptional({ description: 'Đợt đồ án' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  projectBatch?: number;

  @ApiPropertyOptional({ description: 'ID khoa/phòng ban' })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string;

  @ApiPropertyOptional({ description: 'ID hệ đào tạo' })
  @IsOptional()
  @IsUUID()
  educationalSystemId?: string;
}

export class UpdateProjectDataDto {
  @ApiPropertyOptional({ description: 'Ngày bắt đầu' })
  @IsOptional()
  @IsDate()
  startDate?: Date;

  @ApiPropertyOptional({ description: 'Ngày kết thúc' })
  @IsOptional()
  @IsDate()
  endDate?: Date;

  @ApiPropertyOptional({ description: 'Ghi chú' })
  @IsOptional()
  @Trim()
  @IsString()
  notes?: string;

  @ApiPropertyOptional({ description: 'Số quyết định' })
  @IsOptional()
  @Trim()
  @IsString()
  decisionNumber?: string;
}

export class UpdateProjectsByFilterDto {
  @ApiPropertyOptional({ description: 'ID năm học' })
  @IsOptional()
  @IsUUID()
  academicYearId?: string;

  @ApiPropertyOptional({ description: 'Đợt đồ án' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  projectBatch?: number;

  @ApiPropertyOptional({ description: 'ID khoa/phòng ban' })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string;

  @ApiPropertyOptional({ description: 'ID hệ đào tạo' })
  @IsOptional()
  @IsUUID()
  educationalSystemId?: string;

  @ApiProperty({ description: 'Dữ liệu cập nhật' })
  @IsNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => UpdateProjectDataDto)
  updateData!: UpdateProjectDataDto;
}

// DTOs for approval workflow
export class ApprovalActionProjectDto {
  @ApiPropertyOptional({ description: 'Ghi chú' })
  @IsOptional()
  @Trim()
  @IsString()
  notes?: string;
}

export class RejectionActionProjectDto {
  @ApiProperty({ description: 'Lý do bỏ duyệt' })
  @IsNotEmpty()
  @Trim()
  @IsString()
  notes!: string;
}

export class ProjectBatchApprovalDto {
  @ApiPropertyOptional({ description: 'ID năm học' })
  @IsOptional()
  @IsUUID()
  academicYearId?: string;

  @ApiPropertyOptional({ description: 'Đợt đồ án' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  projectBatch?: number;

  @ApiPropertyOptional({ description: 'ID khoa/phòng ban' })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string;

  @ApiPropertyOptional({ description: 'ID hệ đào tạo' })
  @IsOptional()
  @IsUUID()
  educationalSystemId?: string;
}

// DTOs for export
export class ExportProjectAppendixDto {
  @ApiProperty({ description: 'ID năm học' })
  @IsUUID()
  @IsNotEmpty()
  academicYearId!: string;

  @ApiProperty({ description: 'Đợt đồ án' })
  @Type(() => Number)
  @IsInt()
  @IsNotEmpty()
  projectBatch!: number;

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

export class QuerySupportingAppendixExportProjectDto {
  @ApiProperty({ description: 'ID năm học' })
  @IsUUID()
  @IsNotEmpty()
  academicYearId!: string;

  @ApiPropertyOptional({ description: 'Đợt đồ án' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  projectBatch?: number;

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

export class QueryProjectStatsWithPaginationDto {
  @ApiPropertyOptional({ description: 'Số trang', default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ description: 'Số lượng mỗi trang', default: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit?: number = 24;

  @ApiPropertyOptional({ description: 'Tìm kiếm theo tên giảng viên' })
  @IsOptional()
  @Trim()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ description: 'ID giảng viên' })
  @IsOptional()
  @IsUUID()
  instructorId?: string;

  @ApiPropertyOptional({ description: 'ID khoa/phòng ban' })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string;

  @ApiPropertyOptional({ description: 'ID năm học' })
  @IsOptional()
  @IsUUID()
  academicYearId?: string;

  @ApiPropertyOptional({ description: 'Đợt đồ án' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  projectBatch?: number;

  @ApiPropertyOptional({ description: 'ID hệ đào tạo' })
  @IsOptional()
  @IsUUID()
  educationalSystemId?: string;
}

export class ProjectParamDto {
  @ApiProperty({ description: 'ID đồ án' })
  @IsUUID()
  @IsNotEmpty()
  id!: string;
}

// ============ CONTRACT NUMBER DTOs ============

export class ExpectedProjectContractDto {
  @ApiPropertyOptional({ description: 'Số trang', default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ description: 'Số lượng mỗi trang', default: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit?: number = 24;

  @ApiPropertyOptional({ description: 'Tìm kiếm theo tên giảng viên mời' })
  @IsOptional()
  @Trim()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ description: 'ID giảng viên mời' })
  @IsOptional()
  @IsUUID()
  visitingLecturerId?: string;

  @ApiPropertyOptional({ description: 'ID khoa/phòng ban' })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string;

  @ApiPropertyOptional({ description: 'ID năm học' })
  @IsOptional()
  @IsUUID()
  academicYearId?: string;

  @ApiPropertyOptional({ description: 'Đợt đồ án' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  projectBatch?: number;

  @ApiPropertyOptional({ description: 'ID hệ đào tạo' })
  @IsOptional()
  @IsUUID()
  educationalSystemId?: string;
}

export class ProjectContractToApproveDto {
  @ApiPropertyOptional({ description: 'Số trang', default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ description: 'Số lượng mỗi trang', default: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit?: number = 24;

  @ApiPropertyOptional({ description: 'Tìm kiếm theo tên giảng viên mời' })
  @IsOptional()
  @Trim()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ description: 'ID giảng viên mời' })
  @IsOptional()
  @IsUUID()
  visitingLecturerId?: string;

  @ApiPropertyOptional({ description: 'ID khoa/phòng ban' })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string;

  @ApiPropertyOptional({ description: 'ID năm học' })
  @IsOptional()
  @IsUUID()
  academicYearId?: string;

  @ApiPropertyOptional({ description: 'Đợt đồ án' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  projectBatch?: number;

  @ApiPropertyOptional({ description: 'ID hệ đào tạo' })
  @IsOptional()
  @IsUUID()
  educationalSystemId?: string;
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
    description: 'Đợt đồ án',
    example: 1,
    required: true,
  })
  @IsNotEmpty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  projectBatch!: number;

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
    description: 'Đợt đồ án',
    example: 1,
    required: true,
  })
  @IsNotEmpty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  projectBatch!: number;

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
    description: 'Đợt đồ án',
    example: 1,
    required: true,
  })
  @IsNotEmpty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  projectBatch: number;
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
    description: 'Đợt đồ án',
    example: 1,
    required: true,
  })
  @IsNotEmpty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  projectBatch: number;

  @ApiProperty({
    description: 'ID khoa/phòng ban',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string;
}

export class BatchApproveItemDto {
  @ApiProperty({
    description: 'ID giảng viên hướng dẫn',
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

  @ApiProperty({ description: 'Đợt đồ án' })
  @IsInt()
  @Min(1)
  @IsNotEmpty()
  projectBatch!: number;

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
