import { IsEnum, IsNotEmpty } from 'class-validator';
import { SettingsKeyEnum } from '../../../database/entities/settings.entity';

export class CreateSettingDto {
  @IsEnum(SettingsKeyEnum)
  @IsNotEmpty()
  key!: SettingsKeyEnum;

  @IsNotEmpty()
  value!: any;
}
