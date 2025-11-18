import { Column, Entity, Index, ManyToMany } from 'typeorm';
import { HttpMethod } from '../../shared/enums/http-method.enum';
import { AuditableEntity } from '../base/auditable.entity';
import { RoleEntity } from './role.entity';

@Entity('tbl_permissions')
@Index(['path', 'method'], { unique: true })
export class PermissionEntity extends AuditableEntity {
  @Column({ type: 'varchar' })
  name: string;

  @Column({ type: 'varchar', default: '' })
  description: string;

  @Column({ type: 'varchar' })
  path: string;

  @Column({ type: 'enum', enum: HttpMethod })
  method: HttpMethod;

  @Column({ type: 'varchar' })
  module: string;

  @ManyToMany(() => RoleEntity, (role) => role.permissions, {
    onDelete: 'CASCADE',
  })
  roles: RoleEntity[];
}
