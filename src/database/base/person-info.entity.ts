import { ApiHideProperty, ApiProperty } from '@nestjs/swagger';
import { Exclude } from 'class-transformer';
import { FileUploadResponseDto } from 'src/modules/files/files.dto';
import { Gender } from 'src/shared/enums/gender.enum';
import { ColumnNumericTransformer } from 'src/shared/utils/column-numeric-transformer';
import {
  Column,
  CreateDateColumn,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
  VersionColumn,
} from 'typeorm';
import { AcademicCredentialsEntity } from '../entities/academic-credentials.entity';
import { FacultyDepartmentEntity } from '../entities/faculty-department.entity';

export abstract class PersonInfoEntity {
  @ApiProperty({
    description: 'ID của đối tượng',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'full_name', comment: 'Họ và tên' })
  fullName!: string;

  @Column({
    name: 'code',
    unique: true,
    length: 50,
    comment: 'Mã nhân viên duy nhất',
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
    transformer: ColumnNumericTransformer,
  })
  salaryCoefficient!: number;

  @Column({
    type: 'decimal',
    name: 'salary',
    default: 0,
    comment: 'Lương',
    transformer: ColumnNumericTransformer,
  })
  salary!: number;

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
    type: 'varchar',
    name: 'academic_credential_id',
    comment: 'ID học hàm/học vị',
  })
  academicCredentialId: string;

  @ManyToOne(() => AcademicCredentialsEntity)
  @JoinColumn({ name: 'academic_credential_id' })
  academicCredential: AcademicCredentialsEntity;

  @Column({
    type: 'varchar',
    name: 'faculty_department_id',
    comment: 'ID khoa/phòng ban',
  })
  facultyDepartmentId: string;

  @ManyToOne(() => FacultyDepartmentEntity)
  @JoinColumn({ name: 'faculty_department_id' })
  facultyDepartment: FacultyDepartmentEntity;

  @Exclude()
  @ApiHideProperty()
  @VersionColumn()
  version: number;

  @ApiProperty({
    description: 'Ngày tạo',
    example: '2021-01-01T00:00:00.000Z',
  })
  @CreateDateColumn({
    type: 'timestamptz',
    name: 'created_at',
    comment: 'Ngày tạo',
  })
  createdAt: Date;

  @ApiProperty({
    description: 'Ngày cập nhật',
    example: '2021-01-01T00:00:00.000Z',
  })
  @UpdateDateColumn({
    type: 'timestamptz',
    name: 'updated_at',
    comment: 'Ngày cập nhật',
  })
  updatedAt: Date;
}
