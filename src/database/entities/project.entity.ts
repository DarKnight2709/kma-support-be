import { Type } from 'class-transformer';
import { ProjectBatchEntity } from 'src/database/entities/project-batch.entity';
import { Column, Entity, JoinColumn, ManyToOne, OneToMany, OneToOne, Unique } from 'typeorm';
import { AuditableEntity } from '../base/auditable.entity';
import { ApprovalWorkflowInstanceEntity } from './approval-workflow-instance.entity';
import { EducationalSystemEntity } from './educational-system.entity';
import { FacultyDepartmentEntity } from './faculty-department.entity';
import { TeachingAssignmentsEntity } from './teaching-assignments.entity';

@Entity('tbl_projects', { comment: 'Đồ án' })
@Unique('UQ_PROJECT', ['studentCode', 'projectBatchId', 'isPublished'])
export class ProjectEntity extends AuditableEntity {
  @Column({
    name: 'student_name',
    type: 'varchar',
    length: 255,
    nullable: false,
    comment: 'Tên sinh viên',
  })
  studentName!: string;

  @Column({
    name: 'student_code',
    type: 'varchar',
    length: 255,
    nullable: false,
    comment: 'Mã sinh viên',
  })
  studentCode!: string;

  @Column({
    name: 'educational_system_id',
    nullable: true,
    comment: 'ID hệ đào tạo',
  })
  educationalSystemId?: string | null;

  @Type(() => EducationalSystemEntity)
  @ManyToOne(() => EducationalSystemEntity)
  @JoinColumn({ name: 'educational_system_id' })
  educationalSystem?: EducationalSystemEntity | null;

  @Column({
    name: 'topic_name',
    type: 'text',
    nullable: false,
    comment: 'Tên đề tài',
  })
  topicName!: string;

  @Column({
    name: 'lecturer_name',
    type: 'varchar',
    length: 255,
    nullable: false,
    comment: 'Tên cán bộ/giảng viên hướng dẫn',
  })
  lecturerName!: string;

  @Column({
    name: 'work_unit',
    type: 'varchar',
    length: 255,
    nullable: false,
    comment: 'Cơ quan/đơn vị công tác',
  })
  workUnit!: string;

  // Đợt đồ án
  @Column({
    name: 'project_batch_id',
    nullable: false,
    comment: 'ID đợt đồ án',
  })
  projectBatchId!: string;

  @Type(() => ProjectBatchEntity)
  @ManyToOne(() => ProjectBatchEntity)
  @JoinColumn({ name: 'project_batch_id' })
  projectBatch!: ProjectBatchEntity;

  // Số quyết định
  @Column({
    name: 'decision_number',
    type: 'varchar',
    length: 255,
    nullable: false,
    comment: 'Số quyết định',
  })
  decisionNumber!: string;

  // Ngày bắt đầu đồ án
  @Column({
    name: 'start_date',
    type: 'date',
    nullable: false,
    comment: 'Ngày bắt đầu đồ án',
  })
  startDate!: Date;

  // Ngày kết thúc đồ án
  @Column({
    name: 'end_date',
    type: 'date',
    nullable: false,
    comment: 'Ngày kết thúc đồ án',
  })
  endDate!: Date;

  // Ghi chú
  @Column({
    name: 'notes',
    type: 'text',
    comment: 'Ghi chú',
    default: '',
  })
  notes!: string;

  @OneToOne(() => ApprovalWorkflowInstanceEntity, {
    nullable: true,
    createForeignKeyConstraints: false,
  })
  @JoinColumn({ name: 'id', referencedColumnName: 'resourceId' })
  approvalWorkflowInstance?: ApprovalWorkflowInstanceEntity | null;

  @Column({
    name: 'faculty_department_id',
    nullable: true,
    comment: 'ID khoa/phòng ban',
  })
  facultyDepartmentId?: string | null;

  @Type(() => FacultyDepartmentEntity)
  @ManyToOne(() => FacultyDepartmentEntity, {
    nullable: true,
  })
  @JoinColumn({ name: 'faculty_department_id' })
  facultyDepartment?: FacultyDepartmentEntity | null;

  // Trạng thái ban hành: false = dự kiến, true = đã ban hành
  @Column({
    name: 'is_published',
    type: 'boolean',
    default: false,
    comment: 'Trạng thái ban hành (false = dự kiến, true = đã ban hành)',
  })
  isPublished!: boolean;

  @OneToMany(() => TeachingAssignmentsEntity, (ta) => ta.project, {
    cascade: true,
  })
  teachingAssignments: TeachingAssignmentsEntity[];

  teachingAssignmentCount!: number;
}
