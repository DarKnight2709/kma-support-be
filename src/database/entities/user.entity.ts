import { ApiHideProperty } from '@nestjs/swagger';
import { Exclude } from 'class-transformer';
import { Column, Entity, JoinColumn, JoinTable, ManyToMany, ManyToOne, OneToMany, Relation } from 'typeorm';
import { PersonInfoEntity } from '../base/person-info.entity';
import { ExemptionPercentageEntity } from './exemption-percentage.entity';
import { RoleEntity } from './role.entity';
import { ScientificResearchEntity } from './scientific-research.entity';
import { SubjectEntity } from 'src/database/entities/subject.entity';
import { TeachingAssignmentsEntity } from './teaching-assignments.entity';

@Entity('tbl_users')
export class UserEntity extends PersonInfoEntity {
  @Column({ type: 'varchar', unique: true, comment: 'Tên đăng nhập' })
  username: string;

  @Exclude()
  @ApiHideProperty()
  @Column({ type: 'varchar', comment: 'Mật khẩu' })
  password: string;

  @Column({
    type: 'varchar',
    name: 'subject_id',
    nullable: true,
    comment: 'Bộ môn (null nếu thuộc khoa)',
  })
  subjectId: string | null;

  @ManyToOne(() => SubjectEntity)
  @JoinColumn({ name: 'subject_id' })
  subject: Relation<SubjectEntity>;

  @Column({
    name: 'exemption_percentage_id',
    comment: 'Phần trăm miễn giảm',
    nullable: true,
  })
  exemptionPercentageId: string | null;

  @ManyToOne(() => ExemptionPercentageEntity)
  @JoinColumn({ name: 'exemption_percentage_id' })
  exemptionPercentage: ExemptionPercentageEntity;

  @OneToMany(() => TeachingAssignmentsEntity, (teachingAssignment) => teachingAssignment.lecturer)
  teachingAssignments: TeachingAssignmentsEntity[];

  @ManyToMany(() => RoleEntity, (role) => role.users, {
    onDelete: 'CASCADE',
  })
  @JoinTable({ name: 'tbl_user_roles' })
  roles: RoleEntity[];

  @ManyToMany(() => ScientificResearchEntity, (scientificResearch) => scientificResearch.mainAuthors, {
    onDelete: 'CASCADE',
  })
  mainScientificResearches: ScientificResearchEntity[];

  @ManyToMany(() => ScientificResearchEntity, (scientificResearch) => scientificResearch.members, {
    onDelete: 'CASCADE',
  })
  memberScientificResearches: ScientificResearchEntity[];
}
