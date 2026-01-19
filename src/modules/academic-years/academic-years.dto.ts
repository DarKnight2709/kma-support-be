import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, IsUUID } from 'class-validator';
import { Trim } from 'src/shared/decorators/string-trim.decorator';
import { PaginationDto } from '../../shared/dto/PaginationDto';

export class CreateAcademicYearDto {
  @ApiProperty({
    description: 'Mã năm học',
    example: '2023-2024',
  })
  @Trim()
  @IsString()
  @IsNotEmpty()
  yearCode: string;
}

export class UpdateAcademicYearDto extends CreateAcademicYearDto {}

export class QueryAcademicYearDto extends PaginationDto {
  @ApiProperty({
    description: 'Từ khóa tìm kiếm (tìm trong mã năm học)',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  search?: string;
}

export class AcademicYearParamDto {
  @ApiProperty({
    description: 'ID của năm học',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsUUID()
  id: string;
}
