import { IsEnum, IsNotEmpty } from 'class-validator';
import { SettingsKey } from '../../../database/entities/settings.entity';

export class CreateSettingDto {
  @IsEnum(SettingsKey)
  @IsNotEmpty()
  key!: SettingsKey;

  @IsNotEmpty()
  value!: any;
}
