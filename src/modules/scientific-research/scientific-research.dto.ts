import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  ValidateNested,
} from 'class-validator';
import { Trim } from 'src/shared/decorators/string-trim.decorator';
// import { ScientificResearchMember } from 'src/database/entities/scientific-research.entity';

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

  @ApiPropertyOptional({
    description:
      'Giá trị cho các trường động được định nghĩa trong loại nghiên cứu khoa học',
    type: Object,
    example: {
      publicationDate: '2024-01-01',
      journalName: 'Tạp chí Khoa học',
      impactFactor: 2.5,
    },
  })
  @IsOptional()
  @IsObject()
  dynamicFields?: Record<string, any>;
}

export class QueryScientificResearchDto {
  @ApiPropertyOptional({
    description: 'Từ khóa tìm kiếm (tìm trong tên)',
  })
  @IsOptional()
  @Trim()
  @IsString()
  search?: string;

  @ApiPropertyOptional({
    description: 'Lọc theo ID loại nghiên cứu khoa học',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  typeId: string;

  @ApiPropertyOptional({
    description: 'Lọc theo ID năm học',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsNotEmpty()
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
    description: 'Lọc theo ID tác giả chính',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsOptional()
  @IsUUID()
  mainAuthorId?: string;

  @ApiPropertyOptional({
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

export class UpdateScientificResearchDto {
  @ApiPropertyOptional({
    description: 'Tên nghiên cứu khoa học',
    example: 'Nghiên cứu về AI trong giáo dục',
  })
  @IsOptional()
  @Trim()
  @IsString()
  @IsNotEmpty()
  name?: string;

  @ApiPropertyOptional({
    description: 'ID loại nghiên cứu khoa học',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsOptional()
  @IsUUID()
  typeId?: string;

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
  @IsUUID(undefined, { each: true })
  @ArrayMinSize(1, { message: 'Danh sách năm học không được để trống' })
  academicYearIds: string[];

  @ApiPropertyOptional({
    description: 'ID khoa/phòng ban',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsOptional()
  @IsUUID()
  facultyDepartmentId?: string;

  @ApiPropertyOptional({
    description:
      'Giá trị cho các trường động được định nghĩa trong loại nghiên cứu khoa học',
    type: Object,
    example: {
      publicationDate: '2024-01-01',
      journalName: 'Tạp chí Khoa học',
      impactFactor: 2.5,
    },
  })
  @IsOptional()
  @IsObject()
  dynamicFields?: Record<string, any>;
}

export const StatsScientificRearchType = {
  TYPE: 'type',
  FACULTY_DEPARTMENT: 'facultyDepartment',
  USER: 'user',
} as const;

export type StatsScientificRearchType =
  (typeof StatsScientificRearchType)[keyof typeof StatsScientificRearchType];

export class GetStatsScientificResearchDto {
  @ApiProperty({
    description: 'Loại thống kê',
    example: StatsScientificRearchType.TYPE,
  })
  @IsEnum(StatsScientificRearchType)
  statsType: StatsScientificRearchType;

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
