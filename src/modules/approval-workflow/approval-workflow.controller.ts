import { Controller, Get } from '@nestjs/common';
import { ApprovalWorkflowService } from './approval-workflow.service';
import { Public } from 'src/shared/decorators/public.decorator';

@Controller('approval-workflow')
export class ApprovalWorkflowController {
  constructor(private readonly approvalWorkflowService: ApprovalWorkflowService) {}

  @Public()
  @Get('resource')
  getResource() {
    return this.approvalWorkflowService.getListResource();
  }
}
