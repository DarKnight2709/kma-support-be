import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { IRequest } from '../types';

export type CurrentPermissionType = IRequest['permission'];

export const CurrentPermission = createParamDecorator(
  (data: unknown, ctx: ExecutionContext): CurrentPermissionType => {
    const request = ctx.switchToHttp().getRequest();
    return request.permission as CurrentPermissionType;
  },
);
