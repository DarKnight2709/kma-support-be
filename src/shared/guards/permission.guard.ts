import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { VERSION_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import { IS_PROTECTED_KEY } from '../decorators/protected.decorator';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { SystemRole } from '../enums/system-role';
import { ConfigService } from '../services/config.service';
import { IRequest } from '../types';
import buildFullPath from '../utils/buildFullPath';

@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly configService: ConfigService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // Endpoint public thì không cần kiểm tra permission
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    // Endpoint protected thì không cần kiểm tra permission (protected là có jwt nhưng không cần permission guard)
    const isProtected = this.reflector.getAllAndOverride<boolean>(
      IS_PROTECTED_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (isPublic || isProtected) {
      return true;
    }

    const request = context.switchToHttp().getRequest<IRequest>();
    const user = request.user;

    // Set giá trị mặc định cho permission và isAdmin
    request.permission = {
      id: '',
      name: '',
      method: '',
      path: '',
      module: '',
      scope: [],
      fullFacultyDepartmentIds: [],
    };
    request.isAdmin = false;

    // Nếu có role hệ thống thì không cần kiểm tra permission (role hệ thống có quyền truy cập tất cả)
    const hasSystemRole = user.roles.some(
      (role) => role.isSystemRole && role.name === SystemRole.ADMIN,
    );
    if (hasSystemRole) {
      request.isAdmin = true;
      return true;
    }

    // Xử lý cho sub admin role (role này có quyền thao tác ở tất cả các khoa/phòng ban nhưng vẫn cần kiểm tra permission)
    const hasSubAdminRole = user.roles.some(
      (role) => role.isSystemRole && role.name === SystemRole.SUB_ADMIN,
    );
    if (hasSubAdminRole) {
      request.isAdmin = true;
    }

    const apiPrefix = this.configService.get('API_PREFIX');
    const defaultApiVersion = this.configService.get('API_DEFAULT_VERSION');
    const apiVersion = this.reflector.getAllAndOverride<string>(
      VERSION_METADATA,
      [context.getHandler(), context.getClass()],
    );

    // Danh sách permission (bao gồm scope)
    const permissionsSetWithScope = new Map<
      string,
      {
        id: string;
        name: string;
        path: string;
        method: string;
        module: string;
        scope: Set<string>;
      }
    >();

    const fullFacultyDepartmentIds = new Set<string>(
      user.facultyDepartmentId ? [user.facultyDepartmentId] : [],
    );

    for (const role of user.roles) {
      for (const permission of role.permissions) {
        const permissionKey = `${permission.path}-${permission.method}`;
        const permissionExists = permissionsSetWithScope.get(permissionKey);
        if (!permissionExists) {
          permissionsSetWithScope.set(permissionKey, {
            id: permission.id,
            name: permission.name,
            path: permission.path,
            method: permission.method,
            module: permission.module,
            scope: new Set<string>(
              role.scopeFacultyDepartmentId
                ? [role.scopeFacultyDepartmentId]
                : [user.facultyDepartmentId],
            ),
          });
          if (role.scopeFacultyDepartmentId) {
            fullFacultyDepartmentIds.add(role.scopeFacultyDepartmentId);
          }
        } else {
          if (role.scopeFacultyDepartmentId) {
            permissionExists.scope.add(role.scopeFacultyDepartmentId);
            fullFacultyDepartmentIds.add(role.scopeFacultyDepartmentId);
          } else {
            permissionExists.scope.add(user.facultyDepartmentId);
          }
        }
      }
    }

    const version = apiVersion || defaultApiVersion;
    const defaultPath = buildFullPath(apiPrefix, `v${String(version)}`);
    const pathSerialized = request.route.path.replace(defaultPath, '');

    const hasPermission = permissionsSetWithScope.get(
      `${pathSerialized}-${request.method}`,
    );

    if (!hasPermission) {
      throw new ForbiddenException(
        'Bạn không có quyền thực hiện hành động này',
      );
    }

    // Gán permission vào request để sử dụng trong controller nếu cần
    request.permission = {
      ...hasPermission,
      scope: Array.from(hasPermission.scope) || [],
      fullFacultyDepartmentIds: Array.from(fullFacultyDepartmentIds) || [],
    };

    return true;
  }
}
