import { Type } from 'class-transformer';
import { AuditableEntity } from 'src/database/base/auditable.entity';
import { ApprovalWorkflowInstanceEntity } from 'src/database/entities/approval-workflow-instance.entity';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { FacultyDepartmentEntity } from 'src/database/entities/faculty-department.entity';
import { LectureInvitationMoneyEntity } from 'src/database/entities/lecture-invitation-money.entity';
import { ProjectBatchEntity } from 'src/database/entities/project-batch.entity';
import { SemesterEntity } from 'src/database/entities/semester.entity';
import { VisitingLecturerEntity } from 'src/database/entities/visiting-lecturer.entity';
import { Column, Entity, JoinColumn, ManyToOne, OneToOne } from 'typeorm';
import { AcademicYearEntity } from './academic-years.entity';

export enum ContractType {
  INVITATION = 'Mời giảng',
  PROJECT = 'Đồ án',
}

@Entity('tbl_contracts')
export class ContractEntity extends AuditableEntity {
  @Column({
    name: 'type',
    type: 'enum',
    enum: ContractType,
    enumName: 'contract_type_enum',
    nullable: false,
    comment: 'Loại hợp đồng',
    default: ContractType.INVITATION,
  })
  type!: ContractType;

  @Column({ type: 'json', nullable: false, name: 'lecturer' })
  lecturer!: VisitingLecturerEntity;

  @Column({
    name: 'lecturer_invitation_money',
    type: 'json',
    nullable: true,
    comment: 'Tiền mời giảng',
  })
  lecturerInvitationMoney: LectureInvitationMoneyEntity | null;

  @Column({
    type: 'decimal',
    precision: 20,
    scale: 2,
    nullable: false,
    name: 'standard_hours',
    comment: 'Số giờ giảng dạy',
  })
  standardHours: number;

  @Column({
    type: 'int',
    name: 'gross',
    nullable: false,
    comment: 'Tiền trước thuế',
  })
  gross: number;

  @Column({
    type: 'int',
    name: 'tax',
    nullable: false,
    comment: 'Tiền thuế',
  })
  tax: number;

  @Column({
    type: 'int',
    name: 'net',
    nullable: false,
    comment: 'Tiền sau thuế',
  })
  net: number;

  @Column({
    name: 'start_date',
    type: 'date',
    comment: 'Ngày bắt đầu',
  })
  startDate: Date;

  @Column({
    name: 'end_date',
    type: 'date',
    comment: 'Ngày kết thúc',
  })
  endDate: Date;

  // Số hợp đồng, số thanh lý hợp đồng
  @Column({ name: 'contract_number', type: 'varchar', comment: 'Số hợp đồng', default: '' })
  contractNumber!: string;

  @Column({ name: 'liquidation_number', type: 'varchar', comment: 'Số thanh lý', default: '' })
  liquidationNumber!: string;

  @Column({
    name: 'is_saved',
    type: 'boolean',
    default: false,
    comment: 'Hợp đồng đã được sinh file và lưu lên MinIO',
  })
  isSaved!: boolean;

  @Column({
    name: 'notes',
    type: 'text',
    default: '',
    comment: 'Ghi chú',
  })
  notes!: string;

  // Hỗ trợ tìm kiếm filter nhanh
  @Column({
    name: 'visiting_lecturer_id',
    nullable: false,
    comment: 'ID hệ đào tạo',
  })
  visitingLecturerId!: string;

  @Type(() => VisitingLecturerEntity)
  @ManyToOne(() => VisitingLecturerEntity)
  @JoinColumn({ name: 'visiting_lecturer_id' })
  visitingLecturer!: VisitingLecturerEntity;

  @Column({
    name: 'educational_system_id',
    nullable: false,
    comment: 'ID hệ đào tạo',
  })
  educationalSystemId!: string;

  @Type(() => EducationalSystemEntity)
  @ManyToOne(() => EducationalSystemEntity)
  @JoinColumn({ name: 'educational_system_id' })
  educationalSystem!: EducationalSystemEntity;

  @Column({
    name: 'faculty_department_id',
    nullable: false,
    comment: 'ID khoa/phòng ban',
  })
  facultyDepartmentId!: string;

  @Type(() => FacultyDepartmentEntity)
  @ManyToOne(() => FacultyDepartmentEntity)
  @JoinColumn({ name: 'faculty_department_id' })
  facultyDepartment!: FacultyDepartmentEntity;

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

  @Column({
    name: 'semester_id',
    nullable: true,
    comment: 'ID kì học',
  })
  semesterId!: string | null;

  @Type(() => SemesterEntity)
  @ManyToOne(() => SemesterEntity, { nullable: true })
  @JoinColumn({ name: 'semester_id' })
  semester!: SemesterEntity | null;

  @Column({
    name: 'project_batch_id',
    nullable: true,
    comment: 'ID đợt đồ án',
  })
  projectBatchId!: string | null;

  @Type(() => ProjectBatchEntity)
  @ManyToOne(() => ProjectBatchEntity, { nullable: true })
  @JoinColumn({ name: 'project_batch_id' })
  projectBatch!: ProjectBatchEntity | null;

  @OneToOne(() => ApprovalWorkflowInstanceEntity, {
    nullable: true,
    createForeignKeyConstraints: false,
  })
  @JoinColumn({ name: 'id', referencedColumnName: 'resourceId' })
  approvalWorkflowInstance?: ApprovalWorkflowInstanceEntity | null;
}
