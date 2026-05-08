import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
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
  Min,
  Max,
  ValidateNested,
} from 'class-validator';
import { Trim } from 'src/shared/decorators/string-trim.decorator';
import { DayOfWeek } from 'src/shared/enums/day-of-week.enum';
import { Location } from 'src/shared/enums/location.enum';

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
  @IsUUID()
  @IsOptional()
  semesterId?: string;

  @ApiProperty({ description: 'Id khoa/phòng ban' })
  @IsUUID()
  @IsOptional()
  facultyDepartmentId?: string;

  @ApiProperty({ description: 'Id Hệ đào tạo' })
  @IsUUID()
  @IsOptional()
  educationalSystemId?: string;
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

  @ApiProperty({ description: 'ID kì học' })
  @IsUUID()
  @IsNotEmpty()
  semesterId!: string;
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

  @ApiPropertyOptional({ description: 'ID kì học' })
  @IsUUID()
  @IsNotEmpty()
  semesterId!: string;
}

export class CreateTimeTableDto {
  @ApiProperty({ description: 'Tên lớp học phần cụ thể' })
  @Trim()
  @IsString()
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

  @ApiProperty({ description: 'ID năm học' })
  @IsUUID()
  @IsNotEmpty()
  academicYearId!: string;
}
