import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsDate,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  ValidateNested,
} from 'class-validator';
import { IsBooleanCustom } from 'src/shared/decorators/is-boolean-custom.decorator';
import { Trim } from 'src/shared/decorators/string-trim.decorator';
import { PaginationDto } from 'src/shared/dto/PaginationDto';
import { TeachingRole } from 'src/shared/enums/teaching-assignment.enum';

export class ProjectTeachingAssignmentDto {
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
  lecturerName!: string;

  @ApiProperty({ description: 'Cơ quan/đơn vị công tác' })
  @IsNotEmpty()
  @Trim()
  @IsString()
  workUnit!: string;

  @ApiProperty({ description: 'Đợt đồ án' })
  @IsUUID()
  @IsNotEmpty()
  projectBatchId!: string;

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

  @ApiPropertyOptional({ description: 'Danh sách phân công giảng viên', type: [ProjectTeachingAssignmentDto] })
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => ProjectTeachingAssignmentDto)
  teachingAssignments?: ProjectTeachingAssignmentDto[];
}

export class BatchUpdateProjectNotesItemDto {
  @ApiProperty({ description: 'ID đồ án' })
  @IsUUID()
  id!: string;

  @ApiProperty({ description: 'Ghi chú', required: false })
  @IsOptional()
  @Trim()
  @IsString()
  notes?: string;
}

export class BatchUpdateProjectNotesDto {
  @ApiProperty({ description: 'Danh sách ghi chú cần cập nhật', type: [BatchUpdateProjectNotesItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique((item: BatchUpdateProjectNotesItemDto) => item.id, {
    message: 'Danh sách đồ án không được trùng ID',
  })
  @ValidateNested({ each: true })
  @Type(() => BatchUpdateProjectNotesItemDto)
  data!: BatchUpdateProjectNotesItemDto[];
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
  @IsUUID()
  projectBatchId?: string;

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
  @IsUUID()
  projectBatchId?: string;

  @ApiPropertyOptional({ description: 'ID khoa/phòng ban' })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string;

  @ApiPropertyOptional({ description: 'Trạng thái ban hành' })
  @IsOptional()
  @IsBooleanCustom()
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

  @ApiProperty({ description: 'ID đợt đồ án' })
  @IsUUID()
  @IsNotEmpty()
  projectBatchId!: string;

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

export class UpdateProjectsItemDto {
  @ApiProperty({ description: 'ID đồ án' })
  @IsUUID()
  @IsNotEmpty()
  @Trim()
  @IsString()
  id!: string;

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
  lecturerName!: string;

  @ApiProperty({ description: 'Cơ quan/đơn vị công tác' })
  @IsNotEmpty()
  @Trim()
  @IsString()
  workUnit!: string;

  @ApiProperty({ description: 'Đợt đồ án' })
  @IsUUID()
  @IsNotEmpty()
  projectBatchId!: string;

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

  @ApiProperty({ description: 'ID khoa/phòng ban' })
  @IsNotEmpty()
  @IsUUID()
  facultyDepartmentId!: string;
}

export class UpdateProjectsDto {
  @ApiProperty({
    description: 'Danh sách đồ án cần cập nhật',
    type: [UpdateProjectsItemDto],
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique((item: UpdateProjectsItemDto) => item.id, {
    message: 'Danh sách bản ghi không được trùng ID',
  })
  @ValidateNested({ each: true })
  @Type(() => UpdateProjectsItemDto)
  data!: UpdateProjectsItemDto[];
}

export class UpdateProjectsInfoLecturersItemDto {
  @ApiProperty({ description: 'ID đồ án' })
  @IsUUID()
  @IsNotEmpty()
  @Trim()
  @IsString()
  id!: string;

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

  @ApiProperty({ description: 'Đợt đồ án' })
  @IsUUID()
  @IsNotEmpty()
  projectBatchId!: string;

  @ApiProperty({ description: 'ID hệ đào tạo' })
  @IsUUID()
  @IsNotEmpty()
  educationalSystemId!: string;

  @ApiProperty({ description: 'ID khoa/phòng ban' })
  @IsNotEmpty()
  @IsUUID()
  facultyDepartmentId!: string;

  @ApiPropertyOptional({ description: 'Danh sách phân công giảng viên', type: [ProjectTeachingAssignmentDto] })
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => ProjectTeachingAssignmentDto)
  teachingAssignments?: ProjectTeachingAssignmentDto[];
}

export class UpdateProjectsInfoLecturersDto {
  @ApiProperty({
    description: 'Danh sách đồ án cần cập nhật',
    type: [UpdateProjectsInfoLecturersItemDto],
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique((item: UpdateProjectsInfoLecturersItemDto) => item.id, {
    message: 'Danh sách bản ghi không được trùng ID',
  })
  @ValidateNested({ each: true })
  @Type(() => UpdateProjectsInfoLecturersItemDto)
  data!: UpdateProjectsInfoLecturersItemDto[];
}

export class DeleteProjectsDto {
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

export class QueryProjectStatsWithPaginationDto extends PaginationDto {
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
  @IsUUID()
  projectBatchId?: string;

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
  @IsUUID()
  projectBatchId!: string;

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
  @IsUUID()
  projectBatchId?: string;

  @ApiPropertyOptional({ description: 'ID hệ đào tạo' })
  @IsOptional()
  @IsUUID()
  educationalSystemId?: string;
}
