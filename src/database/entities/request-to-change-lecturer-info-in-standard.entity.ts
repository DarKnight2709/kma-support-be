import { Column, Entity, JoinColumn, ManyToOne, OneToOne } from 'typeorm';
import { AuditableEntity } from '../base/auditable.entity';
import { ApprovalWorkflowInstanceEntity } from './approval-workflow-instance.entity';
import { StandardEntity } from './standard.entity';

@Entity('tbl_request_to_change_lecturer_info_in_standard')
export class RequestToChangeLecturerInfoInStandardEntity extends AuditableEntity {
  @Column({
    name: 'new_lecturer_name',
    type: 'varchar',
    length: 255,
    comment: 'Tên giảng viên mới',
  })
  newLecturerName!: string;

  @Column({
    name: 'old_lecturer_name',
    type: 'varchar',
    length: 255,
    comment: 'Tên giảng viên cũ',
  })
  oldLecturerName!: string;

  @Column({
    name: 'standard_id',
    type: 'uuid',
    comment: 'ID của quy chuẩn',
  })
  standardId!: string;

  @ManyToOne(() => StandardEntity)
  @JoinColumn({ name: 'standard_id' })
  standard!: StandardEntity;

  // notes
  @Column({
    name: 'notes',
    type: 'text',
    nullable: true,
    comment: 'Ghi chú',
  })
  notes?: string | null;

  @OneToOne(() => ApprovalWorkflowInstanceEntity, {
    nullable: true,
    createForeignKeyConstraints: false,
  })
  @JoinColumn({ name: 'id', referencedColumnName: 'resourceId' })
  approvalWorkflowInstance?: ApprovalWorkflowInstanceEntity | null;

  // trạng thái ban hành true hoặc false
  @Column({
    name: 'is_published',
    type: 'boolean',
    default: false,
    comment: 'Trạng thái ban hành',
  })
  isPublished: boolean;
}
