import { Column, JoinColumn, JoinTable, ManyToMany, ManyToOne } from 'typeorm';
import { AuditableEntity } from '../base/auditable.entity';
import { AcademicYearEntity } from './academic-years.entity';
import { FacultyDepartmentEntity } from './faculty-department.entity';
import { ScientificResearchTypesEntity } from './scientific-research-types.entity';
import { UserEntity } from './user.entity';

export type ScientificResearchMember = {
  id: string;
  fullName: string;
  workUnit: string;
};

export const ResultEnum = {
  PASS: 'Đạt',
  GOOD: 'Giỏi',
  EXCELLENT: 'Xuất sắc',
} as const;

export type ResultEnum = (typeof ResultEnum)[keyof typeof ResultEnum];

export class ScientificResearchEntity extends AuditableEntity {
  @Column({ name: 'name', comment: 'Tên nghiên cứu' })
  name: string;

  @Column({
    name: 'result',
    type: 'enum',
    enum: ResultEnum,
    enumName: 'scientific_research_result_enum',
    default: ResultEnum.PASS,
    comment: 'Kết quả nghiên cứu',
  })
  result: ResultEnum;

  @Column({ name: 'type_id', comment: 'Loại nghiên cứu' })
  typeId: string;

  @Column({ name: 'decision_number', comment: 'Số quyết định' })
  decisionNumber: string;

  @ManyToOne(() => ScientificResearchTypesEntity)
  @JoinColumn({ name: 'type_id' })
  type: ScientificResearchTypesEntity;

  @ManyToMany(() => AcademicYearEntity, { onDelete: 'CASCADE' })
  @JoinTable({ name: 'tbl_scientific_research_academic_years' })
  academicYears: AcademicYearEntity[];

  @ManyToOne(() => FacultyDepartmentEntity)
  @JoinColumn({ name: 'faculty_department_id' })
  facultyDepartment: FacultyDepartmentEntity;

  @ManyToMany(() => UserEntity, { onDelete: 'CASCADE' })
  @JoinTable({ name: 'tbl_scientific_research_main_authors' })
  mainAuthors: UserEntity[];

  @ManyToMany(() => UserEntity, { onDelete: 'CASCADE' })
  @JoinTable({ name: 'tbl_scientific_research_members' })
  members: UserEntity[];

  @Column({
    name: 'external_members',
    type: 'jsonb',
    comment: 'Thành viên ngoài học viện (không phải nhân viên học viện)',
  })
  externalMembers: ScientificResearchMember[];
}
