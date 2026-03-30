import { ClsStore } from 'nestjs-cls';
import { IRequest } from 'src/shared/types';

export interface AuditContext {
  user?: IRequest['user'];
  ipAddress?: string;
  userAgent?: string;
  requestId?: string;
  httpMethod?: string;
  endpoint?: string;
  metadata?: any;
}

export interface MyClsStore extends ClsStore {
  auditContext: AuditContext;
}
