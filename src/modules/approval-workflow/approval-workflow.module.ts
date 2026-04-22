import { Module } from '@nestjs/common';
import { ApprovalWorkflowService } from './approval-workflow.service';
import { ApprovalWorkflowController } from './approval-workflow.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ApprovalWorkflowEntity } from 'src/database/entities/approval-workflow.entity';
import { ApprovalInstanceEntity } from 'src/database/entities/approval-instance.entity';
import { ApprovalStepInstanceEntity } from 'src/database/entities/approval-step-instance.entity';

@Module({
  imports: [TypeOrmModule.forFeature([ApprovalWorkflowEntity, ApprovalInstanceEntity, ApprovalStepInstanceEntity])],
  controllers: [ApprovalWorkflowController],
  providers: [ApprovalWorkflowService],
})
export class ApprovalWorkflowModule {}
