import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsOptional, IsString, IsUUID, ValidateNested } from 'class-validator';
import { IsBooleanCustom } from '../decorators/is-boolean-custom.decorator';

export class BatchApprovalActionDto {
  @ApiProperty({
    description: 'Danh sách quy chuẩn cần duyệt',
    example: [
      {
        id: '123e4567-e89b-12d3-a456-426614174000',
        notes: 'Đã kiểm tra và phù hợp',
        facultyApproved: false,
        trainingApproved: false,
        officeApproved: false,
      },
      {
        id: '123e4567-e89b-12d3-a456-426614174001',
        notes: 'Đã kiểm tra và phù hợp',
        facultyApproved: true,
        trainingApproved: false,
        officeApproved: false,
      },
    ],
  })
  @IsArray()
  @ValidateNested({ each: true })
  data: StandardBatchApprovalItemDto[];
}

export class StandardBatchApprovalItemDto {
  @ApiProperty({
    description: 'ID quy chuẩn cần duyệt',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsUUID()
  id: string;

  @ApiPropertyOptional({
    description: 'Ghi chú khi duyệt',
    example: 'Đã kiểm tra và phù hợp',
  })
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional({
    description: 'trạng thái duyệt',
    example: 1,
  })
  @IsOptional()
  @IsBooleanCustom()
  isApprove?: boolean;

  @ApiPropertyOptional({
    description: 'trạng thái duyệt của khoa',
    example: true,
  })
  @IsOptional()
  @IsBoolean()
  facultyApproved?: boolean;

  @ApiPropertyOptional({
    description: 'trạng thái duyệt của đào tạo',
    example: true,
  })
  @IsOptional()
  @IsBoolean()
  trainingApproved?: boolean;

  @ApiPropertyOptional({
    description: 'trạng thái duyệt của văn phòng',
    example: true,
  })
  @IsOptional()
  @IsBoolean()
  educationApproved?: boolean;

  @ApiPropertyOptional({
    description: 'trạng thái duyệt của văn phòng',
    example: true,
  })
  @IsOptional()
  @IsBoolean()
  officeApproved?: boolean;

  @ApiPropertyOptional({
    description: 'trạng thái duyệt của học viện',
    example: true,
  })
  @IsOptional()
  @IsBoolean()
  academyApproved?: boolean;
}
