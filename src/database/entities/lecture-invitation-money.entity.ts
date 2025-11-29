import { Column, Entity, JoinColumn, ManyToOne, Unique } from 'typeorm';
import { AuditableEntity } from '../base/auditable.entity';
import { AcademicCredentialsEntity } from './academic-credentials.entity';
import { EducationalSystemEntity } from './educational-system.entity';

@Entity('tbl_lecture_invitation_money')
@Unique(['academicCredentialId', 'educationalSystemId'])
export class LectureInvitationMoneyEntity extends AuditableEntity {
  @Column({
    name: 'money',
    type: 'decimal',
    nullable: false,
    comment: 'Số tiền mời giảng',
  })
  money!: number;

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
}
