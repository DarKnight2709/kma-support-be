import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { Trim } from 'src/shared/decorators/string-trim.decorator';
import { EntityStatus } from 'src/shared/enums/entity-status';
import { PaginationDto } from '../../shared/dto/PaginationDto';

export class AcademicYearDto {
  @ApiProperty({
    description: 'Mã năm học',
    example: '2023-2024',
  })
  @Trim()
  @IsString()
  @IsNotEmpty()
  yearCode: string;

  @ApiProperty({
    description: 'Trạng thái năm học',
    example: EntityStatus.OPEN,
  })
  @IsEnum(EntityStatus)
  @IsNotEmpty()
  status: EntityStatus;
}

export class AcademicYearQueryDto extends PaginationDto {
  @ApiProperty({
    description: 'Từ khóa tìm kiếm (tìm trong mã năm học)',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  search?: string;
}
