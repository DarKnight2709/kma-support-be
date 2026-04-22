import { Column, Entity, JoinColumn, ManyToOne, OneToMany } from 'typeorm';
import { AbstractEntity } from 'src/database/base/abstract.entity';
import { ApprovalWorkflowEntity } from 'src/database/entities/approval-workflow.entity';
import { ApprovalStepInstanceEntity } from 'src/database/entities/approval-step-instance.entity';
import { ApprovalWorkflowStatus } from 'src/shared/enums/approval-status';

@Entity('tbl_approval_instances')
export class ApprovalInstanceEntity extends AbstractEntity {
  @Column({ nullable: false, name: 'approval_workflow_id', update: false })
  approvalWorkflowId: string;

  @ManyToOne(() => ApprovalWorkflowEntity)
  @JoinColumn({ name: 'approval_workflow_id' })
  workflow: ApprovalWorkflowEntity;

  @Column({
    type: 'enum',
    enum: ApprovalWorkflowStatus,
    enumName: 'approval_workflow_status_enum',
    default: ApprovalWorkflowStatus.PENDING,
  })
  status: string;

  @OneToMany(() => ApprovalStepInstanceEntity, (step) => step.approvalInstance)
  stepInstances: ApprovalStepInstanceEntity[];

  @Column({ nullable: true })
  completedAt: Date;
}
