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

    // Endpoint protected thì cần kiểm tra permission (protected là có jwt nhưng không cần permission guard)
    const isProtected = this.reflector.getAllAndOverride<boolean>(
      IS_PROTECTED_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (isPublic || isProtected) {
      return true;
    }

    const request = context.switchToHttp().getRequest<IRequest>();
    const user = request.user;

    // Nếu có role hệ thống thì không cần kiểm tra permission (role hệ thống có quyền truy cập tất cả)
    const hasSystemRole = user.roles.some((role) => role.isSystemRole);
    if (hasSystemRole) {
      return true;
    }

    const apiPrefix = this.configService.get('API_PREFIX');
    const defaultApiVersion = this.configService.get('API_DEFAULT_VERSION');
    const apiVersion = this.reflector.getAllAndOverride<string>(
      VERSION_METADATA,
      [context.getHandler(), context.getClass()],
    );

    // Kiểm tra user có quyền truy cập endpoint này không
    const permissions = user.roles.flatMap((role) => role.permissions);

    const version = apiVersion || defaultApiVersion;
    const defaultPath = buildFullPath(apiPrefix, `v${String(version)}`);
    const pathSerialized = request.route.path.replace(defaultPath, '');

    const hasPermission = permissions.some(
      (permission) =>
        permission.method === request.method &&
        permission.path === pathSerialized,
    );

    if (!hasPermission) {
      throw new ForbiddenException(
        'Bạn không có quyền thực hiện hành động này',
      );
    }

    return true;
  }
}
