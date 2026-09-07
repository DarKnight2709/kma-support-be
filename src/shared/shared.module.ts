import { HttpModule } from '@nestjs/axios';
import { Global, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';
import { Client } from 'minio';
import { ClsModule } from 'nestjs-cls';
import envConfig from 'src/configs/env.config';
import { CommonsModule } from 'src/modules/commons/commons.module';
import { SettingsModule } from 'src/modules/settings/settings.module';
import { AssignLecturerService } from 'src/shared/services/assign-lecturer.service';
import { ApprovalWorkflowController } from './controllers/approval-workflow.controller';
import { MINIO_TOKEN } from './decorators/minio.decorator';
import { ApiExceptionFilter } from './filters/api-exception.filter';
import { ApiValidationPipe } from './pipes/validation.pipe';
import { ApprovalWorkflowService } from './services/approval-workflow.service';
import { ConfigService } from './services/config.service';
import { CookieAuthService } from './services/cookie-auth.service';
import { HashingService } from './services/hashing.service';
import { MinioService } from './services/minio.service';
import { RsaKeyManager } from './utils/RsaKeyManager';
import { REDIS_CLIENT, RedisProvider } from 'src/redis/redis.provider';

const services = [
  ConfigService,
  HashingService,
  RsaKeyManager,
  MinioService,
  AssignLecturerService,
  CookieAuthService,
  ApprovalWorkflowService,
];

@Global()
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [envConfig],
    }),
    ClsModule.forRoot({
      global: true,
      middleware: { mount: true },
    }),
    HttpModule,
    SettingsModule,
    CommonsModule,
  ],
  controllers: [ApprovalWorkflowController],
  providers: [
    ...services,
    RedisProvider,
    {
      provide: APP_FILTER,
      useClass: ApiExceptionFilter,
    },
    {
      provide: APP_PIPE,
      useClass: ApiValidationPipe,
    },
    {
      inject: [ConfigService],
      provide: MINIO_TOKEN,
      useFactory: async (configService: ConfigService): Promise<Client> => {
        return new Client({
          endPoint: configService.get('MINIO_HOST'),
          port: configService.get('MINIO_USE_SSL') === 'true' ? undefined : configService.get('MINIO_PORT'),
          accessKey: configService.get('MINIO_ACCESSKEY'),
          secretKey: configService.get('MINIO_SECRETKEY'),
          useSSL: configService.get('MINIO_USE_SSL') === 'true',
        });
      },
    },
  ],
  exports: [...services, MINIO_TOKEN, REDIS_CLIENT, RedisProvider],
})
export class SharedModule {}
