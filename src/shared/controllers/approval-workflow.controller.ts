import { Controller, Get, Param, ParseEnumPipe, ParseUUIDPipe } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { DataSource } from 'typeorm';
import { ApprovalResourceType } from '../approval/approval-workflow.types';
import { ApprovalWorkflowService } from '../services/approval-workflow.service';

@ApiTags('approval-workflows')
@Controller('approval-workflows')
export class ApprovalWorkflowController {
  constructor(
    private readonly dataSource: DataSource,
    private readonly approvalWorkflowService: ApprovalWorkflowService,
  ) {}

  @Get(':resourceType/:resourceId/history')
  @ApiOperation({ summary: 'Lấy lịch sử duyệt/bỏ duyệt của một tài nguyên' })
  @ApiParam({ name: 'resourceType', enum: ApprovalResourceType })
  @ApiParam({ name: 'resourceId', description: 'ID tài nguyên cần xem lịch sử' })
  async getHistory(
    @Param('resourceType', new ParseEnumPipe(ApprovalResourceType)) resourceType: ApprovalResourceType,
    @Param('resourceId', ParseUUIDPipe) resourceId: string,
  ) {
    return this.approvalWorkflowService.getHistory(this.dataSource.manager, resourceType, resourceId);
  }
}
