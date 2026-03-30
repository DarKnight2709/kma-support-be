import { Injectable, Logger } from '@nestjs/common';
import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import * as jwt from 'jsonwebtoken';
import { JwtPayload } from 'jsonwebtoken';
import { randomUUID } from 'node:crypto';
import { Server, Socket } from 'socket.io';
import { RsaKeyManager } from 'src/shared/utils/RsaKeyManager';

type BackupV2OperationType = 'BACKUP' | 'RESTORE';
type BackupV2OperationResult = 'SUCCESS' | 'FAILED';

interface ActiveOperation {
  id: string;
  type: BackupV2OperationType;
  backupId?: string;
  startedAt: string;
}

@Injectable()
@WebSocketGateway({ namespace: '/backup' })
export class BackupGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer() server: Server;
  private readonly logger = new Logger(BackupGateway.name);
  private readonly EVENT_KEY = {
    GLOBAL_LOADING: 'backup_global_loading',
    OPERATION_EVENT: 'backup_operation',
  };
  private readonly activeOperations = new Map<string, ActiveOperation>();

  constructor(private readonly keyManager: RsaKeyManager) {}

  afterInit(server: Server) {
    server.use((socket: Socket & { data: any }, next) => {
      try {
        let token = socket.handshake.auth?.token || socket.handshake.headers?.authorization || null;

        if (typeof token === 'string' && token.startsWith('Bearer ')) {
          token = token.split(' ')[1];
        }

        if (!token) {
          return next(new Error('AUTHENTICATION_ERROR: Missing token'));
        }

        const payload = jwt.verify(token, this.keyManager.getPublicKeyAccess(), {
          algorithms: ['RS256'],
        }) as JwtPayload;

        const userId = payload?.sub as string | undefined;
        if (!userId) {
          return next(new Error('AUTHENTICATION_ERROR: Invalid token payload'));
        }

        socket.data.userId = userId;
        return next();
      } catch {
        return next(new Error('AUTHENTICATION_ERROR: Token invalid/expired'));
      }
    });

    this.logger.log('Backup-v2 websocket namespace initialized');
  }

  handleConnection(client: Socket) {
    this.logger.log(`Socket connected: ${client.id}`);
    this.emitGlobalLoadingState();
  }

  handleDisconnect(client: Socket) {
    this.logger.log(`Socket disconnected: ${client.id}`);
  }

  beginOperation(type: BackupV2OperationType, backupId?: string): string {
    const id = randomUUID();
    const operation: ActiveOperation = {
      id,
      type,
      backupId,
      startedAt: new Date().toISOString(),
    };

    this.activeOperations.set(id, operation);

    this.server.emit(this.EVENT_KEY.OPERATION_EVENT, {
      status: 'STARTED',
      operation,
      activeOperations: this.activeOperations.size,
      timestamp: new Date().toISOString(),
    });

    this.emitGlobalLoadingState();
    return id;
  }

  endOperation(
    operationId: string,
    result: BackupV2OperationResult,
    details?: { message?: string; backupId?: string },
  ) {
    const operation = this.activeOperations.get(operationId);
    if (!operation) {
      return;
    }

    this.activeOperations.delete(operationId);

    this.server.emit(this.EVENT_KEY.OPERATION_EVENT, {
      status: result,
      operation: {
        ...operation,
        backupId: details?.backupId ?? operation.backupId,
      },
      message: details?.message,
      activeOperations: this.activeOperations.size,
      timestamp: new Date().toISOString(),
    });

    this.emitGlobalLoadingState();
  }

  private emitGlobalLoadingState() {
    this.server.emit(this.EVENT_KEY.GLOBAL_LOADING, {
      isLoading: this.activeOperations.size > 0,
      activeOperations: this.activeOperations.size,
      operations: Array.from(this.activeOperations.values()),
      timestamp: new Date().toISOString(),
    });
  }
}
