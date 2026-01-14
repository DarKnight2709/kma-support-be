import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDate,
  IsEmail,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
} from 'class-validator';
import { Trim } from 'src/shared/decorators/string-trim.decorator';
import { Gender } from 'src/shared/enums/gender.enum';
import { KyHoc } from 'src/shared/enums/semester.enum';
import { FileUploadResponseDto } from '../files/files.dto';

/**
 * Enum định nghĩa các loại thống kê giảng viên mời
 */
export enum VisitingLecturerStatisticsType {
  BY_FACULTY_DEPARTMENT = 'BY_FACULTY_DEPARTMENT',
  BY_FACULTY_DEPARTMENT_PROJECTS = 'BY_FACULTY_DEPARTMENT_PROJECTS',
  BY_EDUCATIONAL_SYSTEM = 'BY_EDUCATIONAL_SYSTEM',
  BY_EDUCATIONAL_SYSTEM_PROJECTS = 'BY_EDUCATIONAL_SYSTEM_PROJECTS',
  BY_VISITING_LECTURER = 'BY_VISITING_LECTURER',
  BY_VISITING_LECTURER_PROJECTS = 'BY_VISITING_LECTURER_PROJECTS',
  BY_SEMESTER = 'BY_SEMESTER',
  BY_PROJECT_BATCH = 'BY_PROJECT_BATCH',
}

export class CreateVisitingLecturerDto {
  @ApiProperty({
    description: 'Họ và tên',
    example: 'Nguyễn Văn A',
  })
  @Trim()
  @IsString()
  @IsNotEmpty()
  fullName: string;

