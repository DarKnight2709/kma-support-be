import { ApiHideProperty } from '@nestjs/swagger';
import { Exclude } from 'class-transformer';
import {
  Column,
  Entity,
  JoinColumn,
  ManyToMany,
  ManyToOne,
  OneToMany,
} from 'typeorm';
import { FileUploadResponseDto } from '../../modules/files/files.dto';
import { Gender } from '../../shared/enums/gender.enum';
import { AuditableEntity } from '../base/auditable.entity';
import { AcademicCredentialsEntity } from './academic-credentials.entity';
import { ContractNumberEntity } from './contract-number.entity';
import { FacultyDepartmentEntity } from './faculty-department.entity';
import { ProfessionalRankEntity } from './professional-rank.entity';
import { ProjectEntity } from './project.entity';
import { ScientificResearchEntity } from './scientific-research.entity';
import { StandardEntity } from './standard.entity';
import { SubjectEntity } from './subject.entity';
import { UserEntity } from './user.entity';

@Entity('tbl_visiting_lecturers')
export class VisitingLecturerEntity extends AuditableEntity {
  @Column({ name: 'full_name', comment: 'Họ và tên' })
  fullName!: string;

  @Column({
    name: 'code',
    unique: true,
    length: 50,
    comment: 'Mã giảng viên mời duy nhất',
  })
  code!: string;

  @Column({
    name: 'academy_code',
    length: 50,
    comment: 'Mã nhân viên trong học viện',
    default: '',
  })
  academyCode: string;

  @Column({
    name: 'gender',
    type: 'enum',
    enum: Gender,
    enumName: 'gender_enum',
    comment: 'Giới tính',
    default: Gender.OTHER,
  })
  gender!: Gender;

  @Column({
    name: 'date_of_birth',
    type: 'timestamptz',
    nullable: true,
    comment: 'Ngày sinh',
  })
  dateOfBirth?: Date;

  @Column({
    name: 'phone',
    length: 20,
    nullable: true,
    comment: 'Số điện thoại',
  })
  phone?: string;

  @Column({
    name: 'email',
    length: 255,
    nullable: true,
    comment: 'Địa chỉ email',
  })
  email?: string;

  @Column({
    name: 'work_place',
    type: 'text',
    nullable: true,
    comment: 'Nơi công tác',
  })
  workPlace?: string;

  @Column({
    name: 'citizen_id',
    length: 50,
    comment: 'Căn cước công dân',
    nullable: true,
  })
  citizenId?: string;

  @Column({
    name: 'citizen_id_issue_date',
    type: 'timestamptz',
    nullable: true,
    comment: 'Ngày cấp CCCD',
  })
  citizenIdIssueDate?: Date;

  @Column({
    name: 'citizen_id_issue_place',
    length: 255,
    nullable: true,
    comment: 'Nơi cấp CCCD',
  })
  citizenIdIssuePlace?: string;

  @Column({
    name: 'citizen_id_front',
    type: 'jsonb',
    nullable: true,
    comment: 'Tệp hình ảnh CCCD trước',
  })
  citizenIdFront?: FileUploadResponseDto;

  @Column({
    name: 'citizen_id_back',
    type: 'jsonb',
    nullable: true,
    comment: 'Tệp hình ảnh CCCD sau',
  })
  citizenIdBack?: FileUploadResponseDto;

  @Column({
    name: 'citizen_id_address',
    type: 'text',
    nullable: true,
    comment: 'Địa chỉ trên CCCD',
  })
  citizenIdAddress?: string;

  @Column({
    name: 'current_address',
    type: 'text',
    nullable: true,
    comment: 'Địa chỉ hiện tại',
  })
  currentAddress?: string;

  @Column({
    type: 'boolean',
    name: 'is_military',
    default: false,
    comment: 'Thuộc quân đội',
  })
  isMilitary: boolean;

  @Column({
    type: 'boolean',
    name: 'is_retired',
    default: false,
    comment: 'Đã nghỉ hưu',
  })
  isRetired: boolean;

  @Column({
    type: 'boolean',
    name: 'are_teaching',
    default: true,
    comment: 'Tình trạng giảng dạy',
  })
  areTeaching: boolean;

  @Column({
    type: 'decimal',
    name: 'salary_coefficient',
    default: 0,
    comment: 'Hệ số lương',
  })
  salaryCoefficient: number;

  @Column({
    type: 'decimal',
    name: 'salary',
    default: 0,
    comment: 'Lương',
  })
  salary: number;

