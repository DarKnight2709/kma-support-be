import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsEnum, IsOptional, IsString, IsUUID, ValidateNested } from 'class-validator';
import { ApprovalAction } from '../approval/approval-workflow.types';

export class BatchApprovalTransitionDto {
  @ApiProperty({
    description: 'Danh sách bản ghi cần chuyển trạng thái duyệt',
    example: [
      {
        id: '123e4567-e89b-12d3-a456-426614174000',
        decision: ApprovalAction.Approve,
      },
      {
        id: '123e4567-e89b-12d3-a456-426614174001',
        decision: ApprovalAction.Reject,
        notes: 'Cần bổ sung thông tin',
      },
    ],
  })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ApprovalTransitionItemDto)
  items: ApprovalTransitionItemDto[];
}

export class ApprovalTransitionItemDto {
  @ApiProperty({
    description: 'ID bản ghi cần chuyển trạng thái duyệt',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsUUID()
  id: string;

  @ApiProperty({
    description: 'Quyết định tại bước duyệt hiện tại',
    enum: ApprovalAction,
    example: ApprovalAction.Approve,
  })
  @IsEnum(ApprovalAction)
  decision: ApprovalAction;

  @ApiPropertyOptional({
    description: 'Ghi chú khi từ chối hoặc cần giải thích thêm',
    example: 'Cần bổ sung thông tin',
  })
  @IsOptional()
  @IsString()
  notes?: string;
}
