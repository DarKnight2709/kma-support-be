import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayNotEmpty, IsBoolean, IsNotEmpty, IsOptional, IsString, IsUUID, ValidateNested } from 'class-validator';
import { Trim } from 'src/shared/decorators/string-trim.decorator';
import { PaginationDto } from '../../shared/dto/PaginationDto';
import { IsBooleanCustom } from '../../shared/decorators/is-boolean-custom.decorator';

export class CreateRequestToChangeLecturerInfoInStandardItemDto {
  @ApiProperty({
    description: 'Tên giảng viên mới',
    example: 'TS. Nguyễn Văn A',
  })
  @Trim()
  @IsString()
  @IsNotEmpty()
  newLecturerName: string;

  @ApiProperty({
    description: 'ID quy chuẩn cần thay đổi thông tin giảng viên',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsUUID()
  @IsNotEmpty()
  standardId: string;

  @ApiProperty({
    description: 'Ghi chú',
    example: 'Yêu cầu thay đổi do giảng viên cũ không thể tiếp tục giảng dạy',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  notes?: string;
}

export class CreateRequestToChangeLecturerInfoInStandardDto {
  @ApiProperty({
    description: 'Danh sách yêu cầu thay đổi giảng viên',
    type: [CreateRequestToChangeLecturerInfoInStandardItemDto],
  })
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => CreateRequestToChangeLecturerInfoInStandardItemDto)
  data: CreateRequestToChangeLecturerInfoInStandardItemDto[];
}

export class UpdateRequestToChangeLecturerInfoInStandardDto {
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
    description: 'ID quy chuẩn cần thay đổi thông tin giảng viên',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  standardId?: string;

  @ApiProperty({
    description: 'Ghi chú',
    example: 'Yêu cầu thay đổi do giảng viên cũ không thể tiếp tục giảng dạy',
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
    description: 'Bộ giáo dục duyệt',
    example: false,
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  educationApproved?: boolean;

  @ApiProperty({
    description: 'Trạng thái ban hành',
    example: false,
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  isPublished?: boolean;
}

export class QueryRequestToChangeLecturerInfoInStandardDto extends PaginationDto {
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
  @IsBooleanCustom()
  trainingApproved?: boolean;

  @ApiProperty({
    description: 'Khoa duyệt để lọc',
    required: false,
  })
  @IsOptional()
  @IsBooleanCustom()
  facultyApproved?: boolean;

  @ApiProperty({
    description: 'Bộ giáo dục duyệt để lọc',
    required: false,
  })
  @IsOptional()
  @IsBooleanCustom()
  educationApproved?: boolean;

  @ApiProperty({
    description: 'Trạng thái ban hành để lọc',
    required: false,
  })
  @IsOptional()
  @IsBooleanCustom()
  isPublished?: boolean;
}
