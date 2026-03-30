import { ApiHideProperty } from '@nestjs/swagger';
import { Exclude } from 'class-transformer';
import { Column, Entity, JoinColumn, JoinTable, ManyToMany, ManyToOne, OneToMany, Relation } from 'typeorm';
import { PersonInfoEntity } from '../base/person-info.entity';
import { ExemptionPercentageEntity } from './exemption-percentage.entity';
import { ProjectEntity } from './project.entity';
import { RoleEntity } from './role.entity';
import { ScientificResearchEntity } from './scientific-research.entity';
import { StandardEntity } from './standard.entity';
import { SubjectEntity } from 'src/database/entities/subject.entity';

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

  @OneToMany(() => StandardEntity, (standard) => standard.firstLecturer)
  firstLecturerStandards: StandardEntity[];

  @OneToMany(() => StandardEntity, (standard) => standard.secondLecturer)
  secondLecturerStandards: StandardEntity[];

  @OneToMany(() => ProjectEntity, (project) => project.firstLecturer)
  firstLecturerProjects: ProjectEntity[];

  @OneToMany(() => ProjectEntity, (project) => project.secondLecturer)
  secondLecturerProjects: ProjectEntity[];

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
