import { ApiHideProperty } from '@nestjs/swagger';
import { Exclude, Type } from 'class-transformer';
import { ProjectBatchEntity } from 'src/database/entities/project-batch.entity';
import { ApprovalStatus } from 'src/shared/enums/approval-status';
import { Column, Entity, JoinColumn, ManyToOne, Unique } from 'typeorm';
import { AuditableEntity } from '../base/auditable.entity';
import { AcademicYearEntity } from './academic-years.entity';
import { EducationalSystemEntity } from './educational-system.entity';
import { FacultyDepartmentEntity } from './faculty-department.entity';
import { UserEntity } from './user.entity';
import { VisitingLecturerEntity } from './visiting-lecturer.entity';
import { ApprovalInstanceEntity } from 'src/database/entities/approval-instance.entity';

@Entity('tbl_projects', { comment: 'Đồ án' })
@Unique('UQ_PROJECT', ['studentCode', 'academicYearId', 'projectBatchId', 'isPublished'])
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

  @Exclude()
  @ApiHideProperty()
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
    name: 'instructor_name',
    type: 'varchar',
    length: 255,
    nullable: false,
    comment: 'Tên cán bộ/giảng viên hướng dẫn',
  })
  instructorName!: string;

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

  // Năm học
  @Column({
    name: 'academic_year_id',
    nullable: false,
    comment: 'ID năm học',
  })
  academicYearId!: string;

  @Type(() => AcademicYearEntity)
  @ManyToOne(() => AcademicYearEntity)
  @JoinColumn({ name: 'academic_year_id' })
  academicYear!: AcademicYearEntity;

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

  // khoa duyệt
  @Column({
    name: 'faculty_approved',
    type: 'boolean',
    default: false,
    comment: 'Khoa duyệt',
  })
  facultyApproved!: boolean;

  // đào tạo duyệt
  @Column({
    name: 'training_approved',
    type: 'boolean',
    default: false,
    comment: 'Đào tạo duyệt',
  })
  trainingApproved!: boolean;

  // văn phòng duyệt
  @Column({
    name: 'office_approved',
    type: 'boolean',
    default: false,
    comment: 'Văn phòng duyệt',
  })
  officeApproved!: boolean;

  // Ghi chú
  @Column({
    name: 'notes',
    type: 'text',
    nullable: true,
    comment: 'Ghi chú',
  })
  notes?: string;

  @Column({
    name: 'is_first_visiting_lecturer',
    type: 'boolean',
    default: false,
    comment: 'Là giảng viên chính, true nếu là giảng viên mời',
  })
  isFirstVisitingLecturer!: boolean;

  @Exclude()
  @ApiHideProperty()
  @Column({
    name: 'first_visiting_lecturer_id',
    nullable: true,
    comment: 'ID giảng viên mời chính',
  })
  firstVisitingLecturerId?: string | null;

  @Type(() => VisitingLecturerEntity)
  @ManyToOne(() => VisitingLecturerEntity, {
    nullable: true,
  })
  @JoinColumn({ name: 'first_visiting_lecturer_id' })
  firstVisitingLecturer?: VisitingLecturerEntity | null;

  @Column({
    name: 'is_second_visiting_lecturer',
    type: 'boolean',
    default: false,
    comment: 'Là giảng viên phụ, true nếu là giảng viên mời',
  })
  isSecondVisitingLecturer!: boolean;

  @Exclude()
  @ApiHideProperty()
  @Column({
    name: 'second_visiting_lecturer_id',
    nullable: true,
    comment: 'ID giảng viên mời phụ',
  })
  secondVisitingLecturerId?: string | null;

  @Type(() => VisitingLecturerEntity)
  @ManyToOne(() => VisitingLecturerEntity, {
    nullable: true,
  })
  @JoinColumn({ name: 'second_visiting_lecturer_id' })
  secondVisitingLecturer?: VisitingLecturerEntity | null;

  @Exclude()
  @ApiHideProperty()
  @Column({
    name: 'first_lecturer_id',
    nullable: true,
    comment: 'ID giảng viên chính',
  })
  firstLecturerId?: string | null;

  @Type(() => UserEntity)
  @ManyToOne(() => UserEntity, {
    nullable: true,
  })
  @JoinColumn({ name: 'first_lecturer_id' })
  firstLecturer?: UserEntity | null;

  @Exclude()
  @ApiHideProperty()
  @Column({
    name: 'second_lecturer_id',
    nullable: true,
    comment: 'ID giảng viên phụ',
  })
  secondLecturerId?: string | null;

  @Type(() => UserEntity)
  @ManyToOne(() => UserEntity, {
    nullable: true,
  })
  @JoinColumn({ name: 'second_lecturer_id' })
  secondLecturer?: UserEntity | null;

  @Exclude()
  @ApiHideProperty()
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

  @ManyToOne(() => ApprovalInstanceEntity, { nullable: true })
  @JoinColumn({ name: 'approval_instance_id' })
  approvalInstance?: ApprovalInstanceEntity | null;

  @Exclude()
  @ApiHideProperty()
  @Column({
    name: 'approval_instance_id',
    nullable: true,
    comment: 'ID quy trình phê duyệt',
  })
  approvalInstanceId?: string | null;
}
