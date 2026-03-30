import { ApiHideProperty } from '@nestjs/swagger';
import { Exclude } from 'class-transformer';
import { Column, Entity, JoinColumn, ManyToOne, Relation } from 'typeorm';
import { AuditableEntity } from '../base/auditable.entity';
import { FacultyDepartmentEntity } from './faculty-department.entity';
import { UserEntity } from './user.entity';

@Entity('tbl_subjects')
export class SubjectEntity extends AuditableEntity {
  @Column({ type: 'varchar', unique: true, comment: 'Mã bộ môn' })
  code: string;

  @Column({ type: 'varchar', comment: 'Tên bộ môn' })
  name: string;

  @Column({ type: 'varchar', default: '', comment: 'Mô tả' })
  description?: string;

  @Exclude()
  @ApiHideProperty()
  @Column({ name: 'faculty_department_id', comment: 'ID khoa/phòng ban' })
  facultyDepartmentId: string;

  @ManyToOne(() => FacultyDepartmentEntity)
  @JoinColumn({ name: 'faculty_department_id' })
  facultyDepartment: FacultyDepartmentEntity;

  @Exclude()
  @ApiHideProperty()
  @Column({
    name: 'head_of_department_id',
    nullable: true,
    comment: 'ID trưởng khoa/phòng ban',
  })
  headOfDepartmentId?: string | null;

  @ManyToOne(() => UserEntity, { nullable: true })
  @JoinColumn({ name: 'head_of_department_id' })
  headOfDepartment: Relation<UserEntity>;
}
