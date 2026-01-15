import { ApiProperty, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
} from 'class-validator';
import { Trim } from 'src/shared/decorators/string-trim.decorator';

export class CreateClassroomDto {
  @ApiProperty({
    description: 'Tên phòng học',
  })
  @Trim()
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiProperty({
    description: 'Loại phòng học',
  })
  @Trim()
  @IsString()
  @IsNotEmpty()
  type: string;

  @ApiProperty({
    description: 'Mô tả phòng học',
    example: 'Phòng học có máy chiếu và điều hòa',
    required: false,
  })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiProperty({
    description: 'ID tòa nhà',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsUUID()
  @IsNotEmpty()
  buildingId: string;
}

export class UpdateClassroomDto extends PartialType(CreateClassroomDto) {}

export class QueryClassroomDto {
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
    description: 'Từ khóa tìm kiếm (tìm trong tên)',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  search?: string;

  @ApiProperty({
    description: 'ID tòa nhà để lọc',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  buildingId?: string;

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

export class QueryClassroomDeletedDto {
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
    description: 'Từ khóa tìm kiếm (tìm trong tên)',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  search?: string;

  @ApiProperty({
    description: 'ID tòa nhà để lọc',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  buildingId?: string;
}

export class ClassroomParamDto {
  @ApiProperty({
    description: 'ID của phòng học',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsUUID()
  id: string;
}

export class QueryClassroomAvailabilityDto {
  @ApiProperty({
    description: 'ID tòa nhà',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsUUID()
  @IsNotEmpty()
  buildingId: string;

  @ApiProperty({
    description: 'Ngày cần kiểm tra (YYYY-MM-DD)',
    example: '2024-01-15',
  })
  @IsDateString()
  @IsNotEmpty()
  date: string;

  @ApiProperty({
    description: 'Ca học cần kiểm tra (ví dụ: "1-3", "4-6")',
    example: '1-3',
  })
  @Trim()
  @IsString()
  @IsNotEmpty()
  timeSlot: string;
}

export class OccupancyDetailsDto {
  @ApiProperty({ description: 'Tiết học' })
  timeSlot: string;
  @ApiProperty({ description: 'Ngày bắt đầu' })
  startDate: Date;
  @ApiProperty({ description: 'Ngày kết thúc' })
  endDate: Date;
  @ApiProperty({ description: 'Thứ trong tuần' })
  dayOfWeek: number;
  @ApiProperty({ description: 'ID thời khóa biểu' })
  timetableId: string;
}

// Response DTOs
export class ClassroomAvailabilityResponseDto {
  @ApiProperty({ description: 'ID phòng học' })
  id: string;

  @ApiProperty({ description: 'Tên phòng học' })
  name: string;

  @ApiProperty({ description: 'Loại phòng học' })
  type: string;

  @ApiProperty({ description: 'Mô tả phòng học', required: false })
  description?: string;

  @ApiProperty({
    description: 'Trạng thái phòng (true: đang sử dụng, false: trống)',
  })
  isOccupied: boolean;

  @ApiProperty({
    description: 'Thông tin chi tiết nếu phòng đang được sử dụng',
    required: false,
  })
  @Type(() => OccupancyDetailsDto)
  occupancyDetails?: OccupancyDetailsDto[];
}

export class BuildingClassroomAvailabilityResponseDto {
  @ApiProperty({ description: 'Thông tin tòa nhà' })
  building: {
    id: string;
    name: string;
    description?: string;
  };

  @ApiProperty({ description: 'Ngày kiểm tra' })
  date: string;

  @ApiProperty({ description: 'Ca học kiểm tra', required: false })
  timeSlot?: string;

  @ApiProperty({
    description: 'Danh sách phòng học và trạng thái',
    type: [ClassroomAvailabilityResponseDto],
  })
  classrooms: ClassroomAvailabilityResponseDto[];

  @ApiProperty({ description: 'Thống kê' })
  summary: {
    total: number;
    occupied: number;
    available: number;
  };
}
