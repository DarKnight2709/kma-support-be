import { Column, Entity, JoinColumn, ManyToOne, Unique } from 'typeorm';
import { AuditableEntity } from '../base/auditable.entity';
import { AcademicCredentialsEntity } from './academic-credentials.entity';
import { EducationalSystemEntity } from './educational-system.entity';
import { ProfessionalRankEntity } from './professional-rank.entity';

@Entity('tbl_lecture_invitation_money')
@Unique([
  'academicCredentialId',
  'educationalSystemId',
  'professionalRankId',
  'salaryCoefficientAbove',
  'money',
])
export class LectureInvitationMoneyEntity extends AuditableEntity {
  @Column({
    name: 'money',
    type: 'decimal',
    nullable: false,
    comment: 'Số tiền mời giảng',
  })
  money!: number;

  @Column({
    name: 'salary_coefficient_above',
    type: 'decimal',
    nullable: false,
    comment: 'Hệ số lương trên',
    default: 0,
  })
  salaryCoefficientAbove!: number;

  @Column({
    name: 'educational_system_id',
    nullable: true,
    comment: 'ID hệ đào tạo',
  })
  educationalSystemId!: string;

  @ManyToOne(() => EducationalSystemEntity)
  @JoinColumn({ name: 'educational_system_id' })
  educationalSystem!: EducationalSystemEntity;

  @Column({
    name: 'academic_credential_id',
    nullable: true,
    comment: 'ID học hàm/học vị',
  })
  academicCredentialId!: string;

  @ManyToOne(() => AcademicCredentialsEntity)
  @JoinColumn({ name: 'academic_credential_id' })
  academicCredential!: AcademicCredentialsEntity;

  @Column({
    name: 'professional_rank_id',
    nullable: true,
    default: null,
    comment: 'ID hạng chứ danh nghề nghiệp',
  })
  professionalRankId!: string | null;

  @ManyToOne(() => ProfessionalRankEntity)
  @JoinColumn({ name: 'professional_rank_id' })
  professionalRank!: ProfessionalRankEntity;
}
