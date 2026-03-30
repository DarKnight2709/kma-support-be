import { Column, Entity, Unique } from 'typeorm';
import { AbstractEntity } from 'src/database/base/abstract.entity';

@Entity('tbl_professional_ranks')
@Unique(['name'])
export class ProfessionalRankEntity extends AbstractEntity {
  @Column({
    type: 'varchar',
    nullable: false,
    comment: 'Hạng chứ danh nghề nghiệp',
  })
  name!: string;

  @Column({
    type: 'varchar',
    default: '',
    comment: 'Mô tả',
  })
  description!: string;
}
