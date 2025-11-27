import { SettingsKey } from '../../../database/entities/settings.entity';

export class SettingsResponseDto {
  id!: string;
  key!: SettingsKey;
  value!: any;
  createdAt?: Date;
  updatedAt?: Date;
}
