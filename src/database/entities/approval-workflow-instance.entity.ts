import { APPROVAL_FLOW_TEMPLATES } from 'src/shared/approval/approval-flow-templates';
import { ApprovalInstanceStatus, ApprovalResourceType } from 'src/shared/approval/approval-workflow.types';
import { ApprovalStatus } from 'src/shared/enums/approval-status';
import { AfterLoad, Column, Entity, Index, Unique } from 'typeorm';
import { AbstractEntity } from '../base/abstract.entity';

export function computeFullyApproved(resourceType: string | null, currentLevel: number | null): boolean {
  if (!resourceType || currentLevel === null) return false;
  const template = APPROVAL_FLOW_TEMPLATES[resourceType as ApprovalResourceType];
  return !!template && Number(currentLevel) >= template.steps.length;
}

@Entity('tbl_approval_workflow_instances', { comment: 'Trạng thái thực thi quy trình duyệt' })
@Unique('UQ_APPROVAL_INSTANCE_RESOURCE', ['resourceId'])
export class ApprovalWorkflowInstanceEntity extends AbstractEntity {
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

  @Column({ name: 'current_level', type: 'int', default: 0 })
  currentLevel!: number;

  @Column({
    name: 'approval_status',
    type: 'enum',
    enum: ApprovalStatus,
    default: ApprovalStatus.PENDING,
    enumName: 'approval_status_enum',
  })
  approvalStatus!: ApprovalStatus;

  @Column({
    name: 'status',
    type: 'enum',
    enum: ApprovalInstanceStatus,
    enumName: 'approval_instance_status_enum',
    default: ApprovalInstanceStatus.Pending,
  })
  status!: ApprovalInstanceStatus;

  fullyApproved!: boolean;

  @AfterLoad()
  setFullyApproved() {
    this.fullyApproved = computeFullyApproved(this.resourceType, this.currentLevel);
  }
}
