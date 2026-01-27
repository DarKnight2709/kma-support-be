import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDate,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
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

// ============ CONTRACT NUMBER DTOs ============

export class ExpectedProjectContractDto extends PaginationDto {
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
  @IsUUID()
  academicYearId!: string;

  @ApiPropertyOptional({ description: 'Đợt đồ án' })
  @Type(() => Number)
  @IsInt()
  projectBatch!: number;

  @ApiPropertyOptional({ description: 'ID hệ đào tạo' })
  @IsUUID()
  educationalSystemId!: string;
}

export class ProjectContractToApproveDto extends PaginationDto {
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
