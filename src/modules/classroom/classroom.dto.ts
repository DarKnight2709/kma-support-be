import { ApiProperty, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';
import { Trim } from 'src/shared/decorators/string-trim.decorator';
import { PaginationDto } from '../../shared/dto/PaginationDto';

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
  description: string;

  @ApiProperty({
    description: 'ID tòa nhà',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsUUID()
  @IsNotEmpty()
  buildingId: string;
}

export class UpdateClassroomDto extends PartialType(CreateClassroomDto) {}

export class QueryClassroomDto extends PaginationDto {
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