  @Column({
    type: 'varchar',
    name: 'position',
    default: '',
    comment: 'Chức vụ',
  })
  position: string;

  @Column({
    name: 'bank_account',
    nullable: true,
    comment: 'Số tài khoản',
  })
  bankAccount: string;

  @Column({
    name: 'bank_name',
    nullable: true,
    comment: 'Tên ngân hàng',
  })
  bankName: string;

  @Column({
    name: 'bank_branch',
    nullable: true,
    comment: 'Chi nhánh',
  })
  bankBranch: string;

  @Column({
    name: 'tax_code',
    nullable: true,
    comment: 'Mã số thuế',
  })
  taxCode: string;

  @Column({
    name: 'profile_file',
    type: 'jsonb',
    nullable: true,
    comment: 'Tệp lí lịch cá nhân',
  })
  profileFile: FileUploadResponseDto;

  @Column({
    name: 'highest_degree',
    type: 'jsonb',
    nullable: true,
    comment: 'Bằng cấp cao nhất',
  })
  highestDegree: FileUploadResponseDto;

  @Column({
    name: 'qr_code',
    type: 'jsonb',
    nullable: true,
    comment: 'Mã QR code chuyển khoản ngân hàng',
  })
  qrCode: FileUploadResponseDto;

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

  @ApiHideProperty()
  @Exclude()
  @Column({
    type: 'varchar',
    name: 'subject_id',
    nullable: true,
    comment: 'Bộ môn (null nếu thuộc khoa)',
  })
  subjectId: string | null;

  @ManyToOne(() => SubjectEntity)
  @JoinColumn({ name: 'subject_id' })
  subject: SubjectEntity;

  @ApiHideProperty()
  @Exclude()
  @Column({
    type: 'varchar',
    name: 'academic_credential_id',
    comment: 'ID học hàm/học vị',
  })
  academicCredentialId: string;

  @ManyToOne(() => AcademicCredentialsEntity)
  @JoinColumn({ name: 'academic_credential_id' })
  academicCredential: AcademicCredentialsEntity;

  @Exclude()
  @ApiHideProperty()
  @Column({
    type: 'varchar',
    name: 'faculty_department_id',
    comment: 'ID khoa/phòng ban',
  })
  facultyDepartmentId: string;

  @ManyToOne(() => FacultyDepartmentEntity)
  @JoinColumn({ name: 'faculty_department_id' })
  facultyDepartment: FacultyDepartmentEntity;

  @ManyToOne(() => UserEntity, (user) => user.id)
  @JoinColumn({ name: 'created_by_id' })
  createdBy: UserEntity;

  @ManyToOne(() => UserEntity, (user) => user.id)
  @JoinColumn({ name: 'updated_by_id' })
  updatedBy: UserEntity;

  @OneToMany(() => StandardEntity, (standard) => standard.firstVisitingLecturer)
  firstVisitingStandards: StandardEntity[];

  @OneToMany(
    () => StandardEntity,
    (standard) => standard.secondVisitingLecturer,
  )
  secondVisitingStandards: StandardEntity[];

  @OneToMany(() => ProjectEntity, (project) => project.firstVisitingLecturer)
  firstVisitingProjects: ProjectEntity[];

  @OneToMany(() => ProjectEntity, (project) => project.secondVisitingLecturer)
  secondVisitingProjects: ProjectEntity[];

  @OneToMany(
    () => ContractNumberEntity,
    (contractNumber) => contractNumber.visitingLecturer,
  )
  contractNumbers: ContractNumberEntity[];

  @ManyToMany(
    () => ScientificResearchEntity,
    (scientificResearch) => scientificResearch.externalMainAuthors,
    {
      onDelete: 'CASCADE',
    },
  )
  externalMainScientificResearches: ScientificResearchEntity[];

  @ManyToMany(
    () => ScientificResearchEntity,
    (scientificResearch) => scientificResearch.externalMembers,
    {
      onDelete: 'CASCADE',
    },
  )
  externalMembersScientificResearches: ScientificResearchEntity[];

  @ApiHideProperty()
  @Exclude()
  @Column({
    type: 'varchar',
    name: 'professional_rank_id',
    comment: 'ID hạng chứ danh nghề nghiệp',
  })
  professionalRankId: string;

  @ManyToOne(() => ProfessionalRankEntity)
  @JoinColumn({ name: 'professional_rank_id' })
  professionalRank: ProfessionalRankEntity;
}
