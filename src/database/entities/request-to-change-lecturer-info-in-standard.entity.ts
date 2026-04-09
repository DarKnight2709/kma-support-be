import { ApprovalStatus } from 'src/shared/enums/approval-status';
import { Column, Entity, JoinColumn, ManyToOne } from 'typeorm';
import { AuditableEntity } from '../base/auditable.entity';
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

  @Column({
    name: 'approval',
    type: 'int',
    default: 0,
    comment: 'Trạng thái duyệt (0: Chưa duyệt, 1: Khoa duyệt, 2: Đào tạo duyệt, 3: Học viện duyệt)',
  })
  approval!: number;

  @Column({
    name: 'approval_status',
    type: 'enum',
    enum: ApprovalStatus,
    default: ApprovalStatus.PENDING,
    enumName: 'approval_status_enum',
    comment: 'Trạng thái duyệt (pending: Chưa duyệt, approved: Đã duyệt, rejected: Từ chối)',
  })
  approvalStatus!: ApprovalStatus;

  @Column({
    name: 'training_approved',
    type: 'boolean',
    default: false,
    comment: 'Đào tạo duyệt',
  })
  trainingApproved: boolean;

  @Column({
    name: 'faculty_approved',
    type: 'boolean',
    default: false,
    comment: 'Khoa duyệt',
  })
  facultyApproved: boolean;

  // Bộ giáo dục duyệt
  @Column({
    name: 'education_approved',
    type: 'boolean',
    default: false,
    comment: 'Bộ giáo dục duyệt',
  })
  educationApproved: boolean;

  // trạng thái ban hành true hoặc false
  @Column({
    name: 'is_published',
    type: 'boolean',
    default: false,
    comment: 'Trạng thái ban hành',
  })
  isPublished: boolean;
}
