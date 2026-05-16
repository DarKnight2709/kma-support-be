import { Column, Entity, JoinColumn, ManyToOne, OneToOne } from 'typeorm';
import { AuditableEntity } from '../base/auditable.entity';
import { ApprovalWorkflowInstanceEntity } from './approval-workflow-instance.entity';
import { ProjectEntity } from './project.entity';

@Entity('tbl_request_to_change_lecturer_info_in_project')
export class RequestToChangeLecturerInfoInProjectEntity extends AuditableEntity {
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
    name: 'project_id',
    type: 'uuid',
    comment: 'ID của đồ án',
  })
  projectId!: string;

  @ManyToOne(() => ProjectEntity)
  @JoinColumn({ name: 'project_id' })
  project!: ProjectEntity;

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

  @Column({
    name: 'is_published',
    type: 'boolean',
    default: false,
    comment: 'Trạng thái ban hành',
  })
  isPublished: boolean;
}
