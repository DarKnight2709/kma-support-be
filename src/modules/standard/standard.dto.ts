import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  ArrayNotEmpty,
  ArrayUnique,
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
import { IsBooleanCustom } from 'src/shared/decorators/is-boolean-custom.decorator';
import { Trim } from 'src/shared/decorators/string-trim.decorator';
import { PaginationDto } from 'src/shared/dto/PaginationDto';
import { Location } from 'src/shared/enums/location.enum';
import { TeachingRole } from 'src/shared/enums/teaching-assignment.enum';

export class CreateStandardDto {
  @ApiProperty({ description: 'Tên lớp học phần cụ thể' })
  @Trim()
  @IsString()
  className!: string;

  @ApiProperty({ description: 'ID kì học' })
  @IsUUID()
  semesterId!: string;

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

  @ApiPropertyOptional({ description: 'Có giảng dạy ngoài giờ hành chính hay không' })
  @IsOptional()
  @IsBoolean()
  isOutsideOfficeHours?: boolean;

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

export class CreateStandardRecordDto {
  @ApiProperty({ description: 'Tên lớp học phần cụ thể' })
  @Trim()
  @IsString()
  @IsNotEmpty()
  className!: string;

  @ApiProperty({ description: 'ID kì học' })
  @IsUUID()
  semesterId!: string;

  @ApiProperty({ description: 'Hình thức học' })
  @Trim()
  @IsString()
  @IsNotEmpty()
  classType!: string;

  @ApiProperty({ description: 'Số sinh viên đăng ký' })
  @IsInt()
  @Min(0)
  studentCount!: number;

  @ApiProperty({ description: 'Số tiết thực' })
  @IsNumber()
  @Min(0)
  actualHours!: number;

  @ApiProperty({ description: 'Có giảng dạy ngoài giờ hành chính hay không' })
  @IsBoolean()
  isOutsideOfficeHours!: boolean;

  @ApiProperty({ description: 'Ngày bắt đầu' })
  @IsDateString()
  startDate!: string;

  @ApiProperty({ description: 'Ngày kết thúc' })
  @IsDateString()
  endDate!: string;

  @ApiProperty({ description: 'Tên giảng viên theo dữ liệu nguồn' })
  @Trim()
  @IsString()
  @IsNotEmpty()
  lecturerName!: string;

  @ApiProperty({ description: 'Ghi chú' })
  @Trim()
  @IsString()
  notes!: string;

  @ApiProperty({ description: 'ID học phần' })
  @IsUUID()
  courseId!: string;

  @ApiProperty({ description: 'ID khoa/phòng ban' })
  @IsUUID()
  facultyDepartmentId!: string;

  @ApiProperty({ description: 'ID hệ đào tạo' })
  @IsUUID()
  educationalSystemId!: string;
}

export class UpdateStandardNotesDto {
  @ApiProperty({ description: 'Ghi chú', required: false })
  @IsOptional()
  @Trim()
  @IsString()
  notes?: string;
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

  @ApiPropertyOptional({ description: 'ID kì học' })
  @IsOptional()
  @IsUUID()
  semesterId?: string;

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
  courseId?: string;

  @ApiPropertyOptional({ description: 'ID năm học' })
  @IsOptional()
  academicYearId?: string;

  @ApiPropertyOptional({ description: 'ID kì học' })
  @IsOptional()
  semesterId?: string;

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
  @IsBooleanCustom()
  isOfficial?: boolean;

