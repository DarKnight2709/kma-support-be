import { ProjectBatchEntity } from 'src/database/entities/project-batch.entity';
import { SemesterEntity } from 'src/database/entities/semester.entity';
import { EntityStatus } from 'src/shared/enums/entity-status';
import { Column, Entity, OneToMany } from 'typeorm';
import { AbstractEntity } from 'src/database/base/abstract.entity';

@Entity('tbl_academic_years')
export class AcademicYearEntity extends AbstractEntity {
  @Column({
    name: 'year_code',
    length: 20,
    unique: true,
    comment: 'Mã năm học (VD: 2023-2024)',
  })
  yearCode!: string;

  @Column({
    name: 'status',
    type: 'enum',
    enum: EntityStatus,
    enumName: 'entity_status_enum',
    default: EntityStatus.OPEN,
    comment: 'Trạng thái năm học (locked: đóng, open: mở)',
  })
  status!: EntityStatus;

  @OneToMany(() => ProjectBatchEntity, (projectBatch) => projectBatch.academicYear)
  projectBatches!: ProjectBatchEntity[];

  @OneToMany(() => SemesterEntity, (semester) => semester.academicYear)
  semesters!: SemesterEntity[];
}
