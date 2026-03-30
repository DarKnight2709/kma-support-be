import { Module } from '@nestjs/common';
import { BackupService } from './backup.service';
import { BackupController } from './backup.controller';
import { MulterModule } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { BackupGateway } from './backup.gateway';

@Module({
  imports: [MulterModule.register({ storage: memoryStorage() })],
  controllers: [BackupController],
  providers: [BackupService, BackupGateway],
})
export class BackupModule {}
