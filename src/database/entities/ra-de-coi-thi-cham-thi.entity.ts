import { Type } from 'class-transformer';
import { Column, Entity, JoinColumn, ManyToOne } from 'typeorm';
import { AuditableEntity } from '../base/auditable.entity';
import { AcademicYearEntity } from './academic-years.entity';
import { FacultyDepartmentEntity } from './faculty-department.entity';
import { SemesterEntity } from './semester.entity';
import { UserEntity } from './user.entity';
import { ApprovalStatus } from 'src/shared/enums/approval-status';

export enum RaDeCoiThiChamThiType {
  RA_DE = 'Ra đề',
  COI_THI = 'Coi thi',
  CHAM_THI = 'Chấm thi',
}

@Entity('tbl_ra_de_coi_thi_cham_thi')
export class RaDeCoiThiChamThiEntity extends AuditableEntity {
  @Column({
    name: 'type',
    type: 'enum',
    enum: RaDeCoiThiChamThiType,
    enumName: 'ra_de_coi_thi_cham_thi_type_enum',
    comment: 'Ra đề, Coi thi hay Chấm thi',
  })
  type!: RaDeCoiThiChamThiType;

  @Column({
    name: 'lecturer_name',
    type: 'varchar',
    length: 255,
    comment: 'Họ và tên giảng viên trong Excel',
  })
  lecturerName!: string;

  @Column({
    name: 'faculty_department_name',
    type: 'varchar',
    length: 255,
    nullable: true,
    comment: 'Tên khoa từ Excel',
  })
  facultyDepartmentName?: string | null;

  @Column({
    name: 'course_name',
    type: 'varchar',
    length: 500,
    nullable: true,
    comment: 'Tên học phần',
  })
  courseName?: string | null;

  @Column({
    name: 'class_name',
    type: 'varchar',
    length: 500,
    nullable: true,
    comment: 'Lớp học phần',
  })
  className?: string | null;

  @Column({
    name: 'target_group',
    type: 'varchar',
    length: 255,
    nullable: true,
    comment: 'Đối tượng (Đóng HP, Mật mã...)',
  })
  targetGroup?: string | null;

  @Column({
    name: 'number_of_exams',
    type: 'int',
    nullable: true,
    comment: 'Số đề (chỉ cho Ra đề)',
  })
  numberOfExams?: number | null;

  @Column({
    name: 'number_of_sessions',
    type: 'int',
    nullable: true,
    comment: 'Số ca (chỉ cho Coi thi)',
  })
  numberOfSessions?: number | null;

  @Column({
    name: 'grading_count_1',
    type: 'int',
    nullable: true,
    comment: 'Số bài chấm 1 (chỉ cho Chấm thi)',
  })
  gradingCount1?: number | null;

  @Column({
    name: 'grading_count_2',
    type: 'int',
    nullable: true,
    comment: 'Số bài chấm 2 (chỉ cho Chấm thi)',
  })
  gradingCount2?: number | null;

  @Column({
    name: 'total_grading_count',
    type: 'int',
    nullable: true,
    comment: 'Tổng số bài (chỉ cho Chấm thi)',
  })
  totalGradingCount?: number | null;

  @Column({
    name: 'standard_hours_qc',
    type: 'decimal',
    precision: 10,
    scale: 2,
    default: 0,
    comment: 'Số tiết QC',
  })
  standardHoursQC!: number;

  @Column({
    name: 'notes',
    type: 'text',
    nullable: true,
    default: '',
    comment: 'Ghi chú',
  })
  notes?: string;

  @Column({
    name: 'approval',
    type: 'int',
    default: 0,
    comment: 'Trạng thái duyệt (0: Chưa duyệt, 1: Khoa duyệt, 2: Khảo thí duyệt)',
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

  // Relations

  @Column({
    name: 'lecturer_id',
    nullable: true,
    comment: 'ID giảng viên (auto-mapped)',
  })
  lecturerId?: string | null;

  @Type(() => UserEntity)
  @ManyToOne(() => UserEntity, { nullable: true })
  @JoinColumn({ name: 'lecturer_id' })
  lecturer?: UserEntity | null;

  @Column({
    name: 'faculty_department_id',
    nullable: true,
    comment: 'ID khoa',
  })
  facultyDepartmentId?: string | null;

  @Type(() => FacultyDepartmentEntity)
  @ManyToOne(() => FacultyDepartmentEntity, { nullable: true })
  @JoinColumn({ name: 'faculty_department_id' })
  facultyDepartment?: FacultyDepartmentEntity | null;

  @Column({
    name: 'academic_year_id',
    nullable: true,
    comment: 'ID năm học',
  })
  academicYearId?: string | null;

  @Type(() => AcademicYearEntity)
  @ManyToOne(() => AcademicYearEntity, { nullable: true })
  @JoinColumn({ name: 'academic_year_id' })
  academicYear?: AcademicYearEntity | null;

  @Column({
    name: 'semester_id',
    nullable: true,
    comment: 'ID kì học',
  })
  semesterId?: string | null;

  @Type(() => SemesterEntity)
  @ManyToOne(() => SemesterEntity, { nullable: true })
  @JoinColumn({ name: 'semester_id' })
  semester?: SemesterEntity | null;
}
