import { ApiHideProperty } from '@nestjs/swagger';
import { Exclude } from 'class-transformer';
import { SubjectEntity } from 'src/database/entities/subject.entity';
import { Column, Entity, JoinColumn, ManyToOne, OneToMany, OneToOne, Relation } from 'typeorm';
import { PersonInfoEntity } from '../base/person-info.entity';
import { ApprovalWorkflowInstanceEntity } from './approval-workflow-instance.entity';
import { ContractNumberEntity } from './contract-number.entity';
import { ProfessionalRankEntity } from './professional-rank.entity';
import { TeachingAssignmentsEntity } from './teaching-assignments.entity';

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

  @OneToMany(() => TeachingAssignmentsEntity, (teachingAssignment) => teachingAssignment.visitingLecturer)
  teachingAssignments: TeachingAssignmentsEntity[];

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
