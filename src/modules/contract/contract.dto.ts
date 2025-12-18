import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Min,
} from 'class-validator';
import { KyHoc } from 'src/shared/enums/semester.enum';
import { Trim } from 'src/shared/decorators/string-trim.decorator';

export class PreviewContractNumberDto {
  @ApiProperty({
    description: 'Số hợp đồng bắt đầu',
    example: 1,
    required: true,
  })
  @IsNotEmpty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  startNumber!: number;

  @ApiProperty({
    description: 'Ký tự đầu',
    example: 'A',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  @Length(0, 50)
  firstCharacter?: string;

  @ApiProperty({
    description: 'Ký tự cuối',
    example: 'Z',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  @Length(0, 50)
  lastCharacter?: string;

  @ApiProperty({
    description: 'ID năm học',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: true,
  })
  @IsNotEmpty()
  @IsUUID()
  academicYearId!: string;

  @ApiProperty({
    description: 'Kỳ học',
    enum: KyHoc,
    required: true,
  })
  @IsNotEmpty()
  semester!: KyHoc;

  @ApiProperty({
    description: 'Danh sách ID hệ đào tạo',
    example: ['123e4567-e89b-12d3-a456-426614174000'],
    required: false,
    type: [String],
  })
  @IsArray()
  @IsUUID('4', { each: true })
  @IsOptional()
  @Type(() => String)
  @Transform(({ value }) => (Array.isArray(value) ? value : [value]))
  educationalSystemIds?: string[];

  @ApiProperty({
    description: 'Danh sách ID khoa',
    example: ['123e4567-e89b-12d3-a456-426614174000'],
    required: false,
    type: [String],
  })
  @IsArray()
  @IsOptional()
  @Type(() => String)
  @IsUUID('4', { each: true })
  @Transform(({ value }) => (Array.isArray(value) ? value : [value]))
  facultyDepartmentIds?: string[];
}

export class CreateContractNumberDto {
  @ApiProperty({
    description: 'Số hợp đồng bắt đầu',
    example: 1,
    required: true,
  })
  @IsNotEmpty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  startNumber!: number;

  @ApiProperty({
    description: 'Ký tự đầu',
    example: 'A',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  @Length(0, 50)
  firstCharacter?: string;

  @ApiProperty({
    description: 'Ký tự cuối',
    example: 'Z',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  @Length(0, 50)
  lastCharacter?: string;

  @ApiProperty({
    description: 'ID năm học',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: true,
  })
  @IsNotEmpty()
  @IsUUID()
  academicYearId!: string;

  @ApiProperty({
    description: 'Kỳ học',
    enum: KyHoc,
    required: true,
  })
  @IsNotEmpty()
  semester!: KyHoc;

  @ApiProperty({
    description: 'Danh sách ID hệ đào tạo',
    example: ['123e4567-e89b-12d3-a456-426614174000'],
    required: false,
    type: [String],
  })
  @IsOptional()
  @IsUUID('4', { each: true })
  educationalSystemIds?: string[];

  @ApiProperty({
    description: 'Danh sách ID khoa',
    example: ['123e4567-e89b-12d3-a456-426614174000'],
    required: false,
    type: [String],
  })
  @IsOptional()
  @IsUUID('4', { each: true })
  facultyDepartmentIds?: string[];
}

export class LecturerContractInfoDto {
  @ApiProperty({
    description: 'Mã giảng viên',
    example: 'GVM001',
  })
  lecturerCode: string;

  @ApiProperty({
    description: 'Tên giảng viên',
    example: 'Nguyễn Văn A',
  })
  lecturerName: string;

  @ApiProperty({
    description: 'Số hợp đồng hiện tại',
    example: 1,
    required: false,
  })
  currentContractNumber?: number;

  @ApiProperty({
    description: 'Số thanh lý hiện tại',
    example: 1,
    required: false,
  })
  currentLiquidationNumber?: number;

  @ApiProperty({
    description: 'Số hợp đồng hiện tại có format (với ký tự đầu/cuối)',
    example: 'K001B',
    required: false,
  })
  currentContractNumberFormatted?: string;

  @ApiProperty({
    description: 'Số thanh lý hiện tại có format (với ký tự đầu/cuối)',
    example: 'K001B',
    required: false,
  })
  currentLiquidationNumberFormatted?: string;

  @ApiProperty({
    description: 'Số hợp đồng preview (sẽ tạo mới)',
    example: 1,
  })
  previewContractNumber: number;

  @ApiProperty({
    description: 'Số thanh lý preview (sẽ tạo mới)',
    example: 1,
  })
  previewLiquidationNumber: number;

  @ApiProperty({
    description: 'Số hợp đồng preview có format (với ký tự đầu/cuối)',
    example: 'K001B',
  })
  previewContractNumberFormatted: string;

  @ApiProperty({
    description: 'Số thanh lý preview có format (với ký tự đầu/cuối)',
    example: 'K001B',
  })
  previewLiquidationNumberFormatted: string;
}

export class ContractNumberPreviewResponseDto {
  @ApiProperty({
    description: 'Mã khoa',
    example: 'CNTT',
  })
  facultyDepartmentCode: string;

  @ApiProperty({
    description: 'Tên khoa',
    example: 'Khoa Công nghệ thông tin',
  })
  facultyDepartmentName: string;

  @ApiProperty({
    description: 'Trình độ đào tạo',
    example: 'Đại học',
  })
  educationLevels: string;

  @ApiProperty({
    description: 'Học phí',
    example: 'Miễn phí',
  })
  tuitions: string;

  @ApiProperty({
    description: 'Danh sách giảng viên trong nhóm',
    type: [LecturerContractInfoDto],
  })
  lecturers: LecturerContractInfoDto[];
}

export class UploadContractFormDto {
  @ApiProperty({
    description: 'ID hệ đào tạo',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: true,
  })
  @IsNotEmpty()
  @IsUUID()
  educationSystemId!: string;
}
