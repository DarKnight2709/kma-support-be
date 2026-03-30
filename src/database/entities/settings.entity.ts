import { Column, Entity } from 'typeorm';
import { AbstractEntity } from 'src/database/base/abstract.entity';

export const SETTINGS_KEYS = {
  CROWDED_CLASS_COEFFICIENT: 'crowded_class_coefficient',
  STANDARD_NUMBER_OF_PERIODS: 'standard_number_of_periods',
  OVERTIME_COEFFICIENT: 'overtime_coefficient',
  DEFAULT_SETTING: 'default_setting',
  STANDARD_HOURS_RATIO: 'standard_hours_ratio',
  TAX_SETTING: 'tax_setting',
} as const;

export type SettingsKey = (typeof SETTINGS_KEYS)[keyof typeof SETTINGS_KEYS];

@Entity('tbl_settings')
export class SettingsEntity extends AbstractEntity {
  @Column({
    type: 'enum',
    enum: SETTINGS_KEYS,
    enumName: 'settings_key_enum',
    unique: true,
    nullable: false,
    comment: 'Khóa cài đặt',
  })
  key!: SettingsKey;

  @Column({ type: 'jsonb', nullable: false, comment: 'Giá trị cài đặt' })
  value!: any;
}
