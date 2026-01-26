import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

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
export class SettingsEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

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

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' })
  updatedAt!: Date;
}
