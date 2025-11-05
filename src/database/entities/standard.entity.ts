import { ApiHideProperty } from '@nestjs/swagger';
import { Exclude, Type } from 'class-transformer';
import { KyHoc } from 'src/shared/enums/semester.enum';
import { Column, Entity, JoinColumn, ManyToOne, Unique } from 'typeorm';
import { AuditableEntity } from '../base/auditable.entity';
import { AcademicYearEntity } from './academic-years.entity';
import { CourseEntity } from './course.entity';
import { EducationalSystemEntity } from './educational-system.entity';
import { FacultyDepartmentEntity } from './faculty-department.entity';
import { UserEntity } from './user.entity';
import { VisitingLecturerEntity } from './visiting-lecturer.entity';

@Entity('tbl_standards')
@Unique(['className', 'semester', 'academicYearId'])
export class StandardEntity extends AuditableEntity {
  @Column({
    name: 'class_name',
    type: 'varchar',
    length: 500,
    comment:
      'Tên lớp học phần cụ thể (VD: Chuyên đề chuyên ngành chuyên sâu-1-25 (A1801))',
  })
  className!: string;

  @Column({
    type: 'enum',
    enum: KyHoc,
    comment: 'Kỳ học',
  })
  semester!: KyHoc;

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
  studentCount?: number;

  @Column({
    name: 'theory_hours',
    type: 'int',
    default: 0,
    comment: 'LL',
    nullable: true,
  })
  theoryHours?: number;

  @Column({
    name: 'crowd_class_coefficient',
    type: 'decimal',
    precision: 3,
    scale: 2,
    default: 1.0,
    comment: 'Hệ số lớp đông',
    nullable: true,
  })
  crowdClassCoefficient?: number;

  @Column({
    name: 'actual_hours',
    type: 'int',
    default: 0,
    comment: 'LL thực',
    nullable: true,
  })
  actualHours?: number;

  @Column({
    name: 'overtime_coefficient',
    type: 'decimal',
    precision: 3,
    scale: 2,
    default: 0,
    comment: 'Hệ số ngoài giờ',
    nullable: true,
  })
  overtimeCoefficient?: number;

  @Column({
    name: 'standard_hours',
    type: 'decimal',
    precision: 6,
    scale: 2,
    default: 0,
    comment: 'Số tiết quy chuẩn',
    nullable: true,
  })
  standardHours?: number;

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
    name: 'is_official_standard',
    type: 'boolean',
    default: false,
    comment: 'Đã được thêm vào bảng quy chuẩn chính thức',
  })
  isOfficialStandard!: boolean;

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

  // ghi chú
  @Column({
    name: 'notes',
    type: 'text',
    nullable: true,
    comment: 'Ghi chú',
  })
  notes?: string | null;

  // Relations
  @Exclude()
  @ApiHideProperty()
  @Column({
    name: 'course_id',
    comment: 'ID học phần',
    nullable: true,
  })
  courseId?: string | null;

  @Type(() => CourseEntity)
  @ManyToOne(() => CourseEntity, {
    eager: true,
    nullable: true,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'course_id' })
  course?: CourseEntity | null;

  @Column({
    name: 'is_first_visiting_lecturer',
    type: 'boolean',
    default: false,
    comment: 'Là giảng viên chính, true nếu là giảng viên mời',
  })
  isFirstVisitingLecturer!: boolean;

  @Exclude()
  @ApiHideProperty()
  @Column({ name: 'first_visiting_lecturer_id', nullable: true })
  firstVisitingLecturerId?: string | null;

  @Type(() => VisitingLecturerEntity)
  @ManyToOne(() => VisitingLecturerEntity, {
    eager: true,
    nullable: true,
    onDelete: 'CASCADE',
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
  @Column({ name: 'second_visiting_lecturer_id', nullable: true })
  secondVisitingLecturerId?: string | null;

  @Type(() => VisitingLecturerEntity)
  @ManyToOne(() => VisitingLecturerEntity, {
    eager: true,
    nullable: true,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'second_visiting_lecturer_id' })
  secondVisitingLecturer?: VisitingLecturerEntity | null;

  @Exclude()
  @ApiHideProperty()
  @Column({ name: 'first_lecturer_id', nullable: true })
  firstLecturerId?: string | null;

  @Type(() => UserEntity)
  @ManyToOne(() => UserEntity, {
    eager: true,
    nullable: true,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'first_lecturer_id' })
  firstLecturer?: UserEntity | null;

  @Exclude()
  @ApiHideProperty()
  @Column({ name: 'second_lecturer_id', nullable: true })
  secondLecturerId?: string | null;

  @Type(() => UserEntity)
  @ManyToOne(() => UserEntity, {
    eager: true,
    nullable: true,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'second_lecturer_id' })
  secondLecturer?: UserEntity | null;

  // Educational System
  @Exclude()
  @ApiHideProperty()
  @Column({ name: 'educational_system_id', nullable: true })
  educationalSystemId?: string | null;

  @ManyToOne(() => EducationalSystemEntity, {
    eager: true,
    nullable: true,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'educational_system_id' })
  educationalSystem?: EducationalSystemEntity | null;

  @Exclude()
  @ApiHideProperty()
  @Column({
    name: 'academic_year_id',
    comment: 'ID năm học',
    nullable: true,
  })
  academicYearId?: string | null;

  @Type(() => AcademicYearEntity)
  @ManyToOne(() => AcademicYearEntity, {
    eager: true,
    nullable: true,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'academic_year_id' })
  academicYear?: AcademicYearEntity | null;

  @Exclude()
  @ApiHideProperty()
  @Column({ name: 'faculty_department_id', nullable: true })
  facultyDepartmentId?: string | null;

  @Type(() => FacultyDepartmentEntity)
  @ManyToOne(() => FacultyDepartmentEntity, {
    nullable: true,
    eager: true,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'faculty_department_id' })
  facultyDepartment?: FacultyDepartmentEntity | null;
}
