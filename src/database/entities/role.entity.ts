import { ApiHideProperty } from '@nestjs/swagger';
import { Exclude } from 'class-transformer';
import { PermissionValue } from 'src/shared/constants/permissions';
import { Column, Entity, JoinColumn, ManyToMany, ManyToOne } from 'typeorm';
import { AuditableEntity } from '../base/auditable.entity';
import { FacultyDepartmentEntity } from './faculty-department.entity';
import { UserEntity } from './user.entity';

@Entity('tbl_roles')
export class RoleEntity extends AuditableEntity {
  @Column({ type: 'varchar', unique: true, comment: 'Tên vai trò' })
  name: string;

  @Column({
    type: 'varchar',
    name: 'description',
    default: '',
    comment: 'Mô tả',
  })
  description: string;

  @Column({
    type: 'boolean',
    name: 'is_active',
    default: true,
    comment: 'Trạng thái hoạt động',
  })
  isActive: boolean;

  @Column({
    type: 'boolean',
    name: 'is_system_role',
    default: false,
    comment: 'Là vai trò hệ thống',
  })
  isSystemRole: boolean;

  @ApiHideProperty()
  @Exclude()
  @Column({
    name: 'scope_faculty_department_id',
    nullable: true,
    comment: 'ID khoa phạm vi áp dụng',
  })
  scopeFacultyDepartmentId: string | null;

  @ManyToOne(() => FacultyDepartmentEntity)
  @JoinColumn({ name: 'scope_faculty_department_id' })
  scopeFacultyDepartment: FacultyDepartmentEntity | null;

  @Column({
    type: 'jsonb',
    name: 'permissions',
    default: [],
    comment: 'Quyền của vai trò',
  })
  permissions: PermissionValue[];

  @ManyToMany(() => UserEntity, (user) => user.roles, {
    onDelete: 'CASCADE',
  })
  users: UserEntity[];
}
