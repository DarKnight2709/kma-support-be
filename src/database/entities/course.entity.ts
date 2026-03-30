import { ApiHideProperty } from '@nestjs/swagger';
import { Exclude, Type } from 'class-transformer';
import { SemesterEntity } from 'src/database/entities/semester.entity';
import { Column, Entity, JoinColumn, ManyToOne } from 'typeorm';
import { FacultyDepartmentEntity } from './faculty-department.entity';
import { SubjectEntity } from './subject.entity';
import { AbstractEntity } from 'src/database/base/abstract.entity';

@Entity('tbl_courses')
export class CourseEntity extends AbstractEntity {
  @Column({
    name: 'course_code',
    unique: true,
    comment: 'Mã học phần (duy nhất)',
  })
  courseCode!: string;

  @Column({ name: 'course_name', comment: 'Tên học phần' })
  courseName!: string;

  @Column({
    name: 'credits',
    type: 'int',
    comment: 'Đơn vị học tín (số tín chỉ)',
  })
  credits!: number;

  @Column({
    name: 'semester_id',
    type: 'varchar',
    comment: 'ID kì học',
    nullable: true,
  })
  semesterId!: string | null;

  @Type(() => SemesterEntity)
  @ManyToOne(() => SemesterEntity, { nullable: true })
  @JoinColumn({ name: 'semester_id' })
  semester!: SemesterEntity | null;

  @Column({
    name: 'description',
    type: 'text',
    nullable: true,
    comment: 'Mô tả môn học',
  })
  description?: string;

  @Exclude()
  @ApiHideProperty()
  @Column({
    name: 'faculty_department_id',
    nullable: true,
    comment: 'ID khoa phụ trách học phần này',
  })
  facultyDepartmentId!: string | null;

  @Type(() => FacultyDepartmentEntity)
  @ManyToOne(() => FacultyDepartmentEntity)
  @JoinColumn({ name: 'faculty_department_id' })
  facultyDepartment!: FacultyDepartmentEntity;

  @Exclude()
  @ApiHideProperty()
  @Column({
    name: 'subject_id',
    nullable: true,
    comment: 'ID bộ môn phụ trách học phần này',
  })
  subjectId!: string | null;

  @Type(() => SubjectEntity)
  @ManyToOne(() => SubjectEntity)
  @JoinColumn({ name: 'subject_id' })
  subject!: SubjectEntity;
}
