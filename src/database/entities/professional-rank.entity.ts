import { Column, Entity, Unique } from 'typeorm';
import { AuditableEntity } from '../base/auditable.entity';

@Entity('tbl_professional_ranks')
@Unique(['name'])
export class ProfessionalRankEntity extends AuditableEntity {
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
