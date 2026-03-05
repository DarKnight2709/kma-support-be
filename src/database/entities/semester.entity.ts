import { AuditableEntity } from 'src/database/base/auditable.entity';
import { Column, Entity, JoinColumn, Tree, TreeChildren, TreeLevelColumn, TreeParent } from 'typeorm';

@Tree('closure-table')
@Entity('tbl_semesters')
export class SemesterEntity extends AuditableEntity {
  @Column({
    name: 'name',
    unique: true,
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
}
