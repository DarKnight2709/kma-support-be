import { AuditableEntity } from 'src/database/base/auditable.entity';
import { AcademicYearEntity } from 'src/database/entities/academic-years.entity';
import { EntityStatus } from 'src/shared/enums/entity-status';
import { Column, Entity, JoinColumn, ManyToOne, Unique } from 'typeorm';

@Entity('tbl_project_batches')
@Unique(['name', 'academicYearId'])
export class ProjectBatchEntity extends AuditableEntity {
  @Column({
    name: 'name',
    type: 'varchar',
    nullable: false,
    comment: 'Tên đợt đồ án',
  })
  name!: string;

  @Column({
    name: 'academic_year_id',
    type: 'uuid',
    nullable: false,
    comment: 'ID năm học',
  })
  academicYearId!: string;

  @ManyToOne(() => AcademicYearEntity)
  @JoinColumn({ name: 'academic_year_id' })
  academicYear!: AcademicYearEntity;

  @Column({
    name: 'status',
    type: 'enum',
    enum: EntityStatus,
    enumName: 'entity_status_enum',
    default: EntityStatus.OPEN,
    comment: 'Trạng thái đợt đồ án (locked: đóng, open: mở)',
  })
  status!: EntityStatus;
}
