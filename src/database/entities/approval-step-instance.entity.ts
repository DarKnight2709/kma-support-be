import { Column, Entity, JoinColumn, ManyToOne } from 'typeorm';
import { AbstractEntity } from 'src/database/base/abstract.entity';
import { ApprovalInstanceEntity } from 'src/database/entities/approval-instance.entity';
import { ApprovalStepEntity } from 'src/database/entities/approval-step.entity';
import { UserEntity } from 'src/database/entities/user.entity';
import { ApprovalWorkflowStatus } from 'src/shared/enums/approval-status';

@Entity('tbl_approval_step_instances')
export class ApprovalStepInstanceEntity extends AbstractEntity {
  @Column({ nullable: false, name: 'approval_instance_id' })
  approvalInstanceId: string;

  @ManyToOne(() => ApprovalInstanceEntity, (instance) => instance.stepInstances)
  @JoinColumn({ name: 'approval_instance_id' })
  approvalInstance: ApprovalInstanceEntity;

  @Column({ nullable: false, name: 'approval_step_id' })
  approvalStepId: string;

  @ManyToOne(() => ApprovalStepEntity)
  @JoinColumn({ name: 'approval_step_id' })
  approvalStep: ApprovalStepEntity;

  @Column({
    type: 'enum',
    enum: ApprovalWorkflowStatus,
    enumName: 'approval_workflow_status_enum',
    default: ApprovalWorkflowStatus.PENDING,
  })
  status: string;

  @Column({ nullable: false, name: 'approver_id' })
  approverId: string; // ID người duyệt

  @ManyToOne(() => UserEntity, { nullable: false })
  @JoinColumn({ name: 'approver_id' })
  approver: UserEntity;

  @Column({ type: 'text', nullable: true })
  comment: string;

  @Column({ nullable: true, type: 'timestamptz', name: 'approved_at' })
  approvedAt: Date;
}
