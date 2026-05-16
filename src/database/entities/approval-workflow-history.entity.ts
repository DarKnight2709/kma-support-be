import { ApprovalAction, ApprovalResourceType, ApprovalStepCode } from 'src/shared/approval/approval-workflow.types';
import { ApprovalStatus } from 'src/shared/enums/approval-status';
import { Column, Entity, Index } from 'typeorm';
import { AbstractEntity } from '../base/abstract.entity';

@Entity('tbl_approval_workflow_histories', { comment: 'Lịch sử duyệt và bỏ duyệt' })
export class ApprovalWorkflowHistoryEntity extends AbstractEntity {
  @Column({
    name: 'resource_type',
    type: 'enum',
    enum: ApprovalResourceType,
    enumName: 'approval_resource_type_enum',
  })
  resourceType!: ApprovalResourceType;

  @Index()
  @Column({ name: 'resource_id', type: 'uuid' })
  resourceId!: string;

  @Column({ name: 'template_code', type: 'varchar', length: 150 })
  templateCode!: string;

  @Column({
    name: 'step_code',
    type: 'enum',
    enum: ApprovalStepCode,
    enumName: 'approval_step_code_enum',
  })
  stepCode!: ApprovalStepCode;

  @Column({
    name: 'action',
    type: 'enum',
    enum: ApprovalAction,
    enumName: 'approval_action_enum',
  })
  action!: ApprovalAction;

  @Column({ name: 'from_level', type: 'int' })
  fromLevel!: number;

  @Column({ name: 'to_level', type: 'int' })
  toLevel!: number;

  @Column({
    name: 'from_status',
    type: 'enum',
    enum: ApprovalStatus,
    enumName: 'approval_status_enum',
  })
  fromStatus!: ApprovalStatus;

  @Column({
    name: 'to_status',
    type: 'enum',
    enum: ApprovalStatus,
    enumName: 'approval_status_enum',
  })
  toStatus!: ApprovalStatus;

  @Column({ name: 'notes', type: 'text', nullable: true })
  notes?: string | null;

  @Column({ name: 'actor_user_id', type: 'uuid', nullable: true })
  actorUserId?: string | null;
}
