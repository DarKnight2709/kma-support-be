import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { hasPermissions } from 'src/shared/constants/permissions';
import { PermissionMetadata, PERMISSIONS_KEY } from 'src/shared/decorators/permissions.decorator';
import { SKIP_PERMISSION_KEY } from 'src/shared/decorators/protected.decorator';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { SystemRole } from '../enums/system-role';
import { IRequest } from '../types';

@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // Endpoint public thì không cần kiểm tra permission
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const skipPermission = this.reflector.getAllAndOverride<boolean>(SKIP_PERMISSION_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic || skipPermission) {
      return true;
    }

    // Lấy permission từ reflector
    const metadata = this.reflector.getAllAndOverride<PermissionMetadata>(PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    // Nếu không có metadata thì không cần kiểm tra permission
    if (!metadata) {
      return true;
    }

    const { primary: requiredPermissions, relations: requiredRelations } = metadata;

    // Nếu có metadata nhưng không có permission và relation thì không cho phép truy cập
    if (requiredPermissions.length === 0 && requiredRelations.length === 0) {
      throw new ForbiddenException('Bạn không có quyền thực hiện hành động này');
    }

    const request = context.switchToHttp().getRequest<IRequest>();
    const user = request.user;

    // Set giá trị mặc định cho permission và isAdmin
    request.permission = {
      scope: [],
    };
    request.isAdmin = false;

    // Nếu có role hệ thống thì không cần kiểm tra permission (role hệ thống có quyền truy cập tất cả)
    const hasSystemRole = user.roles.some((role) => role.isSystemRole && role.name === SystemRole.ADMIN);
    if (hasSystemRole) {
      request.isAdmin = true;
      return true;
    }

    // Xử lý cho sub admin role (role này có quyền thao tác ở tất cả các khoa/phòng ban nhưng vẫn cần kiểm tra permission)
    const hasSubAdminRole = user.roles.some((role) => role.isSystemRole && role.name === SystemRole.SUB_ADMIN);
    if (hasSubAdminRole) {
      request.isAdmin = true;
    }

    // Lấy ra id của tất cả các khoa có quyền truy cập endpoint này
    const scope = new Set<string>([user.facultyDepartmentId]);
    for (const role of user.roles) {
      if (hasPermissions({ userPermissions: role.permissions, requiredPermissions: requiredPermissions })) {
        if (role.scopeFacultyDepartmentId) {
          scope.add(role.scopeFacultyDepartmentId);
        }
      }
    }

    if (
      !hasPermissions({
        userPermissions: user.roles.flatMap((role) => role.permissions),
        requiredPermissions: [...requiredPermissions, ...requiredRelations],
      })
    ) {
      throw new ForbiddenException('Bạn không có quyền thực hiện hành động này');
    }

    // Gán permission vào request để sử dụng trong controller nếu cần
    request.permission = {
      scope: Array.from(scope) || [],
    };

    return true;
  }
}
