import { Column, Entity, Index, ManyToMany } from 'typeorm';
import { HttpMethod } from '../../shared/enums/http-method.enum';
import { AuditableEntity } from '../base/auditable.entity';
import { RoleEntity } from './role.entity';

@Entity('tbl_permissions')
@Index(['path', 'method'], { unique: true })
export class PermissionEntity extends AuditableEntity {
  @Column({ type: 'varchar', comment: 'Tên quyền' })
  name: string;

  @Column({ type: 'varchar', default: '', comment: 'Mô tả' })
  description: string;

  @Column({ type: 'varchar', comment: 'Đường dẫn API' })
  path: string;

  @Column({
    type: 'enum',
    enum: HttpMethod,
    enumName: 'http_method_enum',
    comment: 'Phương thức HTTP',
  })
  method: HttpMethod;

  @Column({ type: 'varchar', comment: 'Module' })
  module: string;

  @ManyToMany(() => RoleEntity, (role) => role.permissions, {
    onDelete: 'CASCADE',
  })
  roles: RoleEntity[];
}
