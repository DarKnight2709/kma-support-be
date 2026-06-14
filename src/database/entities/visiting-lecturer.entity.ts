import { SubjectEntity } from 'src/database/entities/subject.entity';
import { Column, Entity, JoinColumn, ManyToOne, OneToMany, OneToOne, Relation } from 'typeorm';
import { PersonInfoEntity } from '../base/person-info.entity';
import { ApprovalWorkflowInstanceEntity } from './approval-workflow-instance.entity';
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

  @Column({
    name: 'supplement_token_hash',
    type: 'varchar',
    length: 64,
    nullable: true,
    comment: 'Hash token link bổ sung thông tin',
  })
  supplementTokenHash: string | null;

  @Column({
    name: 'supplement_expires_at',
    type: 'timestamptz',
    nullable: true,
    comment: 'Thời gian hết hạn link bổ sung thông tin',
  })
  supplementExpiresAt: Date | null;

  @Column({
    name: 'supplement_submitted_at',
    type: 'timestamptz',
    nullable: true,
    comment: 'Thời điểm giảng viên đã gửi bổ sung thông tin',
  })
  supplementSubmittedAt: Date | null;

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
