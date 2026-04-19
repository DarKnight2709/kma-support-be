import { Column, Entity, JoinColumn, ManyToOne } from 'typeorm';
import { EducationalSystemEntity } from './educational-system.entity';
import { AbstractEntity } from 'src/database/base/abstract.entity';

@Entity('tbl_project_lecturer_hours')
export class ProjectLecturerHoursEntity extends AbstractEntity {
  @Column({
    name: 'first_lecturer_hours',
    type: 'int',
    nullable: false,
    comment: 'Số giờ giảng viên đầu tiên',
    default: 0,
  })
  firstLecturerHours!: number;

  @Column({
    name: 'second_lecturer_hours',
    type: 'int',
    nullable: false,
    comment: 'Số giờ giảng viên thứ hai',
    default: 0,
  })
  secondLecturerHours!: number;

  @Column({
    name: 'educational_system_id',
    nullable: false,
    comment: 'ID hệ đào tạo',
    unique: true,
  })
  educationalSystemId!: string;

  @ManyToOne(() => EducationalSystemEntity, (educationalSystem) => educationalSystem.projectLecturerHours)
  @JoinColumn({ name: 'educational_system_id' })
  educationalSystem!: EducationalSystemEntity;
}
