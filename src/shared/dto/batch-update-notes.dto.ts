import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMinSize, ArrayUnique, IsArray, IsOptional, IsString, IsUUID, ValidateNested } from 'class-validator';
import { Trim } from '../decorators/string-trim.decorator';

export class BatchUpdateNotesItemDto {
  @ApiProperty({
    description: 'ID bản ghi cần cập nhật ghi chú',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsUUID()
  id: string;

  @ApiPropertyOptional({
    description: 'Ghi chú',
    example: 'Cần bổ sung thông tin',
  })
  @IsOptional()
  @Trim()
  @IsString()
  notes?: string;
}

export class BatchUpdateNotesDto {
  @ApiProperty({
    description: 'Danh sách bản ghi cần cập nhật ghi chú',
    type: [BatchUpdateNotesItemDto],
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique((item: BatchUpdateNotesItemDto) => item.id, {
    message: 'Danh sách bản ghi không được trùng ID',
  })
  @ValidateNested({ each: true })
  @Type(() => BatchUpdateNotesItemDto)
  data: BatchUpdateNotesItemDto[];
}
