import { PaginationDto } from 'src/shared/dto/PaginationDto';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, IsUUID } from 'class-validator';
import { Trim } from 'src/shared/decorators/string-trim.decorator';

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

  @ApiPropertyOptional({ description: 'Đợt đồ án' })
  @IsOptional()
  @IsUUID()
  projectBatchId?: string;

  @ApiPropertyOptional({ description: 'ID hệ đào tạo' })
  @IsOptional()
  @IsUUID()
  educationalSystemId?: string;
}
