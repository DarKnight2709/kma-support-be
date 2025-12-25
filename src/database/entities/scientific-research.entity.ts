import { ScientificResearchMember } from 'src/modules/scientific-research/scientific-research.dto';
import {
  Column,
  Entity,
  JoinColumn,
  JoinTable,
  ManyToMany,
  ManyToOne,
} from 'typeorm';
import { AuditableEntity } from '../base/auditable.entity';
import { AcademicYearEntity } from './academic-years.entity';
import { FacultyDepartmentEntity } from './faculty-department.entity';
import { ScientificResearchTypesEntity } from './scientific-research-types.entity';
import { UserEntity } from './user.entity';

export const ResultEnum = {
  PASS: 'Đạt',
  GOOD: 'Giỏi',
  EXCELLENT: 'Xuất sắc',
} as const;

export type ResultEnum = (typeof ResultEnum)[keyof typeof ResultEnum];

@Entity('tbl_scientific_research')
export class ScientificResearchEntity extends AuditableEntity {
  @Column({ name: 'name', comment: 'Tên nghiên cứu' })
  name: string;

  @Column({ name: 'type_id', comment: 'Loại nghiên cứu' })
  typeId: string;

  @ManyToOne(() => ScientificResearchTypesEntity, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'type_id' })
  type: ScientificResearchTypesEntity;

  @ManyToMany(() => AcademicYearEntity, { onDelete: 'CASCADE' })
  @JoinTable({
    name: 'tbl_scientific_research_academic_years',
    joinColumn: { name: 'scientific_research_id', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'academic_year_id', referencedColumnName: 'id' },
  })
  academicYears: AcademicYearEntity[];

  @ManyToOne(() => FacultyDepartmentEntity)
  @JoinColumn({ name: 'faculty_department_id' })
  facultyDepartment: FacultyDepartmentEntity;

  @ManyToMany(() => UserEntity, (user) => user.mainScientificResearches, {
    onDelete: 'CASCADE',
  })
  @JoinTable({
    name: 'tbl_scientific_research_main_authors',
    joinColumn: { name: 'scientific_research_id', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'user_id', referencedColumnName: 'id' },
  })
  mainAuthors: UserEntity[];

  @Column({
    name: 'external_main_authors',
    type: 'jsonb',
    nullable: false,
    default: '[]',
    comment: 'Các tác giả ngoài trường',
  })
  externalMainAuthors: ScientificResearchMember[];

  @ManyToMany(() => UserEntity, (user) => user.memberScientificResearches, {
    onDelete: 'CASCADE',
  })
  @JoinTable({
    name: 'tbl_scientific_research_members',
    joinColumn: { name: 'scientific_research_id', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'user_id', referencedColumnName: 'id' },
  })
  members: UserEntity[];

  @Column({
    name: 'external_members',
    type: 'jsonb',
    nullable: false,
    default: '[]',
    comment: 'Các thành viên ngoài trường',
  })
  externalMembers: ScientificResearchMember[];

  @Column({
    name: 'faculty_department_id',
    nullable: true,
    comment: 'ID khoa/phòng ban',
  })
  facultyDepartmentId?: string;

  @Column({
    name: 'dynamic_fields',
    type: 'jsonb',
    nullable: true,
    comment: 'Các trường động tùy theo loại nghiên cứu khoa học',
  })
  dynamicFields?: Record<string, any>;
}
