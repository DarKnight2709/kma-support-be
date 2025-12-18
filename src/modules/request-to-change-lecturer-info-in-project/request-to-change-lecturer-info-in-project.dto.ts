import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { Trim } from 'src/shared/decorators/string-trim.decorator';

export class CreateRequestToChangeLecturerInfoInProjectItemDto {
  @ApiProperty({
    description: 'Tên giảng viên mới',
    example: 'TS. Nguyễn Văn A',
  })
  @Trim()
  @IsString()
  @IsNotEmpty()
  newLecturerName: string;

  @ApiProperty({
    description: 'ID đồ án cần thay đổi thông tin giảng viên',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsUUID()
  @IsNotEmpty()
  projectId: string;

  @ApiProperty({
    description: 'Ghi chú',
    example: 'Yêu cầu thay đổi do giảng viên cũ không thể tiếp tục hướng dẫn',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  notes?: string;
}

export class CreateRequestToChangeLecturerInfoInProjectDto {
  @ApiProperty({
    description: 'Danh sách yêu cầu thay đổi giảng viên',
    type: [CreateRequestToChangeLecturerInfoInProjectItemDto],
  })
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => CreateRequestToChangeLecturerInfoInProjectItemDto)
  data: CreateRequestToChangeLecturerInfoInProjectItemDto[];
}

export class UpdateRequestToChangeLecturerInfoInProjectDto {
  @ApiProperty({
    description: 'Tên giảng viên mới',
    example: 'TS. Nguyễn Văn A',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  @IsNotEmpty()
  newLecturerName?: string;

  @ApiProperty({
    description: 'ID đồ án cần thay đổi thông tin giảng viên',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  projectId?: string;

  @ApiProperty({
    description: 'Ghi chú',
    example: 'Yêu cầu thay đổi do giảng viên cũ không thể tiếp tục hướng dẫn',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  notes?: string;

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
    description: 'Văn phòng duyệt',
    example: false,
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  officeApproved?: boolean;

  @ApiProperty({
    description: 'Trạng thái ban hành',
    example: false,
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  isPublished?: boolean;
}

export class QueryRequestToChangeLecturerInfoInProjectDto {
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
  @Max(100)
  limit?: number = 24;

  @ApiProperty({
    description: 'Từ khóa tìm kiếm (tìm trong tên giảng viên mới)',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  search?: string;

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
    description: 'Văn phòng duyệt để lọc',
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
  officeApproved?: boolean;

  @ApiProperty({
    description: 'Trạng thái ban hành để lọc',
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
  isPublished?: boolean;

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
}

export class RequestToChangeLecturerInfoInProjectParamDto {
  @ApiProperty({
    description: 'ID của yêu cầu thay đổi thông tin giảng viên',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsUUID()
  id: string;
}

export class ApprovalActionRequestToChangeLecturerInfoInProjectDto {
  @ApiProperty({
    description: 'Ghi chú khi duyệt hoặc bỏ duyệt',
    example: 'Yêu cầu phù hợp và đầy đủ thông tin',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  notes?: string;
}

export class RejectionActionRequestToChangeLecturerInfoInProjectDto {
  @ApiProperty({
    description: 'Lý do bỏ duyệt (bắt buộc)',
    example: 'Thông tin giảng viên mới không đầy đủ',
  })
  @Trim()
  @IsString()
  @IsNotEmpty()
  notes: string;
}