  @ApiPropertyOptional({
    description: 'Tìm kiếm theo khoa/bộ môn',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsOptional()
  facultyDepartmentId?: string;

  @ApiPropertyOptional({
    description: 'Tìm kiếm theo hệ đào tạo',
  })
  @IsOptional()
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

  @ApiPropertyOptional({ description: 'ID kì học' })
  @IsNotEmpty()
  @IsUUID()
  semesterId!: string;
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

  @ApiPropertyOptional({ description: 'ID kì học' })
  @IsOptional()
  @IsUUID()
  semesterId?: string;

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

  @ApiPropertyOptional({ description: 'ID kì học' })
  @IsNotEmpty()
  @IsUUID()
  semesterId!: string;
}

export class PublishOfficialStandardsDto {
  @ApiProperty({
    description: 'Danh sách ID',
    type: [String],
    example: ['550e8400-e29b-41d4-a716-446655440000', '550e8400-e29b-41d4-a716-446655440001'],
  })
  @IsArray()
  @ArrayUnique()
  @ArrayNotEmpty()
  @IsUUID('4', { each: true })
  ids: string[];
}

export class StandardTeachingAssignmentDto {
  @ApiProperty({ description: 'Vai trò giảng viên', enum: TeachingRole })
  @IsEnum(TeachingRole)
  role!: TeachingRole;

  @ApiPropertyOptional({ description: 'ID giảng viên cơ hữu', nullable: true })
  @IsOptional()
  @IsUUID()
  lecturerId?: string | null;

  @ApiPropertyOptional({ description: 'ID giảng viên mời', nullable: true })
  @IsOptional()
  @IsUUID()
  visitingLecturerId?: string | null;
}

export class UpdateOfficialStandardDto {
  @ApiProperty({ description: 'Danh sách phân công giảng viên', type: [StandardTeachingAssignmentDto] })
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => StandardTeachingAssignmentDto)
  teachingAssignments!: StandardTeachingAssignmentDto[];

  @ApiProperty({
    description: 'ID khoa/phòng ban',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsUUID()
  @IsNotEmpty()
  facultyDepartmentId: string;

  @ApiProperty({
    description: 'ID hệ đào tạo',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsUUID()
  @IsNotEmpty()
  educationalSystemId: string;

  @ApiProperty({ description: 'Có giảng dạy ngoài giờ hành chính hay không' })
  @IsBoolean()
  isOutsideOfficeHours: boolean;

  @ApiProperty({ description: 'Ngày bắt đầu', example: '2025-09-15' })
  @IsDateString()
  @IsNotEmpty()
  startDate!: string;

  @ApiProperty({ description: 'Ngày kết thúc', example: '2025-12-20' })
  @IsDateString()
  @IsNotEmpty()
  endDate!: string;

  @ApiPropertyOptional({ description: 'Ghi chú', required: false })
  @IsOptional()
  @Trim()
  @IsString()
  notes?: string;
}

export class BatchUpdateOfficialStandardItemDto extends UpdateOfficialStandardDto {
  @ApiProperty({ description: 'ID quy chuẩn chính thức' })
  @IsUUID()
  id!: string;
}

export class BatchUpdateOfficialStandardsDto {
  @ApiProperty({
    description: 'Danh sách quy chuẩn chính thức cần cập nhật',
    type: [BatchUpdateOfficialStandardItemDto],
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique((item: BatchUpdateOfficialStandardItemDto) => item.id, {
    message: 'Danh sách bản ghi không được trùng ID',
  })
  @ValidateNested({ each: true })
  @Type(() => BatchUpdateOfficialStandardItemDto)
  data!: BatchUpdateOfficialStandardItemDto[];
}

export class BatchUpdateStandardNotesItemDto extends UpdateStandardNotesDto {
  @ApiProperty({ description: 'ID quy chuẩn' })
  @IsUUID()
  id!: string;
}

export class BatchUpdateStandardNotesDto {
  @ApiProperty({
    description: 'Danh sách ghi chú cần cập nhật',
    type: [BatchUpdateStandardNotesItemDto],
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique((item: BatchUpdateStandardNotesItemDto) => item.id, {
    message: 'Danh sách bản ghi không được trùng ID',
  })
  @ValidateNested({ each: true })
  @Type(() => BatchUpdateStandardNotesItemDto)
  data!: BatchUpdateStandardNotesItemDto[];
}

export class BatchDeleteStandardsDto {
  @ApiProperty({
    description: 'Danh sách ID',
    type: [String],
    example: ['550e8400-e29b-41d4-a716-446655440000', '550e8400-e29b-41d4-a716-446655440001'],
  })
  @IsArray()
  @ArrayNotEmpty()
  @IsUUID('4', { each: true })
  ids: string[];
}

export class UpdateStandardItemDto {
  @ApiProperty({ description: 'ID của thời khóa biểu' })
  @IsUUID()
  @IsNotEmpty()
  id!: string;

  @ApiProperty({ description: 'Tên lớp học phần cụ thể' })
  @Trim()
  @IsString()
  @IsNotEmpty()
  className!: string;

  @ApiProperty({ description: 'ID kì học' })
  @IsUUID()
  @IsNotEmpty()
  semesterId!: string;

  @ApiProperty({ description: 'Hình thức học' })
  @Trim()
  @IsString()
  @IsNotEmpty()
  classType!: string;

  @ApiProperty({ description: 'Tên giảng viên theo TKB' })
  @Trim()
  @IsString()
  @IsNotEmpty()
  lecturerName!: string;

  @ApiProperty({ description: 'Ghi chú' })
  @Trim()
  @IsString()
  notes: string = '';

  @ApiProperty({ description: 'Số lượng sinh viên' })
  @IsInt()
  @Min(0)
  @IsNotEmpty()
  studentCount!: number;

  @ApiProperty({ description: 'Số tiết thực (tính hệ số)' })
  @IsNumber()
  @Min(0)
  @IsNotEmpty()
  actualHours!: number;

  @ApiProperty({ description: 'Ngày bắt đầu', example: '2025-09-15' })
  @IsDateString()
  @IsNotEmpty()
  startDate!: string;

  @ApiProperty({ description: 'Ngày kết thúc', example: '2025-12-20' })
  @IsDateString()
  @IsNotEmpty()
  endDate!: string;

  @ApiProperty({ description: 'ID khoa/phòng ban' })
  @IsUUID()
  @IsNotEmpty()
  facultyDepartmentId!: string;

  @ApiProperty({ description: 'ID học phần' })
  @IsUUID()
  @IsNotEmpty()
  courseId!: string;

  @ApiProperty({ description: 'ID hệ đào tạo' })
  @IsUUID()
  @IsNotEmpty()
  educationalSystemId!: string;

  @ApiProperty({ description: 'Có giảng dạy ngoài giờ hành chính hay không' })
  @IsBoolean()
  isOutsideOfficeHours!: boolean;
}

export class UpdateStandardsDto {
  @ApiProperty({
    description: 'Danh sách bản ghi cần cập nhật',
    type: [UpdateStandardItemDto],
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique((item: UpdateStandardItemDto) => item.id, {
    message: 'Danh sách bản ghi không được trùng ID',
  })
  @ValidateNested({ each: true })
  @Type(() => UpdateStandardItemDto)
  data: UpdateStandardItemDto[];
}
