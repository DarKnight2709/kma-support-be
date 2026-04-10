import { Injectable } from '@nestjs/common';
import { SettingsKeyEnum } from '../../database/entities/settings.entity';
import { SETTINGS_DEFAULT_VALUES } from './constants/settings.constants';
import { CrowdedClassCoefficient } from './dto/crowded-class-coefficient.dto';
import { DefaultSettingDto } from './dto/default-setting.dto';
import { OvertimeCoefficientDto } from './dto/overtime-coefficient.dto';
import { StandardHoursRatioDto, StandardLectureHoursDto } from './dto/standard-lecture-hours.dto';
import { TaxSettingDto } from './dto/tax-setting';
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
    const value = await this.settingsService.getSettingValue(SettingsKeyEnum.CROWDED_CLASS_COEFFICIENT);
    return value ?? SETTINGS_DEFAULT_VALUES.CROWDED_CLASS_COEFFICIENT;
  }

  /**
   * Cập nhật hệ số lớp đông
   */
  async setCrowdedClassCoefficient(value: CrowdedClassCoefficient[]): Promise<void> {
    await this.settingsService.upsertSetting({
      key: SettingsKeyEnum.CROWDED_CLASS_COEFFICIENT,
      value,
    });
  }

  /**
   * Lấy số tiết định mức
   */
  async getStandardNumberOfPeriods(): Promise<StandardLectureHoursDto> {
    const value = await this.settingsService.getSettingValue(SettingsKeyEnum.STANDARD_NUMBER_OF_PERIODS);
    return value ?? SETTINGS_DEFAULT_VALUES.STANDARD_NUMBER_OF_PERIODS;
  }

  /**
   * Cập nhật số tiết định mức
   */
  async setStandardNumberOfPeriods(value: StandardLectureHoursDto): Promise<void> {
    await this.settingsService.upsertSetting({
      key: SettingsKeyEnum.STANDARD_NUMBER_OF_PERIODS,
      value,
    });
  }

  /**
   * Lấy hệ số ngoài giờ giảng dạy
   */
  async getOvertimeCoefficient(): Promise<any> {
    const value = await this.settingsService.getSettingValue(SettingsKeyEnum.OVERTIME_COEFFICIENT);
    return value ?? SETTINGS_DEFAULT_VALUES.OVERTIME_COEFFICIENT;
  }

  /**
   * Cập nhật hệ số ngoài giờ giảng dạy
   */
  async setOvertimeCoefficient(value: OvertimeCoefficientDto): Promise<void> {
    await this.settingsService.upsertSetting({
      key: SettingsKeyEnum.OVERTIME_COEFFICIENT,
      value,
    });
  }

  /**
   * Lấy cấu hình mặc định cho năm học và kỳ học
   */
  async getDefaultSetting(): Promise<DefaultSettingDto> {
    const value = await this.settingsService.getSettingValue(SettingsKeyEnum.DEFAULT_SETTING);
    return value ?? SETTINGS_DEFAULT_VALUES.DEFAULT_SETTING;
  }

  /**
   * Cập nhật cấu hình mặc định cho năm học và kỳ học
   */
  async setDefaultSetting(value: DefaultSettingDto): Promise<void> {
    await this.settingsService.upsertSetting({
      key: SettingsKeyEnum.DEFAULT_SETTING,
      value,
    });
  }

  /**
   * Lấy tỷ lệ số tiết định mức
   */
  async getStandardHoursRatio(): Promise<StandardHoursRatioDto> {
    const value = await this.settingsService.getSettingValue(SettingsKeyEnum.STANDARD_HOURS_RATIO);
    return value ?? SETTINGS_DEFAULT_VALUES.STANDARD_HOURS_RATIO;
  }

  /**
   * Cập nhật tỷ lệ số tiết định mức
   */
  async setStandardHoursRatio(value: StandardHoursRatioDto): Promise<void> {
    await this.settingsService.upsertSetting({
      key: SettingsKeyEnum.STANDARD_HOURS_RATIO,
      value,
    });
  }

  /**
   * Lấy cấu hình thuế
   */
  async getTaxSetting(): Promise<TaxSettingDto> {
    const value = await this.settingsService.getSettingValue(SettingsKeyEnum.TAX_SETTING);
    return value ?? SETTINGS_DEFAULT_VALUES.TAX_SETTING;
  }

  /**
   * Cập nhật cấu hình thuế
   */
  async setTaxSetting(value: TaxSettingDto): Promise<void> {
    await this.settingsService.upsertSetting({
      key: SettingsKeyEnum.TAX_SETTING,
      value,
    });
  }
}
