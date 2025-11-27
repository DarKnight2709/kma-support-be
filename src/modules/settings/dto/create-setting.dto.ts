import { IsEnum, IsNotEmpty } from 'class-validator';
import {
  SETTINGS_KEYS,
  SettingsKey,
} from '../../../database/entities/settings.entity';

export class CreateSettingDto {
  @IsEnum(SETTINGS_KEYS)
  @IsNotEmpty()
  key!: SettingsKey;

  @IsNotEmpty()
  value!: any;
}
