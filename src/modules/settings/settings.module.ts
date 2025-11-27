import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SettingsEntity } from '../../database/entities/settings.entity';
import { SettingsHelperService } from './settings-helper.service';
import { SettingsController } from './settings.controller';
import { SettingsService } from './settings.service';

@Module({
  imports: [TypeOrmModule.forFeature([SettingsEntity])],
  controllers: [SettingsController],
  providers: [SettingsService, SettingsHelperService],
  exports: [SettingsService, SettingsHelperService],
})
export class SettingsModule {}
