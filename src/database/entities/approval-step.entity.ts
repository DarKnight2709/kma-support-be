import { Column, Entity, JoinColumn, ManyToOne } from 'typeorm';
import { AbstractEntity } from 'src/database/base/abstract.entity';
import { ApprovalWorkflowEntity } from 'src/database/entities/approval-workflow.entity';

@Entity('tbl_approval_steps')
export class ApprovalStepEntity extends AbstractEntity {
  @Column({ nullable: false, name: 'workflow_id' })
  workflowId: string;

  @ManyToOne(() => ApprovalWorkflowEntity, (workflow) => workflow.steps)
  @JoinColumn({ name: 'workflow_id' })
  workflow: ApprovalWorkflowEntity;

  @Column({ type: 'int', name: 'step_order', comment: 'Thứ tự bước' })
  stepOrder: number; // 1, 2, 3 (Khoa -> Đào tạo -> Học viện)

  @Column({ name: 'step_name', comment: 'Tên bước phê duyệt' })
  stepName: string; // 'Phê duyệt cấp Khoa'

  @Column({ default: true, name: 'is_required', comment: 'Bước này có bắt buộc phải duyệt không' })
  isRequired: boolean;
}
