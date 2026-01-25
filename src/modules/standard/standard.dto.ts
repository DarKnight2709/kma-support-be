import { ApiProperty, ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDateString,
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
import { Trim } from 'src/shared/decorators/string-trim.decorator';
import { PaginationDto } from 'src/shared/dto/PaginationDto';
import { Location } from 'src/shared/enums/location.enum';
import { KyHoc } from 'src/shared/enums/semester.enum';

export class CreateStandardDto {
  @ApiProperty({ description: 'Tên lớp học phần cụ thể' })
  @Trim()
  @IsString()
  className!: string;

  @ApiProperty({ enum: KyHoc, description: 'Kỳ học' })
  @IsEnum(KyHoc)
  semester!: KyHoc;

  @ApiPropertyOptional({ description: 'Hình thức học' })
  @IsOptional()
  @Trim()
  @IsString()
  classType?: string;

  @ApiPropertyOptional({ description: 'Số sinh viên đăng ký' })
  @IsOptional()
  @IsInt()
  @Min(0)
  studentCount?: number;

  @ApiPropertyOptional({ description: 'Hệ số lớp đông' })
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(2)
  crowdClassCoefficient?: number;

  @ApiPropertyOptional({ description: 'Số tiết thực (tính hệ số)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  actualHours?: number;

  @ApiPropertyOptional({ description: 'Hệ số ngoài giờ' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  overtimeCoefficient?: number;

  @ApiPropertyOptional({ description: 'Số tiết quy chuẩn' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  standardHours?: number;

  @ApiPropertyOptional({ description: 'Ngày bắt đầu' })
  @IsOptional()
  @IsDateString()
  startDate?: Date | string | null | undefined;

  @ApiPropertyOptional({ description: 'Ngày kết thúc' })
  @IsOptional()
  @IsDateString()
  endDate?: Date | string | null | undefined;

  @ApiPropertyOptional({ description: 'Tên giảng viên' })
  @IsOptional()
  @Trim()
  @IsString()
  lecturerName?: string;

  @ApiPropertyOptional({
    description: 'Chi tiết lịch học (không sử dụng cho standard, chỉ để tương thích)',
  })
  @IsOptional()
  @IsArray()
  detailTimeSlots?: any[];

  @ApiPropertyOptional({ description: 'ID học phần' })
  @IsOptional()
  @IsUUID()
  courseId?: string;

  @ApiPropertyOptional({ description: 'ID năm học' })
  @IsOptional()
  @IsUUID()
  academicYearId?: string;

  @ApiPropertyOptional({ description: 'ID khoa/phòng ban' })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string;

  @ApiPropertyOptional({ description: 'ID hệ đào tạo' })
  @IsOptional()
  @IsUUID()
  educationalSystemId?: string;
}

export class UpdateStandardDto extends PartialType(
  OmitType(CreateStandardDto, [
    'crowdClassCoefficient',
    'standardHours',
    'detailTimeSlots',
    'overtimeCoefficient',
    'lecturerName',
  ] as const),
) {}

export class UpdateStandardNotesDto {
  @ApiProperty({ description: 'Ghi chú', required: false })
  @IsOptional()
  @Trim()
  @IsString()
  notes?: string;
}

export class UpdateExpectedStandardsBatchDto {
  @ApiPropertyOptional({ description: 'ID khoa/phòng ban để lọc' })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string;

  @ApiPropertyOptional({ description: 'ID hệ đào tạo' })
  @IsOptional()
  @IsUUID()
  educationalSystemId?: string;

  @ApiPropertyOptional({ description: 'ID học phần để lọc' })
  @IsOptional()
  @IsUUID()
  courseId?: string;

  @ApiPropertyOptional({ description: 'ID năm học để lọc' })
  @IsUUID()
  academicYearId?: string;

  @ApiPropertyOptional({ enum: KyHoc, description: 'Kỳ học để lọc' })
  @IsEnum(KyHoc)
  semester?: KyHoc;

  @ApiPropertyOptional({
    description: 'Ngày bắt đầu mới',
    example: '2025-09-15',
  })
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @ApiPropertyOptional({
    description: 'Ngày kết thúc mới',
    example: '2025-12-20',
  })
  @IsOptional()
  @IsDateString()
  endDate?: string;
}

export class StandardInfoLecturersQueryDto extends PaginationDto {
  @ApiPropertyOptional({ description: 'ID học phần' })
  @IsOptional()
  @IsUUID()
  courseId?: string;

  @ApiPropertyOptional({ description: 'ID năm học' })
  @IsOptional()
  @IsUUID()
  academicYearId?: string;

  @ApiPropertyOptional({ enum: KyHoc, description: 'Kỳ học' })
  @IsOptional()
  @IsEnum(KyHoc)
  semester?: KyHoc;

  @ApiPropertyOptional({ description: 'Ngày bắt đầu tìm kiếm' })
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @ApiPropertyOptional({ description: 'Ngày kết thúc tìm kiếm' })
  @IsOptional()
  @IsDateString()
  endDate?: string;

  @ApiPropertyOptional({ description: 'Tìm kiếm theo tên lớp' })
  @IsOptional()
  @Trim()
  @IsString()
  className?: string;

  @ApiPropertyOptional({ description: 'Tìm kiếm theo giảng viên' })
  @IsOptional()
  @Trim()
  @IsString()
  lecturerName?: string;

  @ApiPropertyOptional({
    description: 'Tìm kiếm theo khoa/bộ môn',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string;

  @ApiPropertyOptional({
    description: 'Tìm kiếm theo hệ đào tạo',
  })
  @IsOptional()
  @IsUUID()
  educationalSystemId?: string;
}

export class StandardQueryDto extends PaginationDto {
  @ApiPropertyOptional({ description: 'ID học phần' })
  @IsOptional()
  @IsUUID()
  courseId?: string;

  @ApiPropertyOptional({ description: 'ID năm học' })
  @IsOptional()
  @IsUUID()
  academicYearId?: string;

  @ApiPropertyOptional({ enum: KyHoc, description: 'Kỳ học' })
  @IsOptional()
  @IsEnum(KyHoc)
  semester?: KyHoc;

  @ApiPropertyOptional({ description: 'Ngày bắt đầu tìm kiếm' })
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @ApiPropertyOptional({ description: 'Ngày kết thúc tìm kiếm' })
  @IsOptional()
  @IsDateString()
  endDate?: string;

  @ApiPropertyOptional({ description: 'Tìm kiếm theo tên lớp' })
  @IsOptional()
  @Trim()
  @IsString()
  className?: string;

  @ApiPropertyOptional({ description: 'Tìm kiếm theo giảng viên' })
  @IsOptional()
  @Trim()
  @IsString()
  lecturerName?: string;

  @ApiPropertyOptional({ description: 'Quy chuẩn chính thức' })
  @IsOptional()
  @IsBoolean()
  @Transform(({ obj, key }) => {
    const val = obj[key];
    if (val === 'true' || val === '1' || val === 'yes') return true;
    if (val === 'false' || val === '0' || val === 'no') return false;
    return val;
  })
  isOfficialStandard?: boolean;

  @ApiPropertyOptional({
    description: 'Tìm kiếm theo khoa/bộ môn',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string;

  @ApiPropertyOptional({
    description: 'Tìm kiếm theo hệ đào tạo',
  })
  @IsOptional()
  @IsUUID()
  educationalSystemId?: string;
}

export class StandardUploadFormDto {
  @ApiProperty({
    description: 'Địa điểm',
    enum: Location,
    example: Location.ACADEMY,
  })
  @IsEnum(Location)
  location!: Location;

  @ApiPropertyOptional({ description: 'ID năm học' })
  @IsUUID()
  @IsNotEmpty()
  academicYearId!: string;

  @ApiPropertyOptional({ enum: KyHoc, description: 'Kỳ học' })
  @IsEnum(KyHoc)
  @IsNotEmpty()
  semester!: KyHoc;
}

// DTO cho upload Word quy chuẩn
export class StandardUploadDataDto {
  @ApiPropertyOptional({ description: 'Mã học phần' })
  @IsOptional()
  @Trim()
  @IsString()
  courseCode?: string;

  @ApiPropertyOptional({ description: 'Số tín chỉ' })
  @IsOptional()
  @IsInt()
  @Min(0)
  credits?: number;

  @ApiPropertyOptional({ description: 'Số sinh viên' })
  @IsOptional()
  @IsInt()
  @Min(0)
  studentCount?: number;

  @ApiPropertyOptional({ description: 'Số tiết thực' })
  @IsOptional()
  @IsNumber()
  actualHours?: number;

  @ApiPropertyOptional({ description: 'Hệ số ngoài giờ' })
  @IsOptional()
  @IsNumber()
  overtimeCoefficient?: number;

  @ApiProperty({ description: 'Tên lớp học phần' })
  @Trim()
  @IsString()
  className!: string;

  @ApiPropertyOptional({ description: 'Hình thức học' })
  @IsOptional()
  @Trim()
  @IsString()
  classType?: string;

  @ApiPropertyOptional({
    description: 'Chi tiết lịch học (không sử dụng cho standard)',
  })
  @IsOptional()
  @IsArray()
  detailTimeSlots?: any[];

  @ApiPropertyOptional({ description: 'Ngày bắt đầu', example: '2025-09-15' })
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @ApiPropertyOptional({ description: 'Ngày kết thúc', example: '2025-12-20' })
  @IsOptional()
  @IsDateString()
  endDate?: string;

  @ApiPropertyOptional({ description: 'Giáo viên' })
  @IsOptional()
  @Trim()
  @IsString()
  lecturerName?: string;

  @ApiPropertyOptional({
    description: 'Tên khoa/bộ môn được parse từ sectionTitle',
    example: 'Khoa CB',
  })
  @IsOptional()
  @Trim()
  @IsString()
  department?: string;

  @ApiPropertyOptional({
    description: 'Ghi chú',
    example: 'Ghi chú',
  })
  @IsOptional()
  @Trim()
  @IsString()
  note?: string;

  @ApiPropertyOptional({ description: 'Kỳ học' })
  @IsOptional()
  @Trim()
  @IsString()
  semester?: string;

  @ApiPropertyOptional({ description: 'ID năm học' })
  @IsOptional()
  @Trim()
  @IsString()
  academicYearId?: string;
}

export class StandardUploadDto {
  @ApiProperty({ description: 'Danh sách dữ liệu quy chuẩn' })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => StandardUploadDataDto)
  data!: StandardUploadDataDto[];

  @ApiProperty({
    description: 'Địa điểm',
    enum: Location,
    example: Location.ACADEMY,
  })
  @IsEnum(Location)
  location!: Location;

  @ApiPropertyOptional({ description: 'ID năm học' })
  @IsUUID()
  @IsNotEmpty()
  academicYearId!: string;

  @ApiPropertyOptional({ enum: KyHoc, description: 'Kỳ học' })
  @IsEnum(KyHoc)
  @IsNotEmpty()
  semester!: KyHoc;
}

export class PublishOfficialStandardsDto {
  @ApiPropertyOptional({
    description: 'ID năm học để lọc quy chuẩn cần chuyển (không truyền sẽ chuyển tất cả năm học)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsOptional()
  @IsUUID()
  academicYearId?: string;

  @ApiPropertyOptional({
    description: 'Kỳ học để lọc quy chuẩn cần chuyển (không truyền sẽ chuyển tất cả kỳ học)',
    enum: KyHoc,
  })
  @IsOptional()
  @IsEnum(KyHoc)
  semester?: KyHoc;

  @ApiPropertyOptional({
    description: 'ID khoa/phòng ban để lọc quy chuẩn cần chuyển (không truyền sẽ chuyển tất cả khoa/phòng ban)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string;
}

export class UpdateOfficialStandardDto {
  @ApiPropertyOptional({
    description: 'ID giảng viên chính (có thể là GV cơ hữu hoặc GVM, tùy thuộc vào isFirstVisitingLecturer)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsOptional()
  @IsUUID()
  firstLecturerId?: string | null;

  @ApiPropertyOptional({
    description: 'Giảng viên chính có phải là giảng viên mời không? true = GVM, false = GV cơ hữu',
    example: false,
  })
  @IsOptional()
  @IsBoolean()
  isFirstVisitingLecturer?: boolean;

  @ApiPropertyOptional({
    description: 'ID giảng viên phụ (có thể là GV cơ hữu hoặc GVM, tùy thuộc vào isSecondVisitingLecturer)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsOptional()
  @IsUUID()
  secondLecturerId?: string | null;

  @ApiPropertyOptional({
    description: 'Giảng viên phụ có phải là giảng viên mời không? true = GVM, false = GV cơ hữu',
    example: false,
  })
  @IsOptional()
  @IsBoolean()
  isSecondVisitingLecturer?: boolean;

  @ApiPropertyOptional({
    description: 'ID khoa/phòng ban',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string | null;

  @ApiPropertyOptional({
    description: 'ID hệ đào tạo',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsOptional()
  @IsUUID()
  educationalSystemId?: string | null;

  @ApiPropertyOptional({
    description: 'Ngày bắt đầu',
    example: '2025-01-15',
  })
  @IsOptional()
  @IsDateString()
  startDate?: Date | string | null;

  @ApiPropertyOptional({
    description: 'Ngày kết thúc',
    example: '2025-05-30',
  })
  @IsOptional()
  @IsDateString()
  endDate?: Date | string | null;
}

// ============ APPROVAL WORKFLOW DTOs ============

export class ApprovalActionDto {
  @ApiPropertyOptional({
    description: 'Ghi chú khi duyệt',
    example: 'Đã kiểm tra và phù hợp',
  })
  @IsOptional()
  @Trim()
  @IsString()
  notes?: string;
}

export class RejectionActionDto {
  @ApiProperty({
    description: 'Lý do bỏ duyệt (bắt buộc)',
    example: 'Thiếu thông tin giảng viên',
  })
  @Trim()
  @IsString()
  @IsNotEmpty()
  notes!: string;
}

export class StandardBatchApprovalDto {
  @ApiPropertyOptional({
    description: 'ID năm học để lọc quy chuẩn cần duyệt',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsOptional()
  @IsUUID()
  academicYearId?: string;

  @ApiPropertyOptional({
    description: 'Kỳ học để lọc quy chuẩn cần duyệt',
    enum: KyHoc,
  })
  @IsOptional()
  @IsEnum(KyHoc)
  semester?: KyHoc;

  @ApiPropertyOptional({
    description: 'ID khoa/phòng ban để lọc quy chuẩn cần duyệt',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string;
}

export class DeleteStandardByFiltersDto {
  @ApiPropertyOptional({ description: 'ID học phần' })
  @IsOptional()
  @IsUUID()
  courseId?: string;

  @ApiPropertyOptional({ description: 'ID năm học' })
  @IsOptional()
  @IsUUID()
  academicYearId?: string;

  @ApiPropertyOptional({ enum: KyHoc, description: 'Kỳ học' })
  @IsOptional()
  @IsEnum(KyHoc)
  semester?: KyHoc;

  @ApiPropertyOptional({ description: 'ID khoa/phòng ban' })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string;

  @ApiPropertyOptional({ description: 'ID hệ đào tạo' })
  @IsOptional()
  @IsUUID()
  educationalSystemId?: string;
}
