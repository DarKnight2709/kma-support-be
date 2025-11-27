import { SETTINGS_DEFAULT_VALUES } from 'src/modules/settings/constants/settings.constants';
import { DataSource } from 'typeorm';
import {
  SETTINGS_KEYS,
  SettingsEntity,
} from '../database/entities/settings.entity';

/**
 * Script để khởi tạo các cấu hình hệ thống mặc định
 * Chạy: npx ts-node src/script/init-settings.ts
 */
async function initializeSettings() {
  const dataSource = new DataSource({
    type: 'postgres',
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432'),
    username: process.env.DB_USERNAME,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    entities: ['src/database/entities/**/*.entity.ts'],
    synchronize: false,
  });

  try {
    await dataSource.initialize();
    console.log('✅ Kết nối cơ sở dữ liệu thành công');

    const settingsRepository = dataSource.getRepository(SettingsEntity);

    // Khởi tạo các cấu hình mặc định
    for (const [key, value] of Object.entries(SETTINGS_DEFAULT_VALUES)) {
      const settingsKey = SETTINGS_KEYS[key as keyof typeof SETTINGS_KEYS];

      const existing = await settingsRepository.findOne({
        where: { key: settingsKey },
      });

      if (!existing) {
        const setting = settingsRepository.create({
          key: settingsKey,
          value,
        });
        await settingsRepository.save(setting);
        console.log(
          `✅ Tạo cấu hình: ${settingsKey} = ${JSON.stringify(value)}`,
        );
      } else {
        console.log(`⏭️  Cấu hình đã tồn tại: ${settingsKey}`);
      }
    }

    console.log('✅ Khởi tạo cấu hình hệ thống thành công');
  } catch (error) {
    console.error('❌ Lỗi:', error);
    process.exit(1);
  } finally {
    await dataSource.destroy();
  }
}

initializeSettings();
