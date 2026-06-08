import { Type } from 'class-transformer';
import { TeachingAssignmentType, TeachingRole } from 'src/shared/enums/teaching-assignment.enum';
import { Column, Entity, JoinColumn, ManyToOne } from 'typeorm';
import { AbstractEntity } from '../base/abstract.entity';
import { ProjectEntity } from './project.entity';
import { StandardEntity } from './standard.entity';
import { UserEntity } from './user.entity';
import { VisitingLecturerEntity } from './visiting-lecturer.entity';

@Entity('tbl_teaching_assignments')
export class TeachingAssignmentsEntity extends AbstractEntity {
  @Column({
    name: 'type',
    type: 'enum',
    enum: TeachingAssignmentType,
    enumName: 'teaching_assignment_type_enum',
    comment: 'Loại phân công giảng dạy',
  })
  type: TeachingAssignmentType;

  @Column({
    name: 'role',
    type: 'enum',
    enum: TeachingRole,
    enumName: 'teaching_role_enum',
    comment: 'Vai trò trong phân công giảng dạy',
  })
  role: TeachingRole;

  @Column({
    name: 'visiting_lecturer_id',
    nullable: true,
    comment: 'ID giảng viên mời nếu là giảng viên mời',
  })
  visitingLecturerId!: string | null;

  @Type(() => VisitingLecturerEntity)
  @ManyToOne(() => VisitingLecturerEntity, {
    nullable: true,
  })
  @JoinColumn({ name: 'visiting_lecturer_id' })
  visitingLecturer!: VisitingLecturerEntity | null;

  @Column({
    name: 'lecturer_id',
    nullable: true,
    comment: 'ID giảng viên cơ hữu nếu là giảng viên cơ hữu',
  })
  lecturerId!: string | null;

  @Type(() => UserEntity)
  @ManyToOne(() => UserEntity, {
    nullable: true,
  })
  @JoinColumn({ name: 'lecturer_id' })
  lecturer!: UserEntity | null;

  @ManyToOne(() => StandardEntity, (standard) => standard.teachingAssignments, {
    onDelete: 'CASCADE',
    nullable: true,
    orphanedRowAction: 'delete',
  })
  @JoinColumn({ name: 'standard_id' })
  standard: StandardEntity | null;

  @Column({ name: 'standard_id', nullable: true })
  standardId: string | null;

  @ManyToOne(() => ProjectEntity, (project) => project.teachingAssignments, {
    onDelete: 'CASCADE',
    nullable: true,
    orphanedRowAction: 'delete',
  })
  @JoinColumn({ name: 'project_id' })
  project: ProjectEntity | null;

  @Column({ name: 'project_id', nullable: true })
  projectId: string | null;

  standardHours: number = 0;
}
