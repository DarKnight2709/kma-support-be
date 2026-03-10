import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { FileUploadResponseDto } from 'src/modules/files/files.dto';
import { Trim } from 'src/shared/decorators/string-trim.decorator';
import { PaginationDto } from 'src/shared/dto/PaginationDto';

export class ScientificResearchMember {
  @ApiProperty({ description: 'Họ tên' })
  @Trim()
  @IsString()
  @IsNotEmpty()
  fullName: string;

  @ApiProperty({ description: 'Đơn vị công tác' })
  @Trim()
  @IsString()
  @IsNotEmpty()
  workUnit: string;
}

export class CreateScientificResearchDto {
  @ApiProperty({
    description: 'Tên nghiên cứu khoa học',
    example: 'Nghiên cứu về AI trong giáo dục',
  })
  @Trim()
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiProperty({
    description: 'ID loại nghiên cứu khoa học',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsUUID()
  @IsNotEmpty()
  typeId: string;

  @ApiPropertyOptional({
    description: 'Danh sách ID tác giả chính (chủ biên)',
    type: [String],
    example: ['123e4567-e89b-12d3-a456-426614174000'],
  })
  @IsOptional()
  @IsArray()
  @IsUUID(undefined, { each: true })
  mainAuthorIds?: string[];

  @ApiPropertyOptional({
    description: 'Danh sách tác giả chính ngoài học viện',
    type: [ScientificResearchMember],
    example: [{ fullName: 'Nguyễn Văn A', workUnit: 'Đại học ABC' }],
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ScientificResearchMember)
  externalMainAuthors?: ScientificResearchMember[];

  @ApiPropertyOptional({
    description: 'Danh sách ID thành viên (trong học viện)',
    type: [String],
    example: ['123e4567-e89b-12d3-a456-426614174000'],
  })
  @IsOptional()
  @IsArray()
  @IsUUID(undefined, { each: true })
  memberIds?: string[];

  @ApiPropertyOptional({
    description: 'Danh sách thành viên ngoài học viện',
    type: [ScientificResearchMember],
    example: [{ fullName: 'Trần Văn B', workUnit: 'Viện XYZ' }],
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ScientificResearchMember)
  externalMembers?: ScientificResearchMember[];

  @ApiProperty({
    description: 'Danh sách ID năm học',
    type: [String],
    example: ['123e4567-e89b-12d3-a456-426614174000'],
  })
  @IsNotEmpty()
  @IsArray()
  @ArrayMinSize(1, { message: 'Danh sách năm học không được để trống' })
  @IsUUID(undefined, { each: true })
  academicYearIds: string[];

  @ApiPropertyOptional({
    description: 'ID khoa/phòng ban',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string;

  /**
   * Giá trị của các trường động.
   * Được xác minh so với fieldDefinitions của loại nghiên cứu khoa học tại lớp dịch vụ.
   */
  @ApiPropertyOptional({
    description: 'Giá trị cho các trường động được định nghĩa trong loại nghiên cứu khoa học',
    type: Object,
    example: {
      key: 'value',
    },
  })
  @IsOptional()
  @IsObject()
  fieldValues?: Record<string, unknown>;

  @ApiProperty({
    description: 'Danh sách tệp đính kèm',
    required: false,
    type: [FileUploadResponseDto],
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => FileUploadResponseDto)
  files: FileUploadResponseDto[] = [];
}

export class UpdateScientificResearchDto extends CreateScientificResearchDto {}

export class QueryScientificResearchDto extends PaginationDto {
  @ApiPropertyOptional({
    description: 'Từ khóa tìm kiếm (tìm trong tên)',
  })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(255)
  search?: string;

  @ApiPropertyOptional({
    description: 'Lọc theo ID loại nghiên cứu khoa học',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsOptional()
  @IsUUID()
  typeId?: string;

  @ApiPropertyOptional({
    description: 'Lọc theo ID năm học',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsOptional()
  @IsUUID()
  academicYearId?: string;

  @ApiPropertyOptional({
    description: 'Lọc theo ID khoa/phòng ban',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string;

  @ApiPropertyOptional({
    description: 'Lọc theo ID thành viên',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsOptional()
  @IsUUID()
  memberId?: string;
}

export const StatsScientificResearchType = {
  TYPE: 'type',
  FACULTY_DEPARTMENT: 'facultyDepartment',
  USER: 'user',
} as const;

export type StatsScientificResearchType =
  (typeof StatsScientificResearchType)[keyof typeof StatsScientificResearchType];

export class GetStatsScientificResearchDto {
  @ApiProperty({
    description: 'Loại thống kê',
    example: StatsScientificResearchType.TYPE,
  })
  @IsEnum(StatsScientificResearchType)
  statsType: StatsScientificResearchType;

  @ApiPropertyOptional({
    description: 'ID năm học',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsOptional()
  @IsUUID()
  academicYearId?: string;

  @ApiPropertyOptional({
    description: 'ID khoa/phòng ban',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string;

  @ApiPropertyOptional({
    description: 'Từ khóa tìm kiếm',
    example: 'Nghiên cứu về AI',
  })
  @IsOptional()
  @Trim()
  @IsString()
  search?: string;

  @ApiPropertyOptional({
    description: 'ID loại nghiên cứu khoa học',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsOptional()
  @IsUUID()
  typeId?: string;

  @ApiPropertyOptional({
    description: 'ID người dùng (để lấy thống kê chi tiết của một user)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsOptional()
  @IsUUID()
  userId?: string;
}
