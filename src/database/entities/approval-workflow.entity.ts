import { Column, Entity, OneToMany } from 'typeorm';
import { AbstractEntity } from 'src/database/base/abstract.entity';
import { ApprovalStepEntity } from 'src/database/entities/approval-step.entity';

@Entity('tbl_approval_workflows')
export class ApprovalWorkflowEntity extends AbstractEntity {
  @Column({ unique: true, comment: 'Mã định danh cho tài nguyên cần phê duyệt' })
  code: string; // 'CONTRACT_APPROVAL', 'SALARY_APPROVAL', etc.

  @Column({ comment: 'Tên workflow' })
  name: string;

  @Column({ comment: 'Mô tả workflow' })
  description: string;

  @Column({ type: 'jsonb', comment: 'Cấu hình workflow', default: { sequential: true, requiredAll: true } })
  config: {
    sequential: boolean; // true: phải duyệt tuần tự, false: duyệt song song
    requiredAll: boolean; // true: tất cả phải duyệt, false: chỉ cần 1 người
  };

  @OneToMany(() => ApprovalStepEntity, (step) => step.workflow)
  steps: ApprovalStepEntity[];

  @Column({ default: true, comment: 'Trạng thái hoạt động của workflow' })
  isActive: boolean;
}
