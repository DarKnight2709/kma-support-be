import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString } from 'class-validator';
import { Trim } from 'src/shared/decorators/string-trim.decorator';
import { PaginationDto } from 'src/shared/dto/PaginationDto';

export interface LecturerSearchResult {
  id: string;
  fullName: string;
  code: string;
  sourceType: 'USER' | 'VISITING_LECTURER';
  score: number;
  facultyDepartment: {
    id: string;
    code: string;
    name: string;
  } | null;
}

export class SearchLecturerDto extends PaginationDto {
  @ApiProperty({ description: 'Từ khóa tìm kiếm' })
  @Trim()
  @IsString()
  keywords: string;

  @ApiPropertyOptional({ description: 'Từ khóa tìm kiếm trong tập bản ghi của keywords', required: false })
  @Trim()
  @IsString()
  searchText?: string;
}
