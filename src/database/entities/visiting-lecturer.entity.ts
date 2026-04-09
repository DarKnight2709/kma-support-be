import { ApiHideProperty } from '@nestjs/swagger';
import { Exclude } from 'class-transformer';
import { ApprovalStatus } from 'src/shared/enums/approval-status';
import { Column, Entity, JoinColumn, ManyToOne, OneToMany, Relation } from 'typeorm';
import { PersonInfoEntity } from '../base/person-info.entity';
import { ContractNumberEntity } from './contract-number.entity';
import { ProfessionalRankEntity } from './professional-rank.entity';
import { ProjectEntity } from './project.entity';
import { StandardEntity } from './standard.entity';
import { SubjectEntity } from 'src/database/entities/subject.entity';

@Entity('tbl_visiting_lecturers')
export class VisitingLecturerEntity extends PersonInfoEntity {
  @Column({
    name: 'approval',
    type: 'int',
    default: 0,
    comment: 'Trạng thái duyệt (0: Chưa duyệt, 1: Khoa duyệt, 2: Đào tạo duyệt, 3: Học viện duyệt)',
  })
  approval!: number;

  @Column({
    name: 'approval_status',
    type: 'enum',
    enum: ApprovalStatus,
    default: ApprovalStatus.PENDING,
    enumName: 'approval_status_enum',
    comment: 'Trạng thái duyệt (pending: Chưa duyệt, approved: Đã duyệt, rejected: Từ chối)',
  })
  approvalStatus!: ApprovalStatus;

  @Column({
    name: 'training_approved',
    type: 'boolean',
    default: false,
    comment: 'Đào tạo duyệt',
  })
  trainingApproved: boolean;

  @Column({
    name: 'faculty_approved',
    type: 'boolean',
    default: false,
    comment: 'Khoa duyệt',
  })
  facultyApproved: boolean;

  @Column({
    name: 'academy_approved',
    type: 'boolean',
    default: false,
    comment: 'Học viện duyệt',
  })
  academyApproved: boolean;

  @Column({
    name: 'notes',
    type: 'text',
    nullable: true,
    comment: 'Ghi chú',
  })
  notes: string;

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
