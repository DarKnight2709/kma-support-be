import { ApiProperty } from '@nestjs/swagger';
import { Column, Entity } from 'typeorm';
import { AbstractEntity } from 'src/database/base/abstract.entity';

@Entity('tbl_academic_credentials')
export class AcademicCredentialsEntity extends AbstractEntity {
  @ApiProperty({
    description: 'Tên học hàm/học vị',
    example: 'Học hàm/học vị',
  })
  @Column({
    type: 'varchar',
    nullable: false,
    unique: true,
    comment: 'Tên học hàm/học vị',
  })
  name: string;

  @ApiProperty({
    description: 'Mô tả',
    example: 'Mô tả',
  })
  @Column({ type: 'varchar', nullable: true, default: '', comment: 'Mô tả' })
  description: string;
}
