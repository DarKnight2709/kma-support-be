import { AbstractEntity } from 'src/database/base/abstract.entity';
import { Column, Entity, JoinColumn, ManyToOne, Unique } from 'typeorm';
import { BuildingEntity } from './building.entity';

@Entity('tbl_classrooms')
@Unique(['name', 'buildingId'])
export class ClassroomEntity extends AbstractEntity {
  @Column({
    name: 'name',
    type: 'varchar',
    nullable: false,
    comment: 'Tên phòng học',
  })
  name!: string;

  @Column({
    name: 'type',
    type: 'varchar',
    nullable: false,
    comment: 'Loại phòng học',
  })
  type!: string;

  @Column({
    name: 'description',
    type: 'text',
    default: '',
    comment: 'Mô tả',
  })
  description!: string;

  @Column({
    name: 'building_id',
    nullable: false,
    comment: 'ID tòa nhà',
  })
  buildingId!: string;

  @ManyToOne(() => BuildingEntity, { onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'building_id' })
  building!: BuildingEntity;
}
