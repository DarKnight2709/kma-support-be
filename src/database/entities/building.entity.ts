import { Column, Entity, OneToMany } from 'typeorm';
import { ClassroomEntity } from './classrooms.entity';
import { AbstractEntity } from 'src/database/base/abstract.entity';

@Entity('tbl_buildings')
export class BuildingEntity extends AbstractEntity {
  @Column({
    name: 'name',
    type: 'varchar',
    unique: true,
    nullable: false,
    comment: 'Tên tòa nhà',
  })
  name!: string;

  @Column({
    name: 'description',
    type: 'text',
    nullable: true,
    comment: 'Mô tả',
  })
  description?: string;

  @OneToMany(() => ClassroomEntity, (classroom) => classroom.building, {
    cascade: true,
  })
  classrooms!: ClassroomEntity[];
}
