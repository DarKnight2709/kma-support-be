import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { RoleEntity } from 'src/database/entities/role.entity';

export interface CurrentUserType {
  id: string;
  username: string;
  facultyDepartmentId: string;
  fullName: string;
  roles: RoleEntity[];
  code: string;
}

export const CurrentUser = createParamDecorator(
  (data: unknown, ctx: ExecutionContext): CurrentUserType => {
    const request = ctx.switchToHttp().getRequest();
    return request.user;
  },
);
