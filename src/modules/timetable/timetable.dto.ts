import {
  ApiProperty,
  ApiPropertyOptional,
  OmitType,
  PartialType,
} from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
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
import { DayOfWeek } from 'src/shared/enums/day-of-week.enum';
import { Location } from 'src/shared/enums/location.enum';
import { KyHoc } from 'src/shared/enums/semester.enum';

export class DetailTimeSlotsDto {
  @ApiProperty({
    description: 'Thứ',
    enum: DayOfWeek,
  })
  @IsEnum(DayOfWeek)
  dayOfWeek!: DayOfWeek;

  @ApiProperty({ description: 'Tiết học', example: '1->3' })
  @Trim()
  @IsString()
  timeSlot!: string;

  @ApiProperty({ description: 'Phòng học' })
  @Trim()
  @IsString()
  roomName!: string;

  @ApiPropertyOptional({ description: 'Tòa nhà' })
  @IsOptional()
  @Trim()
  @IsString()
  buildingName?: string;

  @ApiProperty({ description: 'Ngày bắt đầu', example: '2025-09-15' })
  @IsDateString()
  startDate!: string;

  @ApiProperty({ description: 'Ngày kết thúc', example: '2025-12-20' })
  @IsDateString()
  endDate!: string;
}

export class AddToStandardTimetableDto {
  @ApiProperty({ description: 'Id năm học' })
  @IsUUID()
  @IsOptional()
  academicYearId?: string;

  @ApiProperty({ description: 'Id kỳ học' })
  @IsEnum(KyHoc)
  @IsOptional()
  semester?: KyHoc;

  @ApiProperty({ description: 'Id khoa/phòng ban' })
  @IsUUID()
  @IsOptional()
  facultyDepartmentId?: string;

  @ApiProperty({ description: 'Id Hệ đào tạo' })
  @IsUUID()
  @IsOptional()
  educationalSystemId?: string;
}

export class CreateTimetableDto {
  @ApiProperty({ description: 'Tên lớp học phần cụ thể' })
  @Trim()
  @IsString()
  className!: string;

  @ApiProperty({ enum: KyHoc, description: 'Kỳ học' })
  @IsEnum(KyHoc)
  semester!: KyHoc;

  @ApiProperty({ description: 'Hình thức học' })
  @Trim()
  @IsString()
  classType!: string;

  @ApiProperty({ description: 'Số sinh viên đăng ký' })
  @IsInt()
  @Min(0)
  studentCount!: number;

  @ApiProperty({ description: 'Hệ số lớp đông' })
  @IsNumber()
  @Min(1)
  @Max(2)
  crowdClassCoefficient!: number;

  @ApiProperty({ description: 'Số tiết thực (tính hệ số)' })
  @IsNumber()
  @Min(0)
  actualHours!: number;

  @ApiProperty({ description: 'Hệ số ngoài giờ' })
  @IsNumber()
  @Min(1)
  overtimeCoefficient!: number;

  @ApiProperty({ description: 'Số tiết quy chuẩn' })
  @IsNumber()
  @Min(0)
  standardHours!: number;

  @ApiProperty({ description: 'Ngày bắt đầu' })
  @IsDateString()
  startDate!: string;

  @ApiProperty({ description: 'Ngày kết thúc' })
  @IsDateString()
  endDate!: string;

  @ApiPropertyOptional({ description: 'Tên giảng viên' })
  @IsOptional()
  @Trim()
  @IsString()
  lecturerName?: string;

  @ApiProperty({
    description: 'Chi tiết lịch học',
    type: [DetailTimeSlotsDto],
  })
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => DetailTimeSlotsDto)
  detailTimeSlots!: DetailTimeSlotsDto[];

  @ApiProperty({ description: 'ID học phần' })
  @IsUUID()
  courseId!: string;

  @ApiProperty({ description: 'ID năm học' })
  @IsUUID()
  academicYearId!: string;

  @ApiPropertyOptional({ description: 'ID khoa/phòng ban' })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string;

  @ApiPropertyOptional({ description: 'ID hệ đào tạo' })
  @IsOptional()
  @IsUUID()
  educationalSystemId?: string;
}

export class UpdateTimetableDto extends PartialType(
  OmitType(CreateTimetableDto, [
    'crowdClassCoefficient',
    'standardHours',
    'detailTimeSlots',
  ] as const),
) {}

export class UpdateTimetableNotesDto {
  @ApiProperty({ description: 'Ghi chú', required: false })
  @IsOptional()
  @Trim()
  @IsString()
  notes?: string;
}

