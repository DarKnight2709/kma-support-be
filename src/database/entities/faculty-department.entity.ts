import { Column, Entity } from 'typeorm';
import { AuditableEntity } from '../base/auditable.entity';

@Entity('tbl_faculty_departments')
export class FacultyDepartmentEntity extends AuditableEntity {
  @Column({ type: 'varchar', unique: true, comment: 'Mã khoa/Phòng ban' })
  code: string;

  @Column({ type: 'varchar', comment: 'Tên khoa/Phòng ban' })
  name: string;

  @Column({ type: 'varchar', comment: 'Ký hiệu khoa/Phòng ban', default: '' })
  symbol: string;

  @Column({ type: 'varchar', default: '', comment: 'Mô tả' })
  description?: string;

  @Column({
    type: 'boolean',
    name: 'is_faculty',
    default: false,
    comment: 'Là khoa (true) hay phòng ban (false)',
  })
  isFaculty: boolean;
}
