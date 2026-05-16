import { Type } from 'class-transformer';
import { SemesterEntity } from 'src/database/entities/semester.entity';
import { TimeSlotEntity } from 'src/database/entities/timeslot.entity';
import { StandardType } from 'src/shared/enums/standard-type';
import { Column, Entity, JoinColumn, ManyToOne, OneToMany, OneToOne, Unique } from 'typeorm';
import { AuditableEntity } from '../base/auditable.entity';
import { AcademicYearEntity } from './academic-years.entity';
import { ApprovalWorkflowInstanceEntity } from './approval-workflow-instance.entity';
import { CourseEntity } from './course.entity';
import { EducationalSystemEntity } from './educational-system.entity';
import { FacultyDepartmentEntity } from './faculty-department.entity';
import { TeachingAssignmentsEntity } from './teaching-assignments.entity';
import { UserEntity } from './user.entity';
import { VisitingLecturerEntity } from './visiting-lecturer.entity';

@Entity('tbl_standards', { comment: 'Quy chuẩn' })
@Unique(['className', 'semesterId', 'academicYearId'])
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
    nullable: true,
  })
  classType?: string | null;

  @Column({
    name: 'student_count',
    type: 'int',
    default: 0,
    comment: 'Số sinh viên đăng ký',
    nullable: true,
  })
  studentCount: number;

  @Column({
    name: 'crowd_class_coefficient',
    type: 'decimal',
    precision: 3,
    scale: 2,
    default: 1.0,
    comment: 'Hệ số lớp đông',
    nullable: true,
  })
  crowdClassCoefficient: number;

  @Column({
    name: 'actual_hours',
    type: 'int',
    default: 0,
    comment: 'LL thực',
    nullable: true,
  })
  actualHours: number;

  @Column({
    name: 'overtime_coefficient',
    type: 'decimal',
    precision: 3,
    scale: 2,
    default: 0,
    comment: 'Hệ số ngoài giờ',
    nullable: true,
  })
  overtimeCoefficient: number;

  @Column({
    name: 'standard_hours',
    type: 'decimal',
    precision: 6,
    scale: 2,
    default: 0,
    comment: 'Số tiết quy chuẩn',
    nullable: true,
  })
  standardHours: number;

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
    nullable: true,
    comment: 'Tên giảng viên trên thời khóa biểu',
  })
  lecturerName?: string;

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

  @Column({
    name: 'is_first_visiting_lecturer',
    type: 'boolean',
    default: false,
    comment: 'Là giảng viên chính, true nếu là giảng viên mời',
  })
  isFirstVisitingLecturer!: boolean;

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

  @Column({
    name: 'academic_year_id',
    comment: 'ID năm học',
    nullable: true,
  })
  academicYearId?: string | null;

  @Type(() => AcademicYearEntity)
  @ManyToOne(() => AcademicYearEntity, {
    nullable: true,
  })
  @JoinColumn({ name: 'academic_year_id' })
  academicYear?: AcademicYearEntity | null;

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
    orphanedRowAction: 'delete',
  })
  teachingAssignments: TeachingAssignmentsEntity[];
}
