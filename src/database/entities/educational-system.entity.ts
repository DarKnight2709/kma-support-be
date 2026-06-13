import { AbstractEntity } from 'src/database/base/abstract.entity';
import { ColumnNumericTransformer } from 'src/shared/utils/column-numeric-transformer';
import { Column, Entity, Index, OneToMany } from 'typeorm';
import { FileUploadResponseDto } from '../../modules/files/files.dto';
import { EducationLevels } from '../../shared/enums/education-levels.enum';
import { Tuitions } from '../../shared/enums/tuitions.enum';
import { ProjectLecturerHoursEntity } from './project-lecturer-hours.entity';

@Entity('tbl_educational_systems')
@Index(['educationLevels', 'tuitions', 'studentCategory'], { unique: true })
export class EducationalSystemEntity extends AbstractEntity {
  @Column({
    name: 'code',
    type: 'simple-array',
    default: [],
    comment: 'Mã hệ đào tạo',
  })
  code!: string[];

  @Column({
    name: 'name_class',
    type: 'varchar',
    default: '',
    comment: 'Tên lớp',
  })
  nameClass!: string;

  @Column({
    name: 'count_lecturer',
    type: 'int',
    comment: 'Số giảng viên',
    default: 1,
  })
  countLecturer!: number;

  @Column({
    name: 'education_levels',
    type: 'enum',
    enum: EducationLevels,
    enumName: 'education_levels_enum',
    nullable: false,
    comment: 'Bậc đào tạo',
  })
  educationLevels!: EducationLevels;

  @Column({
    name: 'tuitions',
    type: 'enum',
    enum: Tuitions,
    enumName: 'tuitions_enum',
    nullable: false,
    comment: 'Học phí',
  })
  tuitions!: Tuitions;

  @Column({
    name: 'coefficient',
    type: 'decimal',
    default: 1.0,
    nullable: false,
    comment: 'Hệ số dùng tính số tiết quy chuẩn với các hệ đặc biệt (Cao học, ...)',
    transformer: ColumnNumericTransformer,
  })
  coefficient!: number;

  @Column({
    name: 'office_hours_coefficient',
    type: 'decimal',
    precision: 5,
    scale: 2,
    default: 1.0,
    nullable: false,
    comment: 'Hệ số giảng dạy trong giờ hành chính',
    transformer: ColumnNumericTransformer,
  })
  officeHoursCoefficient!: number;

  @Column({
    name: 'outside_office_hours_coefficient',
    type: 'decimal',
    precision: 5,
    scale: 2,
    default: 1.0,
    nullable: false,
    comment: 'Hệ số giảng dạy ngoài giờ hành chính',
    transformer: ColumnNumericTransformer,
  })
  outsideOfficeHoursCoefficient!: number;

  @Column({
    name: 'student_category',
    type: 'varchar',
    nullable: true,
    comment: 'Loại sinh viên',
  })
  studentCategory!: string;

  @Column({
    name: 'contract_form',
    type: 'jsonb',
    nullable: true,
    comment: 'Mẫu hợp đồng',
  })
  contractForm?: FileUploadResponseDto | null;

  @OneToMany(() => ProjectLecturerHoursEntity, (projectLecturerHours) => projectLecturerHours.educationalSystem)
  projectLecturerHours!: ProjectLecturerHoursEntity[];
}
