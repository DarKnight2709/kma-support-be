import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import * as jwt from 'jsonwebtoken';
import { ClsService } from 'nestjs-cls';
import { UserEntity } from 'src/database/entities/user.entity';
import { AuditContext } from 'src/modules/audit-log/subscribers/audit-log.subscriber';
import { DataSource } from 'typeorm';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { MyClsStore } from '../interfaces/my-cls-store.interface';
import { IRequest } from '../types';
import { RsaKeyManager } from '../utils/RsaKeyManager';

export interface JwtPayload {
  sub: string;
  username: string;
  roles: string[];
  iat: number;
  exp: number;
}

@Injectable()
export class JwtGuard implements CanActivate {
  private readonly logger = new Logger(JwtGuard.name);

  constructor(
    private readonly keyManager: RsaKeyManager,
    private readonly reflector: Reflector,
    private readonly cls: ClsService<MyClsStore>,
    private readonly dataSource: DataSource,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<IRequest>();
    const token = this.extractTokenFromHeader(request);

    if (!token) {
      throw new UnauthorizedException('Vui lòng đăng nhập để tiếp tục');
    }

    try {
      const payload = jwt.verify(token, this.keyManager.getPublicKeyAccess(), {
        algorithms: ['RS256'],
      }) as JwtPayload;

      const user = await this.dataSource.getRepository(UserEntity).findOne({
        where: { id: payload.sub },
        select: {
          id: true,
          fullName: true,
          username: true,
          code: true,
          facultyDepartmentId: true,
          roles: {
            id: true,
            name: true,
            isActive: true,
            isSystemRole: true,
            scopeFacultyDepartmentId: true,
            scopeFacultyDepartment: {
              id: true,
              name: true,
            },
            permissions: {
              id: true,
              name: true,
              path: true,
              method: true,
              module: true,
            },
          },
          salaryCoefficient: true,
          salary: true,
          position: true,
          dateOfBirth: true,
          exemptionPercentageId: true,
          academicCredentialId: true,
          facultyDepartment: {
            id: true,
            name: true,
            code: true,
            isFaculty: true,
          },
          academicCredential: {
            id: true,
            name: true,
          },
          exemptionPercentage: {
            id: true,
            reason: true,
            percentage: true,
          },
        },
        relations: {
          roles: {
            scopeFacultyDepartment: true,
            permissions: true,
          },
          facultyDepartment: true,
          academicCredential: true,
          exemptionPercentage: true,
        },
        cache: {
          id: `user:${payload.sub}`,
          milliseconds: 3600000,
        },
      });

      if (!user) {
        throw new UnauthorizedException('Vui lòng đăng nhập để tiếp tục');
      }

      // Gán thông tin user vào request
      request.user = {
        id: payload.sub,
        username: payload.username,
        fullName: user.fullName,
        facultyDepartmentId: user.facultyDepartmentId,
        code: user.code,
        roles: user.roles,
        facultyDepartment: user.facultyDepartment ?? null,
        academicCredential: user.academicCredential ?? null,
        exemptionPercentage: user.exemptionPercentage ?? null,
        salaryCoefficient: user.salaryCoefficient ?? 0,
        salary: user.salary ?? 0,
        position: user.position ?? '',
        dateOfBirth: user.dateOfBirth ?? undefined,
      };

      const auditContext: AuditContext = {
        user: {
          id: payload.sub,
          username: payload.username,
          fullName: user.fullName,
          facultyDepartmentId: user.facultyDepartmentId,
          roles: user.roles,
          code: user.code,
          facultyDepartment: user.facultyDepartment ?? null,
          academicCredential: user.academicCredential ?? null,
          exemptionPercentage: user.exemptionPercentage ?? null,
          salaryCoefficient: user.salaryCoefficient ?? 0,
          salary: user.salary ?? 0,
          position: user.position ?? '',
          dateOfBirth: user.dateOfBirth ?? undefined,
        },
        ipAddress: request.ip,
        userAgent: request.get('user-agent'),
        httpMethod: request.method,
        endpoint: request.route.path,
      };

      this.cls.set('auditContext', auditContext);

      return true;
    } catch (error) {
      if (error instanceof jwt.TokenExpiredError) {
        throw new UnauthorizedException(
          'Token đã hết hạn, vui lòng đăng nhập lại',
        );
      } else if (error instanceof jwt.JsonWebTokenError) {
        throw new UnauthorizedException(
          'Token không hợp lệ, vui lòng đăng nhập lại',
        );
      } else if (error instanceof ForbiddenException) {
        throw error;
      } else if (error instanceof UnauthorizedException) {
        throw error;
      } else {
        this.logger.error('JWT verification failed:', error);
        throw new UnauthorizedException('Vui lòng đăng nhập để tiếp tục');
      }
    }
  }

  private extractTokenFromHeader(request: Request): string | undefined {
    const [type, token] = request.headers.authorization?.split(' ') ?? [];
    return type === 'Bearer' ? token : undefined;
  }
}
