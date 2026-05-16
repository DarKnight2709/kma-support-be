import { AbstractEntity } from 'src/database/base/abstract.entity';
import { Column, Entity } from 'typeorm';

@Entity('tbl_academic_credentials')
export class AcademicCredentialsEntity extends AbstractEntity {
  @Column({
    type: 'varchar',
    nullable: false,
    unique: true,
    comment: 'Tên học hàm/học vị',
  })
  name: string;

  @Column({ type: 'varchar', nullable: true, default: '', comment: 'Mô tả' })
  description: string;
}
