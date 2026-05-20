import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  ValidateNested,
} from 'class-validator';
import { IsBooleanCustom } from 'src/shared/decorators/is-boolean-custom.decorator';
import { Trim } from 'src/shared/decorators/string-trim.decorator';
import { PaginationDto } from 'src/shared/dto/PaginationDto';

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

export class BatchUpdateRequestToChangeLecturerInfoInStandardItemDto {
  @ApiProperty({
    description: 'ID',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsUUID()
  @IsNotEmpty()
  id: string;

  @ApiProperty({
    description: 'Tên giảng viên mới',
    example: 'TS. Nguyễn Văn A',
  })
  @Trim()
  @IsString()
  @IsNotEmpty()
  newLecturerName: string;
}

export class BatchUpdateRequestToChangeLecturerInfoInStandardDto {
  @ApiProperty({
    description: 'Danh sách yêu cầu cần cập nhật',
    type: [BatchUpdateRequestToChangeLecturerInfoInStandardItemDto],
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique((item: BatchUpdateRequestToChangeLecturerInfoInStandardItemDto) => item.id, {
    message: 'Danh sách yêu cầu cập nhật không được trùng ID',
  })
  @ValidateNested({ each: true })
  @Type(() => BatchUpdateRequestToChangeLecturerInfoInStandardItemDto)
  data: BatchUpdateRequestToChangeLecturerInfoInStandardItemDto[];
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
    description: 'ID học kỳ',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  @IsNotEmpty()
  semesterId?: string;

  @ApiProperty({
    description: 'Trạng thái ban hành để lọc',
    required: false,
  })
  @IsOptional()
  @IsBooleanCustom()
  isPublished?: boolean;
}

export class BatchRequestToChangeLecturerInfoInStandardDto {
  @ApiProperty({
    description: 'Danh sách ID',
    type: [String],
    example: ['550e8400-e29b-41d4-a716-446655440000', '550e8400-e29b-41d4-a716-446655440001'],
  })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique({
    message: 'Danh sách ID không được trùng lặp',
  })
  @IsUUID('4', { each: true })
  ids: string[];
}
