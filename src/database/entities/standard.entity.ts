import { Type } from 'class-transformer';
import { SemesterEntity } from 'src/database/entities/semester.entity';
import { TimeSlotEntity } from 'src/database/entities/timeslot.entity';
import { StandardType } from 'src/shared/enums/standard-type';
import { Column, Entity, JoinColumn, ManyToOne, OneToMany, OneToOne, Unique } from 'typeorm';
import { AuditableEntity } from '../base/auditable.entity';
import { ApprovalWorkflowInstanceEntity } from './approval-workflow-instance.entity';
import { CourseEntity } from './course.entity';
import { EducationalSystemEntity } from './educational-system.entity';
import { FacultyDepartmentEntity } from './faculty-department.entity';
import { TeachingAssignmentsEntity } from './teaching-assignments.entity';
import { ColumnNumericTransformer } from 'src/shared/utils/column-numeric-transformer';

@Entity('tbl_standards', { comment: 'Quy chuẩn' })
@Unique(['className', 'semesterId', 'isOfficial'])
export class StandardEntity extends AuditableEntity {
  @Column({
    name: 'class_name',
    type: 'varchar',
    length: 500,
    comment: 'Tên lớp học phần cụ thể (VD: Chuyên đề chuyên ngành chuyên sâu-1-25 (A1801))',
  })
  className!: string;

  @Column({
    name: 'class_type',
    type: 'varchar',
    length: 100,
    comment: 'Hình thức học (LT, TH, BT...)',
    default: '',
  })
  classType!: string;

  @Column({
    name: 'student_count',
    type: 'int',
    default: 0,
    comment: 'Số sinh viên đăng ký',
  })
  studentCount!: number;

  @Column({
    name: 'crowd_class_coefficient',
    type: 'decimal',
    precision: 3,
    scale: 2,
    default: 1.0,
    comment: 'Hệ số lớp đông',
    transformer: ColumnNumericTransformer,
  })
  crowdClassCoefficient!: number;

  @Column({
    name: 'actual_hours',
    type: 'int',
    default: 0,
    comment: 'LL thực',
  })
  actualHours!: number;

  @Column({
    name: 'overtime_coefficient',
    type: 'decimal',
    precision: 3,
    scale: 2,
    default: 0,
    comment: 'Hệ số ngoài giờ',
    transformer: ColumnNumericTransformer,
  })
  overtimeCoefficient!: number;

  @Column({
    name: 'is_outside_office_hours',
    type: 'boolean',
    default: false,
    comment: 'Lớp được giảng dạy ngoài giờ hành chính',
  })
  isOutsideOfficeHours!: boolean;

  @Column({
    name: 'standard_hours',
    type: 'decimal',
    precision: 6,
    scale: 2,
    default: 0,
    comment: 'Số tiết quy chuẩn',
    transformer: ColumnNumericTransformer,
  })
  standardHours!: number;

  @Column({
    name: 'start_date',
    type: 'date',
    comment: 'Ngày bắt đầu',
    nullable: true,
  })
  startDate?: Date | null;

  @Column({
    name: 'end_date',
    type: 'date',
    comment: 'Ngày kết thúc',
    nullable: true,
  })
  endDate?: Date | null;

  @Column({
    name: 'lecturer_name',
    type: 'varchar',
    length: 255,
    default: '',
    comment: 'Tên giảng viên trên thời khóa biểu',
  })
  lecturerName: string;

  @Column({
    name: 'is_official',
    type: 'boolean',
    default: false,
    comment: 'Đã được thêm vào bảng quy chuẩn chính thức',
  })
  isOfficial!: boolean;

  @Column({
    name: 'type',
    type: 'enum',
    enum: StandardType,
    default: StandardType.Timetable,
    enumName: 'standard_type_enum',
    comment: 'Là bản ghi thời khóa biểu, quy chuẩn, ngoài quy chuẩn',
  })
  type!: StandardType;

  // ghi chú
  @Column({
    name: 'notes',
    type: 'text',
    default: '',
    comment: 'Ghi chú',
  })
  notes!: string;

  // Relations
  @OneToOne(() => ApprovalWorkflowInstanceEntity, {
    nullable: true,
    createForeignKeyConstraints: false,
  })
  @JoinColumn({ name: 'id', referencedColumnName: 'resourceId' })
  approvalWorkflowInstance?: ApprovalWorkflowInstanceEntity | null;

  @OneToMany(() => TimeSlotEntity, (timeSlot) => timeSlot.standard, {
    cascade: true,
    eager: false,
  })
  timeSlots!: TimeSlotEntity[];

  @Column({
    name: 'semester_id',
    type: 'varchar',
    comment: 'ID kì học',
  })
  semesterId!: string;

  @Type(() => SemesterEntity)
  @ManyToOne(() => SemesterEntity)
  @JoinColumn({ name: 'semester_id' })
  semester!: SemesterEntity;

  @Column({
    name: 'course_id',
    comment: 'ID học phần',
    nullable: true,
  })
  courseId?: string | null;

  @Type(() => CourseEntity)
  @ManyToOne(() => CourseEntity, { nullable: true })
  @JoinColumn({ name: 'course_id' })
  course?: CourseEntity | null;

  // Educational System
  @Column({
    name: 'educational_system_id',
    nullable: true,
    comment: 'ID hệ đào tạo',
  })
  educationalSystemId!: string | null;

  @ManyToOne(() => EducationalSystemEntity, {
    nullable: true,
  })
  @JoinColumn({ name: 'educational_system_id' })
  educationalSystem!: EducationalSystemEntity | null;

  @Column({ name: 'faculty_department_id', nullable: true, comment: 'ID khoa' })
  facultyDepartmentId!: string | null;

  @Type(() => FacultyDepartmentEntity)
  @ManyToOne(() => FacultyDepartmentEntity, {
    nullable: true,
  })
  @JoinColumn({ name: 'faculty_department_id' })
  facultyDepartment!: FacultyDepartmentEntity | null;

  @OneToMany(() => TeachingAssignmentsEntity, (ta) => ta.standard, {
    cascade: true,
  })
  teachingAssignments: TeachingAssignmentsEntity[];

  teachingAssignmentCount!: number;
}
