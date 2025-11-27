import { Injectable } from '@nestjs/common';
import { SETTINGS_KEYS } from '../../database/entities/settings.entity';
import { SETTINGS_DEFAULT_VALUES } from './constants/settings.constants';
import { CrowdedClassCoefficient } from './dto/crowded-class-coefficient.dto';
import { StandardLectureHoursDto } from './dto/standard-lecture-hours.dto';
import { SettingsService } from './settings.service';

/**
 * Service wrapper để dễ dàng truy cập các cấu hình cụ thể
 * Giúp tránh phải nhập giá trị key dưới dạng string
 */
@Injectable()
export class SettingsHelperService {
  constructor(private readonly settingsService: SettingsService) {}

  /**
   * Lấy hệ số lớp đông
   */
  async getCrowdedClassCoefficient(): Promise<CrowdedClassCoefficient[]> {
    const value = await this.settingsService.getSettingValue(
      SETTINGS_KEYS.CROWDED_CLASS_COEFFICIENT,
    );
    return value ?? SETTINGS_DEFAULT_VALUES.CROWDED_CLASS_COEFFICIENT;
  }

  /**
   * Cập nhật hệ số lớp đông
   */
  async setCrowdedClassCoefficient(
    value: CrowdedClassCoefficient[],
  ): Promise<void> {
    await this.settingsService.upsertSetting({
      key: SETTINGS_KEYS.CROWDED_CLASS_COEFFICIENT,
      value,
    });
  }

  /**
   * Lấy số tiết định mức
   */
  async getStandardNumberOfPeriods(): Promise<StandardLectureHoursDto> {
    const value = await this.settingsService.getSettingValue(
      SETTINGS_KEYS.STANDARD_NUMBER_OF_PERIODS,
    );
    return value ?? SETTINGS_DEFAULT_VALUES.STANDARD_NUMBER_OF_PERIODS;
  }

  /**
   * Cập nhật số tiết định mức
   */
  async setStandardNumberOfPeriods(
    value: StandardLectureHoursDto,
  ): Promise<void> {
    await this.settingsService.upsertSetting({
      key: SETTINGS_KEYS.STANDARD_NUMBER_OF_PERIODS,
      value,
    });
  }
}
