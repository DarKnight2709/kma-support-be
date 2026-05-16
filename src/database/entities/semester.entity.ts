import { AbstractEntity } from 'src/database/base/abstract.entity';
import { AcademicYearEntity } from 'src/database/entities/academic-years.entity';
import { EntityStatus } from 'src/shared/enums/entity-status';
import { Column, Entity, JoinColumn, ManyToOne, Unique } from 'typeorm';

@Entity('tbl_semesters')
@Unique(['name', 'academicYearId'])
export class SemesterEntity extends AbstractEntity {
  @Column({
    name: 'name',
    comment: 'Tên kì học',
  })
  name!: string;

  @Column({
    name: 'academic_year_id',
    type: 'uuid',
    comment: 'ID năm học',
  })
  academicYearId!: string;

  @ManyToOne(() => AcademicYearEntity, { nullable: false })
  @JoinColumn({ name: 'academic_year_id' })
  academicYear!: AcademicYearEntity;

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
