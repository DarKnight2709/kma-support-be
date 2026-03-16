import { ApiHideProperty } from '@nestjs/swagger';
import { Exclude, Type } from 'class-transformer';
import { ProjectBatchEntity } from 'src/database/entities/project-batch.entity';
import { Column, Entity, JoinColumn, ManyToOne } from 'typeorm';
import { AuditableEntity } from '../base/auditable.entity';
import { AcademicYearEntity } from './academic-years.entity';
import { EducationalSystemEntity } from './educational-system.entity';
import { SemesterEntity } from './semester.entity';
import { VisitingLecturerEntity } from './visiting-lecturer.entity';

export enum ContractNumberType {
  // Mời giảng
  INVITATION = 'Mời giảng',
  // Đồ án
  PROJECT = 'Đồ án',
}

@Entity('tbl_contract_numbers')
export class ContractNumberEntity extends AuditableEntity {
  @Column({ name: 'contract_number', comment: 'Số hợp đồng' })
  contractNumber!: number;

  @Column({ name: 'liquidation_number', comment: 'Số thanh lý' })
  liquidationNumber!: number;

  @Column({
    name: 'first_character',
    comment: 'Ký tự đầu',
    default: '',
    length: 50,
  })
  firstCharacter?: string;

  @Column({
    name: 'type',
    type: 'enum',
    enum: ContractNumberType,
    enumName: 'contract_number_type_enum',
    nullable: false,
    comment: 'Loại số hợp đồng',
    default: ContractNumberType.INVITATION,
  })
  type!: ContractNumberType;

  @Column({
    name: 'last_character',
    comment: 'Ký tự cuối',
    default: '',
    length: 50,
  })
  lastCharacter?: string;

  @Column({
    name: 'project_batch_id',
    comment: 'ID đợt đồ án',
    nullable: true,
  })
  projectBatchId!: string;

  @ManyToOne(() => ProjectBatchEntity)
  @JoinColumn({ name: 'project_batch_id' })
  projectBatch!: ProjectBatchEntity;

  @Exclude()
  @ApiHideProperty()
  @Column({
    name: 'visiting_lecturer_id',
    nullable: true,
    comment: 'ID giảng viên mời',
  })
  visitingLecturerId!: string;

  @Type(() => VisitingLecturerEntity)
  @ManyToOne(() => VisitingLecturerEntity)
  @JoinColumn({ name: 'visiting_lecturer_id' })
  visitingLecturer!: VisitingLecturerEntity;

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

  @Exclude()
  @ApiHideProperty()
  @Column({ name: 'academic_year_id', comment: 'ID năm học' })
  academicYearId!: string;

  @Type(() => AcademicYearEntity)
  @ManyToOne(() => AcademicYearEntity)
  @JoinColumn({ name: 'academic_year_id' })
  academicYear!: AcademicYearEntity;

  @Exclude()
  @ApiHideProperty()
  @Column({ name: 'educational_system_id', comment: 'ID hệ đào tạo' })
  educationalSystemId!: string;

  @Type(() => EducationalSystemEntity)
  @ManyToOne(() => EducationalSystemEntity)
  @JoinColumn({ name: 'educational_system_id' })
  educationalSystem!: EducationalSystemEntity;
}
