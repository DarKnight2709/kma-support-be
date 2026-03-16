import { AuditableEntity } from 'src/database/base/auditable.entity';
import { AcademicYearEntity } from 'src/database/entities/academic-years.entity';
import { EntityStatus } from 'src/shared/enums/entity-status';
import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  Tree,
  TreeChildren,
  TreeLevelColumn,
  TreeParent,
  Unique,
} from 'typeorm';

@Tree('closure-table')
@Entity('tbl_semesters')
@Unique(['name', 'academicYearId'])
export class SemesterEntity extends AuditableEntity {
  @Column({
    name: 'name',
    comment: 'Tên kì học',
  })
  name!: string;

  @TreeLevelColumn()
  @Column({
    name: 'level',
    default: 0,
    comment: 'Cấp độ của kì học',
  })
  level!: number;

  @Column({
    type: 'varchar',
    name: 'parent_id',
    nullable: true,
    comment: 'ID của kì học cha',
  })
  parentId?: string | null;

  @TreeChildren({ cascade: true })
  children: SemesterEntity[];

  @TreeParent({ onDelete: 'CASCADE' })
  @JoinColumn({ name: 'parent_id' })
  parent!: SemesterEntity | null;

  @Column({
    name: 'academic_year_id',
    type: 'uuid',
    nullable: true,
    comment: 'ID năm học (bắt buộc cho level 0, null cho level 1)',
  })
  academicYearId!: string | null;

  @ManyToOne(() => AcademicYearEntity, { nullable: true })
  @JoinColumn({ name: 'academic_year_id' })
  academicYear!: AcademicYearEntity | null;

  @Column({
    name: 'status',
    type: 'enum',
    enum: EntityStatus,
    enumName: 'entity_status_enum',
    default: EntityStatus.OPEN,
    comment: 'Trạng thái kì học (locked: đóng, open: mở)',
  })
  status!: EntityStatus;
}
