import { AuditableEntity } from 'src/database/base/auditable.entity';
import { Column, Entity } from 'typeorm';
import { Gender } from 'src/shared/enums/gender.enum';
import { FileUploadResponseDto } from 'src/modules/files/files.dto';

export enum ContractType {
  // Mời giảng
  INVITATION = 'Mời giảng',
  // Đồ án
  PROJECT = 'Đồ án',
}

@Entity('tbl_contracts')
export class ContractEntity extends AuditableEntity {
  @Column({ name: 'full_name', comment: 'Họ và tên', nullable: false })
  fullName!: string;

  @Column({
    name: 'code',
    nullable: false,
    length: 50,
    comment: 'Mã nhân viên duy nhất',
  })
  code!: string;

  @Column({
    name: 'academy_code',
    length: 50,
    comment: 'Mã nhân viên trong học viện',
    default: '',
    nullable: true,
  })
  academyCode: string;

  @Column({
    name: 'type',
    type: 'enum',
    enum: ContractType,
    enumName: 'contract_type_enum',
    nullable: false,
    comment: 'Loại hợp đồng',
    default: ContractType.INVITATION,
  })
  type!: ContractType;

  @Column({
    name: 'gender',
    type: 'enum',
    enum: Gender,
    enumName: 'gender_enum',
    comment: 'Giới tính',
    default: Gender.OTHER,
    nullable: true,
  })
  gender!: Gender;

  @Column({
    name: 'citizen_id',
    length: 50,
    comment: 'Căn cước công dân',
    default: '',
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
    default: '',
    comment: 'Nơi cấp CCCD',
    nullable: true,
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
    default: '',
    comment: 'Địa chỉ trên CCCD',
    nullable: true,
  })
  citizenIdAddress?: string;

  @Column({
    name: 'current_address',
    type: 'text',
    default: '',
    comment: 'Địa chỉ hiện tại',
    nullable: true,
  })
  currentAddress?: string;

  @Column({
    type: 'decimal',
    name: 'salary_coefficient',
    default: 0,
    comment: 'Hệ số lương',
  })
  salaryCoefficient: number;

  @Column({
    type: 'varchar',
    name: 'position',
    default: '',
    comment: 'Chức vụ',
    nullable: true,
  })
  position: string;

  @Column({
    name: 'bank_account',
    default: '',
    comment: 'Số tài khoản',
    nullable: true,
  })
  bankAccount: string;

  @Column({
    name: 'bank_name',
    default: '',
    comment: 'Tên ngân hàng',
    nullable: true,
  })
  bankName: string;

  @Column({
    name: 'bank_branch',
    default: '',
    comment: 'Chi nhánh',
    nullable: true,
  })
  bankBranch: string;

  @Column({
    name: 'tax_code',
    default: '',
    comment: 'Mã số thuế',
  })
  taxCode: string;

  @Column({
    name: 'education_system',
    nullable: false,
    comment: 'Hệ đào tạo',
  })
  educationSystem: string;

  @Column({
    name: 'academic_credential',
    nullable: false,
    comment: 'Học hàm học vị',
  })
  academicCredential: string;

  @Column({
    name: 'phone',
    length: 20,
    nullable: true,
    default: '',
    comment: 'Số điện thoại',
  })
  phone: string;

  @Column({
    name: 'email',
    length: 255,
    nullable: true,
    default: '',
    comment: 'Địa chỉ email',
  })
  email: string;

  @Column({
    name: 'faculty_department',
    nullable: false,
    comment: 'Khoa phòng ban',
  })
  facultyDepartment: string;

  @Column({
    name: 'semester',
    nullable: false,
    comment: 'Học kỳ',
    default: '',
  })
  semester: string;

  @Column({
    name: 'project_batch',
    nullable: false,
    comment: 'Đợt đồ án',
    default: '',
  })
  projectBatch: string;

  @Column({
    name: 'yearCode',
    nullable: false,
    comment: 'Năm học',
  })
  yearCode: string;

  @Column({
    name: 'lecturer_invitation_money',
    type: 'int',
    nullable: false,
    comment: 'Tiền mời giảng',
  })
  lecturerInvitationMoney: number;

  @Column({
    type: 'decimal',
    precision: 20,
    scale: 2,
    nullable: false,
    name: 'standard_hours',
    comment: 'Số giờ giảng dạy',
  })
  standardHours: number;

  @Column({
    type: 'int',
    name: 'gross',
    nullable: false,
    comment: 'Tiền trước thuế',
  })
  gross: number;

  @Column({
    type: 'int',
    name: 'tax',
    nullable: false,
    comment: 'Tiền thuế',
  })
  tax: number;

  @Column({
    type: 'int',
    name: 'net',
    nullable: false,
    comment: 'Tiền sau thuế',
  })
  net: number;

  @Column({
    name: 'start_date',
    type: 'date',
    comment: 'Ngày bắt đầu',
  })
  startDate: Date;

  @Column({
    name: 'end_date',
    type: 'date',
    comment: 'Ngày kết thúc',
  })
  endDate: Date;
}