  @ApiProperty({
    description: 'Mã nhân viên trong học viện',
    example: 'HV001',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  academyCode?: string;

  @ApiProperty({
    description: 'Giới tính',
    enum: Gender,
    example: Gender.MALE,
  })
  @IsEnum(Gender)
  @IsNotEmpty()
  gender: Gender;

  @ApiProperty({
    description: 'Ngày sinh',
    example: '1990-01-01',
    required: false,
  })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  dateOfBirth?: Date;

  @ApiProperty({
    description: 'Số điện thoại',
    example: '0123456789',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  phone?: string;

  @ApiProperty({
    description: 'Email',
    example: 'nguyenvana@example.com',
    required: false,
  })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiProperty({
    description: 'Nơi công tác',
    example: 'Trường Đại học ABC',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  workPlace?: string;

  @ApiProperty({
    description: 'Căn cước công dân',
    example: '123456789012',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  citizenId?: string;

  @ApiProperty({
    description: 'Ngày cấp CCCD',
    example: '2020-01-01',
    required: false,
  })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  citizenIdIssueDate?: Date;

  @ApiProperty({
    description: 'Nơi cấp CCCD',
    example: 'Công an quận 1, TP.HCM',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  citizenIdIssuePlace?: string;

  @ApiProperty({
    description: 'Tệp hình ảnh CCCD trước',
    required: false,
    type: FileUploadResponseDto,
  })
  @IsOptional()
  @Type(() => FileUploadResponseDto)
  citizenIdFront?: FileUploadResponseDto;

  @ApiProperty({
    description: 'Tệp hình ảnh CCCD sau',
    required: false,
    type: FileUploadResponseDto,
  })
  @IsOptional()
  @Type(() => FileUploadResponseDto)
  citizenIdBack?: FileUploadResponseDto;

  @ApiProperty({
    description: 'Địa chỉ trên CCCD',
    example: '123 Đường ABC, Quận 1, TP.HCM',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  citizenIdAddress?: string;

  @ApiProperty({
    description: 'Địa chỉ hiện tại',
    example: '456 Đường XYZ, Quận 2, TP.HCM',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  currentAddress?: string;

  @ApiProperty({
    description: 'Thuộc quân đội',
    example: false,
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  isMilitary?: boolean = false;

  @ApiProperty({
    description: 'Đã nghỉ hưu',
    example: false,
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  isRetired?: boolean = false;

  @ApiProperty({
    description: 'Tình trạng giảng dạy',
    example: true,
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  areTeaching?: boolean = true;

  @ApiProperty({
    description: 'Hệ số lương',
    example: 2.5,
    required: false,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  salaryCoefficient?: number = 0;

  @ApiProperty({
    description: 'Lương',
    example: 5000000,
    required: false,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  salary?: number = 0;

  @ApiProperty({
    description: 'Chức vụ',
    example: 'Giảng viên mời',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  position?: string = '';

  @ApiProperty({
    description: 'Số tài khoản',
    example: '1234567890',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  bankAccount?: string;

  @ApiProperty({
    description: 'Tên ngân hàng',
    example: 'Vietcombank',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  bankName?: string;

  @ApiProperty({
    description: 'Chi nhánh ngân hàng',
    example: 'Chi nhánh TP.HCM',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  bankBranch?: string;

  @ApiProperty({
    description: 'Mã số thuế',
    example: '1234567890',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  taxCode?: string;

  @ApiProperty({
    description: 'Tệp lí lịch cá nhân',
    example: '123456789012',
    required: false,
  })
  @IsOptional()
  @Type(() => FileUploadResponseDto)
  profileFile?: FileUploadResponseDto;

  @ApiProperty({
    description: 'Bằng cấp cao nhất',
    required: false,
    type: FileUploadResponseDto,
  })
  @IsOptional()
  @Type(() => FileUploadResponseDto)
  highestDegree?: FileUploadResponseDto;

  @ApiProperty({
    description: 'Mã QR code chuyển khoản ngân hàng',
    required: false,
    type: FileUploadResponseDto,
  })
  @IsOptional()
  @Type(() => FileUploadResponseDto)
  qrCode?: FileUploadResponseDto;

  @ApiProperty({
    description: 'Đào tạo duyệt',
    example: false,
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  trainingApproved?: boolean = false;

  @ApiProperty({
    description: 'Khoa duyệt',
    example: false,
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  facultyApproved?: boolean = false;

  @ApiProperty({
    description: 'Học viện duyệt',
    example: false,
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  academyApproved?: boolean = false;

  @ApiProperty({
    description: 'Ghi chú',
    example: 'Giảng viên mời có kinh nghiệm tốt',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  notes?: string;

  @ApiProperty({
    description: 'ID bộ môn (bắt buộc nếu thuộc khoa)',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: false,
  })
  @IsUUID()
  @IsNotEmpty()
  subjectId?: string;

  @ApiProperty({
    description: 'ID học hàm/học vị',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsUUID()
  @IsNotEmpty()
  academicCredentialId: string;

  @ApiProperty({
    description: 'ID phòng ban/khoa',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsUUID()
  @IsNotEmpty()
  facultyDepartmentId: string;

  @ApiProperty({
    description: 'ID hạng chứ danh nghề nghiệp',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: true,
  })
  @IsUUID()
  @IsNotEmpty()
  professionalRankId: string;
}

// DTO cho thống kê lớp mời theo giảng viên
export class QueryVisitingLecturerStatsDto {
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
    required: false,
  })
  @IsOptional()
  @IsUUID()
  educationalSystemId?: string;

  @ApiPropertyOptional({ enum: KyHoc, description: 'Kỳ học' })
  @IsOptional()
  @IsEnum(KyHoc)
  semester?: KyHoc;

  @ApiProperty({
    description: 'ID khoa/phòng ban',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string;
}

// DTO cho thông tin lớp học trong stats
export class ClassInStatsDto {
  @ApiProperty({
    description: 'ID lớp học',
  })
  classId: string;

  @ApiProperty({
    description: 'Tên lớp học',
  })
  className: string;

  @ApiProperty({
    description: 'Mã môn học',
  })
  subjectCode: string;

  @ApiProperty({
    description: 'Tên môn học',
  })
  subjectName: string;

  @ApiProperty({
    description: 'Số tín chỉ',
  })
  credits: number;

  @ApiProperty({
    description: 'Kỳ học',
  })
  semester: string;

  @ApiProperty({
    description: 'Năm học',
  })
  academicYear: string;

  @ApiProperty({
    description: 'Ngày bắt đầu',
  })
  startDate?: Date;

  @ApiProperty({
    description: 'Ngày kết thúc',
  })
  endDate?: Date;

  @ApiProperty({
    description: 'Số tiết quy chuẩn',
  })
  standardHours?: number;

  @ApiProperty({
    description: 'Tên khoa',
  })
  facultyName: string;

  @ApiProperty({
    description: 'Loại giảng viên (chính/phụ)',
  })
  lecturerType: 'main' | 'assistant';

  @ApiProperty({
    description: 'Thông tin hệ đào tạo',
  })
  educationalSystem?: {
    id: string;
    code: string[];
    nameClass: string;
    educationLevel: string;
    tuition: string;
    studentCategory: string;
  };
}

// DTO cho một giảng viên và các lớp của họ
export class VisitingLecturerWithClassesDto {
  @ApiProperty({
    description: 'ID giảng viên mời',
  })
  visitingLecturerId: string;

  @ApiProperty({
    description: 'Tên giảng viên mời',
  })
  lecturerName: string;

  @ApiProperty({
    description: 'Mã giảng viên mời',
  })
  lecturerCode: string;

  @ApiProperty({
    description: 'Giới tính',
  })
  gender: string;

  @ApiProperty({
    description: 'Email',
  })
  email?: string;

  @ApiProperty({
    description: 'Số điện thoại',
  })
  phone?: string;

  @ApiProperty({
    description: 'Nơi công tác',
  })
  workPlace?: string;

  @ApiProperty({
    description: 'Tên khoa',
  })
  facultyName: string;

  @ApiProperty({
    description: 'Tổng số tiết quy chuẩn',
  })
  totalStandardHours: number;

  @ApiProperty({
    description: 'Số lớp đang giảng dạy',
  })
  totalClasses: number;

  @ApiProperty({
    description: 'Danh sách lớp học',
    type: [ClassInStatsDto],
  })
  classes: ClassInStatsDto[];
}

// DTO response có phân trang
export class VisitingLecturerStatsResponseDto {
  @ApiProperty({
    description: 'Dữ liệu giảng viên',
    type: [VisitingLecturerWithClassesDto],
  })
  data: VisitingLecturerWithClassesDto[];

  @ApiProperty({
    description: 'Thông tin phân trang',
  })
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

// DTO cho query có pagination
export class QueryVisitingLecturerStatsWithPaginationDto extends QueryVisitingLecturerStatsDto {
  @ApiProperty({
    description: 'Trang hiện tại',
    example: 1,
    required: false,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiProperty({
    description: 'Số bản ghi trên mỗi trang',
    example: 10,
    required: false,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  limit?: number = 24;

  @ApiProperty({
    description: 'Tìm kiếm theo tên hoặc mã giảng viên',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  search?: string;
}

export class ExpectedContractDto {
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

  @ApiPropertyOptional({ enum: KyHoc, description: 'Kỳ học' })
  @IsEnum(KyHoc)
  semester: KyHoc;

  @ApiProperty({
    description: 'ID khoa/phòng ban',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string;

  @ApiProperty({
    description: 'Trang hiện tại',
    example: 1,
    required: false,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiProperty({
    description: 'Số bản ghi trên mỗi trang',
    example: 10,
    required: false,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  limit?: number = 24;

  @ApiProperty({
    description: 'Tìm kiếm theo tên hoặc mã giảng viên',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  search?: string;
}

export class ContractToApproveDto {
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
    required: false,
  })
  @IsOptional()
  @IsUUID()
  educationalSystemId?: string;

  @ApiPropertyOptional({ enum: KyHoc, description: 'Kỳ học' })
  @IsEnum(KyHoc)
  semester: KyHoc;

  @ApiProperty({
    description: 'ID khoa/phòng ban',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string;

  @ApiProperty({
    description: 'Trang hiện tại',
    example: 1,
    required: false,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiProperty({
    description: 'Số bản ghi trên mỗi trang',
    example: 10,
    required: false,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  limit?: number = 24;

  @ApiProperty({
    description: 'Tìm kiếm theo tên hoặc mã giảng viên',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  search?: string;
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

  @ApiProperty({ enum: KyHoc, description: 'Kỳ học', required: true })
  @IsNotEmpty()
  @IsEnum(KyHoc)
  semester: KyHoc;
}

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

  @ApiProperty({ enum: KyHoc, description: 'Kỳ học', required: true })
  @IsNotEmpty()
  @IsEnum(KyHoc)
  semester: KyHoc;

  @ApiProperty({
    description: 'ID khoa/phòng ban',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string;
}

export class UpdateVisitingLecturerDto {
  @ApiProperty({
    description: 'Họ và tên',
    example: 'Nguyễn Văn A',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  @IsNotEmpty()
  fullName?: string;

  @ApiProperty({
    description: 'Mã nhân viên trong học viện',
    example: 'HV001',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  academyCode?: string;

  @ApiProperty({
    description: 'Giới tính',
    enum: Gender,
    example: Gender.MALE,
    required: false,
  })
  @IsOptional()
  @IsEnum(Gender)
  gender?: Gender;

  @ApiProperty({
    description: 'Ngày sinh',
    example: '1990-01-01',
    required: false,
  })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  dateOfBirth?: Date;

  @ApiProperty({
    description: 'Số điện thoại',
    example: '0123456789',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  phone?: string;

  @ApiProperty({
    description: 'Email',
    example: 'nguyenvana@example.com',
    required: false,
  })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiProperty({
    description: 'Nơi công tác',
    example: 'Trường Đại học ABC',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  workPlace?: string;

  @ApiProperty({
    description: 'Căn cước công dân',
    example: '123456789012',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  citizenId?: string;

  @ApiProperty({
    description: 'Ngày cấp CCCD',
    example: '2020-01-01',
    required: false,
  })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  citizenIdIssueDate?: Date;

  @ApiProperty({
    description: 'Nơi cấp CCCD',
    example: 'Công an quận 1, TP.HCM',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  citizenIdIssuePlace?: string;

  @ApiProperty({
    description: 'Tệp hình ảnh CCCD trước',
    required: false,
    type: FileUploadResponseDto,
  })
  @IsOptional()
  @Type(() => FileUploadResponseDto)
  citizenIdFront?: FileUploadResponseDto;

  @ApiProperty({
    description: 'Tệp hình ảnh CCCD sau',
    required: false,
    type: FileUploadResponseDto,
  })
  @IsOptional()
  @Type(() => FileUploadResponseDto)
  citizenIdBack?: FileUploadResponseDto;

  @ApiProperty({
    description: 'Địa chỉ trên CCCD',
    example: '123 Đường ABC, Quận 1, TP.HCM',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  citizenIdAddress?: string;

  @ApiProperty({
    description: 'Địa chỉ hiện tại',
    example: '456 Đường XYZ, Quận 2, TP.HCM',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  currentAddress?: string;

  @ApiProperty({
    description: 'Thuộc quân đội',
    example: false,
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  isMilitary?: boolean;

  @ApiProperty({
    description: 'Đã nghỉ hưu',
    example: false,
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  isRetired?: boolean;

  @ApiProperty({
    description: 'Tình trạng giảng dạy',
    example: true,
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  areTeaching?: boolean;

  @ApiProperty({
    description: 'Hệ số lương',
    example: 2.5,
    required: false,
  })
  @IsOptional()
  @IsNumber()
  salaryCoefficient?: number;

  @ApiProperty({
    description: 'Lương',
    example: 5000000,
    required: false,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  salary?: number;

  @ApiProperty({
    description: 'Chức vụ',
    example: 'Giảng viên mời',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  position?: string;

  @ApiProperty({
    description: 'Số tài khoản',
    example: '1234567890',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  bankAccount?: string;

  @ApiProperty({
    description: 'Tên ngân hàng',
    example: 'Vietcombank',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  bankName?: string;

  @ApiProperty({
    description: 'Chi nhánh ngân hàng',
    example: 'Chi nhánh TP.HCM',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  bankBranch?: string;

  @ApiProperty({
    description: 'Mã số thuế',
    example: '1234567890',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  taxCode?: string;

  @ApiProperty({
    description: 'Tệp lí lịch cá nhân',
    example: '123456789012',
    required: false,
  })
  @IsOptional()
  @Type(() => FileUploadResponseDto)
  profileFile?: FileUploadResponseDto;

  @ApiProperty({
    description: 'Bằng cấp cao nhất',
    required: false,
    type: FileUploadResponseDto,
  })
  @IsOptional()
  @Type(() => FileUploadResponseDto)
  highestDegree?: FileUploadResponseDto;

  @ApiProperty({
    description: 'Mã QR code chuyển khoản ngân hàng',
    required: false,
    type: FileUploadResponseDto,
  })
  @IsOptional()
  @Type(() => FileUploadResponseDto)
  qrCode?: FileUploadResponseDto;

  @ApiProperty({
    description: 'Đào tạo duyệt',
    example: false,
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  trainingApproved?: boolean;

  @ApiProperty({
    description: 'Khoa duyệt',
    example: false,
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  facultyApproved?: boolean;

  @ApiProperty({
    description: 'Học viện duyệt',
    example: false,
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  academyApproved?: boolean;

  @ApiProperty({
    description: 'Ghi chú',
    example: 'Giảng viên mời có kinh nghiệm tốt',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  notes?: string;

  @ApiProperty({
    description: 'ID phần trăm miễn giảm',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  exemptionPercentageId?: string;

  @ApiProperty({
    description: 'ID bộ môn (bắt buộc nếu thuộc khoa)',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: false,
  })
  @IsNotEmpty()
  @IsUUID()
  subjectId?: string;

  @ApiProperty({
    description: 'ID học hàm/học vị',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  academicCredentialId?: string;

  @ApiProperty({
    description: 'ID phòng ban/khoa',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string;

  @ApiProperty({
    description: 'ID hạng chứ danh nghề nghiệp để lọc',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: true,
  })
  @IsNotEmpty()
  @IsUUID()
  professionalRankId: string;
}

export class QueryVisitingLecturerDto {
  @ApiProperty({
    description: 'Số trang',
    example: 1,
    required: false,
    minimum: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiProperty({
    description: 'Số lượng bản ghi trên một trang',
    example: 10,
    required: false,
    minimum: 1,
    maximum: 100,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  limit?: number = 24;

  @ApiProperty({
    description: 'Từ khóa tìm kiếm (tìm trong họ tên, mã giảng viên mời)',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  search?: string;

  @ApiProperty({
    description: 'ID phòng ban/khoa để lọc',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string;

  @ApiProperty({
    description: 'ID bộ môn để lọc',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  subjectId?: string;

  @ApiProperty({
    description: 'ID học hàm/học vị để lọc',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  academicCredentialId?: string;

  @ApiProperty({
    description: 'Giới tính để lọc',
    enum: Gender,
    required: false,
  })
  @IsOptional()
  @IsEnum(Gender)
  gender?: Gender;

  @ApiProperty({
    description: 'Tình trạng giảng dạy để lọc',
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  @Transform(({ obj, key }) => {
    const val = obj[key];
    if (val === 'true' || val === '1' || val === 'yes') return true;
    if (val === 'false' || val === '0' || val === 'no') return false;
    return val;
  })
  areTeaching?: boolean;

  @ApiProperty({
    description: 'Đào tạo duyệt để lọc',
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  @Transform(({ obj, key }) => {
    const val = obj[key];
    if (val === 'true' || val === '1' || val === 'yes') return true;
    if (val === 'false' || val === '0' || val === 'no') return false;
    return val;
  })
  trainingApproved?: boolean;

  @ApiProperty({
    description: 'Khoa duyệt để lọc',
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  @Transform(({ obj, key }) => {
    const val = obj[key];
    if (val === 'true' || val === '1' || val === 'yes') return true;
    if (val === 'false' || val === '0' || val === 'no') return false;
    return val;
  })
  facultyApproved?: boolean;

  @ApiProperty({
    description: 'Học viện duyệt để lọc',
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  @Transform(({ obj, key }) => {
    const val = obj[key];
    if (val === 'true' || val === '1' || val === 'yes') return true;
    if (val === 'false' || val === '0' || val === 'no') return false;
    return val;
  })
  academyApproved?: boolean;

  @ApiProperty({
    description: 'Bao gồm các bản ghi đã xóa mềm',
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  @Transform(({ obj, key }) => {
    const val = obj[key];
    if (val === 'true' || val === '1' || val === 'yes') return true;
    if (val === 'false' || val === '0' || val === 'no') return false;
    return val;
  })
  includeDeleted?: boolean = false;

  @ApiProperty({
    description: 'Tên lớp học phần trong Standard để suy ra giảng viên mời',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  standardClassName?: string;

  @ApiProperty({
    description: 'Danh sách ID giảng viên mời',
    example: ['123e4567-e89b-12d3-a456-426614174000'],
    required: false,
    type: [String],
  })
  @IsArray()
  @IsUUID('4', { each: true })
  @IsOptional()
  @Type(() => String)
  @Transform(({ value }) => (Array.isArray(value) ? value : [value]))
  visitingLecturerIds?: string[];
}

export class QueryVisitingLecturerDeletedDto {
  @ApiProperty({
    description: 'Số trang',
    example: 1,
    required: false,
    minimum: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiProperty({
    description: 'Số lượng bản ghi trên một trang',
    example: 10,
    required: false,
    minimum: 1,
    maximum: 100,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  limit?: number = 24;

  @ApiProperty({
    description: 'Từ khóa tìm kiếm (tìm trong họ tên, mã giảng viên mời)',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  search?: string;

  @ApiProperty({
    description: 'ID phòng ban/khoa để lọc',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string;

  @ApiProperty({
    description: 'ID bộ môn để lọc',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  subjectId?: string;

  @ApiProperty({
    description: 'ID học hàm/học vị để lọc',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  academicCredentialId?: string;

  @ApiProperty({
    description: 'Giới tính để lọc',
    enum: Gender,
    required: false,
  })
  @IsOptional()
  @IsEnum(Gender)
  gender?: Gender;

  @ApiProperty({
    description: 'Tình trạng giảng dạy để lọc',
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  @Transform(({ obj, key }) => {
    const val = obj[key];
    if (val === 'true' || val === '1' || val === 'yes') return true;
    if (val === 'false' || val === '0' || val === 'no') return false;
    return val;
  })
  areTeaching?: boolean;

  @ApiProperty({
    description: 'Đào tạo duyệt để lọc',
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  @Transform(({ obj, key }) => {
    const val = obj[key];
    if (val === 'true' || val === '1' || val === 'yes') return true;
    if (val === 'false' || val === '0' || val === 'no') return false;
    return val;
  })
  trainingApproved?: boolean;

  @ApiProperty({
    description: 'Khoa duyệt để lọc',
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  @Transform(({ obj, key }) => {
    const val = obj[key];
    if (val === 'true' || val === '1' || val === 'yes') return true;
    if (val === 'false' || val === '0' || val === 'no') return false;
    return val;
  })
  facultyApproved?: boolean;

  @ApiProperty({
    description: 'Học viện duyệt để lọc',
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  @Transform(({ obj, key }) => {
    const val = obj[key];
    if (val === 'true' || val === '1' || val === 'yes') return true;
    if (val === 'false' || val === '0' || val === 'no') return false;
    return val;
  })
  academyApproved?: boolean;
}

export class PreviewVisitingLecturerCodeDto {
  @ApiProperty({
    description: 'ID phòng ban/khoa',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsUUID()
  facultyDepartmentId: string;
}

export class VisitingLecturerParamDto {
  @ApiProperty({
    description: 'ID của giảng viên mời',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsUUID()
  id: string;
}

export class ApprovalActionVisitingLecturerDto {
  @ApiProperty({
    description: 'Ghi chú khi duyệt hoặc bỏ duyệt',
    example: 'Hồ sơ đã đầy đủ và phù hợp',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  notes?: string;
}

export class RejectionActionVisitingLecturerDto {
  @ApiProperty({
    description: 'Lý do bỏ duyệt (bắt buộc)',
    example: 'Thiếu bằng cấp chứng minh trình độ chuyên môn',
  })
  @Trim()
  @IsString()
  @IsNotEmpty()
  notes: string;
}

export class ExportVisitingLecturerAppendixDto {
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
    enum: KyHoc,
    required: true,
  })
  @IsNotEmpty()
  @IsEnum(KyHoc)
  semester: KyHoc;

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

export class QuerySupportingAppendixExportDto {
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
    required: false,
  })
  @IsOptional()
  @IsUUID()
  academicYearId?: string;

  @ApiProperty({
    description: 'ID hệ đào tạo để lọc',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  educationalSystemId?: string;

  @ApiProperty({
    description: 'Kỳ học để lọc',
    enum: KyHoc,
    required: false,
  })
  @IsOptional()
  @IsEnum(KyHoc)
  semester?: KyHoc;
}

/**
 * DTO cho API thống kê giảng viên mời
 */
export class QueryVisitingLecturerStatisticsDto {
  @ApiProperty({
    description: 'Loại thống kê',
    enum: VisitingLecturerStatisticsType,
    required: true,
  })
  @IsEnum(VisitingLecturerStatisticsType)
  @IsNotEmpty()
  type: VisitingLecturerStatisticsType;

  @ApiProperty({
    description: 'ID năm học (bắt buộc)',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: true,
  })
  @IsUUID()
  @IsNotEmpty()
  academicYearId: string;

  @ApiPropertyOptional({
    description: 'Kỳ học để lọc (cho thống kê standards)',
    enum: KyHoc,
  })
  @IsOptional()
  @IsEnum(KyHoc)
  semester?: KyHoc;

  @ApiPropertyOptional({
    description: 'Đợt đồ án (cho thống kê projects)',
    example: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  projectBatch?: number;

  @ApiPropertyOptional({
    description: 'ID hệ đào tạo để lọc',
    example: '123e4567-e89b-12d3-a456-426614174001',
  })
  @IsOptional()
  @IsUUID()
  educationalSystemId?: string;

  @ApiPropertyOptional({
    description: 'ID khoa/phòng ban để lọc',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string;

  @ApiPropertyOptional({
    description: 'ID giảng viên mời để lọc chi tiết',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsOptional()
  @IsUUID()
  visitingLecturerId?: string;

  @ApiPropertyOptional({
    description: 'Lọc giảng viên thuộc quân đội',
    example: false,
  })
  @IsOptional()
  @IsBoolean()
  @Transform(({ obj, key }) => {
    const val = obj[key];
    if (val === 'true' || val === '1' || val === 'yes') return true;
    if (val === 'false' || val === '0' || val === 'no') return false;
    return val;
  })
  isMilitary?: boolean;

  @ApiPropertyOptional({
    description: 'Lọc giảng viên đã nghỉ hưu',
    example: false,
  })
  @IsOptional()
  @IsBoolean()
  @Transform(({ obj, key }) => {
    const val = obj[key];
    if (val === 'true' || val === '1' || val === 'yes') return true;
    if (val === 'false' || val === '0' || val === 'no') return false;
    return val;
  })
  isRetired?: boolean;

  @ApiPropertyOptional({
    description: 'Bao gồm số hợp đồng',
    example: false,
  })
  @IsOptional()
  @IsBoolean()
  @Transform(({ obj, key }) => {
    const val = obj[key];
    if (val === 'true' || val === '1' || val === 'yes') return true;
    if (val === 'false' || val === '0' || val === 'no') return false;
    return val;
  })
  withContractNumber?: boolean;
}
