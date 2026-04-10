import { SettingsKeyEnum } from '../../../database/entities/settings.entity';

export class SettingsResponseDto {
  id!: string;
  key!: SettingsKeyEnum;
  value!: any;
  createdAt?: Date;
  updatedAt?: Date;
}
