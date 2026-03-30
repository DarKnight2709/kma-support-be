import { ApiHideProperty } from '@nestjs/swagger';
import { Exclude } from 'class-transformer';
import { Column } from 'typeorm';
import { AbstractEntity } from 'src/database/base/abstract.entity';

export abstract class AuditableEntity extends AbstractEntity {
  @Exclude()
  @ApiHideProperty()
  @Column({
    type: 'uuid',
    name: 'created_by_id',
    nullable: true,
    comment: 'Người tạo',
  })
  createdById: string;

  @Exclude()
  @ApiHideProperty()
  @Column({
    type: 'uuid',
    name: 'updated_by_id',
    nullable: true,
    comment: 'Người cập nhật',
  })
  updatedById: string;
}
