import { ApiHideProperty } from '@nestjs/swagger';
import { Exclude } from 'class-transformer';
import { SubjectEntity } from 'src/database/entities/subject.entity';
import { Column, Entity, JoinColumn, ManyToOne, OneToMany, OneToOne, Relation } from 'typeorm';
import { PersonInfoEntity } from '../base/person-info.entity';
import { ApprovalWorkflowInstanceEntity } from './approval-workflow-instance.entity';
import { ContractNumberEntity } from './contract-number.entity';
import { ProfessionalRankEntity } from './professional-rank.entity';
import { ProjectEntity } from './project.entity';
import { StandardEntity } from './standard.entity';

@Entity('tbl_visiting_lecturers')
export class VisitingLecturerEntity extends PersonInfoEntity {
  @Column({
    name: 'notes',
    type: 'text',
    nullable: true,
    comment: 'Ghi chú',
  })
  notes: string;

  @OneToOne(() => ApprovalWorkflowInstanceEntity, {
    nullable: true,
    createForeignKeyConstraints: false,
  })
  @JoinColumn({ name: 'id', referencedColumnName: 'resourceId' })
  approvalWorkflowInstance?: ApprovalWorkflowInstanceEntity | null;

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

  @OneToMany(() => StandardEntity, (standard) => standard.firstVisitingLecturer)
  firstVisitingStandards: StandardEntity[];

  @OneToMany(() => StandardEntity, (standard) => standard.secondVisitingLecturer)
  secondVisitingStandards: StandardEntity[];

  @OneToMany(() => ProjectEntity, (project) => project.firstVisitingLecturer)
  firstVisitingProjects: ProjectEntity[];

  @OneToMany(() => ProjectEntity, (project) => project.secondVisitingLecturer)
  secondVisitingProjects: ProjectEntity[];

  @OneToMany(() => ContractNumberEntity, (contractNumber) => contractNumber.visitingLecturer)
  contractNumbers: ContractNumberEntity[];

  @ApiHideProperty()
  @Exclude()
  @Column({
    type: 'varchar',
    name: 'professional_rank_id',
    comment: 'ID hạng chức danh nghề nghiệp',
  })
  professionalRankId: string;

  @ManyToOne(() => ProfessionalRankEntity)
  @JoinColumn({ name: 'professional_rank_id' })
  professionalRank: ProfessionalRankEntity;
}
