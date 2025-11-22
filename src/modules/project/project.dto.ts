import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDate,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';
import { ProjectType } from 'src/database/entities/project.entity';

export class CreateProjectDto {
  @ApiProperty({ description: 'Tên sinh viên' })
  @IsNotEmpty()
  @IsString()
  studentName!: string;

  @ApiProperty({ description: 'Mã sinh viên' })
  @IsNotEmpty()
  @IsString()
  studentCode!: string;

  @ApiProperty({ description: 'Loại đồ án', enum: ProjectType })
  @IsEnum(ProjectType)
  @IsNotEmpty()
  projectType!: ProjectType;

  @ApiProperty({ description: 'Tên đề tài' })
  @IsNotEmpty()
  @IsString()
  topicName!: string;

  @ApiProperty({ description: 'Tên cán bộ/giảng viên hướng dẫn' })
  @IsNotEmpty()
  @IsString()
  instructorName!: string;

  @ApiProperty({ description: 'Cơ quan/đơn vị công tác' })
  @IsNotEmpty()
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

export class ProjectQueryDto {
  @ApiPropertyOptional({ description: 'Số trang', default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ description: 'Số lượng mỗi trang', default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit?: number = 20;

  @ApiPropertyOptional({ description: 'Tên sinh viên (tìm kiếm gần đúng)' })
  @IsOptional()
  @IsString()
  studentName?: string;

  @ApiPropertyOptional({ description: 'Mã sinh viên (tìm kiếm gần đúng)' })
  @IsOptional()
  @IsString()
  studentCode?: string;

  @ApiPropertyOptional({ description: 'Loại đồ án', enum: ProjectType })
  @IsOptional()
  @IsEnum(ProjectType)
  projectType?: ProjectType;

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

export class ProjectUploadDto {
  @ApiProperty({ description: 'Loại đồ án', enum: ProjectType })
  @IsEnum(ProjectType)
  @IsNotEmpty()
  projectType!: ProjectType;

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
  @IsString()
  notes?: string;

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

  @ApiPropertyOptional({ description: 'Loại đồ án', enum: ProjectType })
  @IsOptional()
  @IsEnum(ProjectType)
  projectType?: ProjectType;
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

  @ApiPropertyOptional({ description: 'Loại đồ án', enum: ProjectType })
  @IsOptional()
  @IsEnum(ProjectType)
  projectType?: ProjectType;

  @ApiProperty({ description: 'Dữ liệu cập nhật' })
  @IsNotEmpty()
  updateData!: {
    startDate?: Date;
    endDate?: Date;
    notes?: string;
    decisionNumber?: string;
  };
}