export class UpdateTimetablesBatchDto {
  @ApiPropertyOptional({ description: 'ID khoa/phòng ban để lọc' })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string;

  @ApiPropertyOptional({ description: 'ID hệ đào tạo để lọc' })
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

export class DeleteTimetableByFiltersDto {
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

  @ApiPropertyOptional({ description: 'Tìm kiếm theo khoa/phòng ban' })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string;

  @ApiPropertyOptional({ description: 'Tìm kiếm theo hệ đào tạo' })
  @IsOptional()
  @IsUUID()
  educationalSystemId?: string;
}

export class TimetableQueryDto {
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

  @ApiPropertyOptional({ description: 'Tìm kiếm theo khoa/phòng ban' })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string;

  @ApiPropertyOptional({ description: 'Tìm kiếm theo hệ đào tạo' })
  @IsOptional()
  @IsUUID()
  educationalSystemId?: string;

  @ApiPropertyOptional({ description: 'Tìm kiếm theo giảng viên' })
  @IsOptional()
  @Trim()
  @IsString()
  lecturerName?: string;

  @ApiPropertyOptional({ description: 'Số trang', default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiPropertyOptional({ description: 'Số bản ghi mỗi trang', default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  limit: number = 20;
}

export class TimetableConflictCheckDto {
  @ApiProperty({ description: 'Tên phòng học' })
  @Trim()
  @IsString()
  roomName!: string;

  @ApiPropertyOptional({ description: 'Tên tòa nhà' })
  @IsOptional()
  @Trim()
  @IsString()
  buildingName?: string;

  @ApiProperty({ enum: DayOfWeek, description: 'Thứ trong tuần' })
  @IsEnum(DayOfWeek)
  dayOfWeek!: DayOfWeek;

  @ApiProperty({ description: 'Tiết học' })
  @Trim()
  @IsString()
  timeSlot!: string;

  @ApiProperty({ description: 'Ngày bắt đầu' })
  @IsDateString()
  startDate!: string;

  @ApiProperty({ description: 'Ngày kết thúc' })
  @IsDateString()
  endDate!: string;

  @ApiPropertyOptional({ description: 'ID thời khóa biểu cần loại trừ' })
  @IsOptional()
  @IsUUID()
  excludeId?: string;
}

// DTO cho upload Excel
export class TimetableUploadDataDto {
  @ApiProperty({ description: 'Số thứ tự' })
  @IsInt()
  @Min(1)
  order!: number;

  @ApiProperty({ description: 'Mã học phần' })
  @Trim()
  @IsString()
  courseCode!: string;

  @ApiProperty({ description: 'Số tín chỉ' })
  @IsInt()
  @Min(1)
  credits!: number;

  @ApiProperty({ description: 'Số sinh viên' })
  @IsInt()
  @Min(0)
  studentCount!: number;

  @ApiProperty({ description: 'Số tiết thực' })
  @IsNumber()
  actualHours!: number;

  @ApiProperty({ description: 'Tên lớp học phần' })
  @Trim()
  @IsString()
  className!: string;

  @ApiProperty({ description: 'Hình thức học' })
  @Trim()
  @IsString()
  classType!: string;

  @IsArray()
  @ArrayNotEmpty()
  detailTimeSlots!: DetailTimeSlotsDto[];

  @ApiProperty({ description: 'Ngày bắt đầu', example: '2025-09-15' })
  @IsDateString()
  startDate!: string;

  @ApiProperty({ description: 'Ngày kết thúc', example: '2025-12-20' })
  @IsDateString()
  endDate!: string;

  @ApiProperty({ description: 'Giáo viên' })
  @Trim()
  @IsString()
  lecturerName!: string;
}

export class TimetableUploadDto {
  @ApiProperty({ description: 'Danh sách dữ liệu thời khóa biểu' })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TimetableUploadDataDto)
  data!: TimetableUploadDataDto[];

  @ApiProperty({
    description: 'Địa điểm',
    enum: Location,
    example: Location.ACADEMY,
  })
  @IsEnum(Location)
  location!: Location;

  @ApiProperty({ description: 'ID năm học' })
  @IsUUID()
  @IsNotEmpty()
  academicYearId!: string;

  @ApiProperty({ enum: KyHoc, description: 'Kỳ học' })
  @IsEnum(KyHoc)
  @IsNotEmpty()
  semester!: KyHoc;
}

export class TimetableUploadFormDto {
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
