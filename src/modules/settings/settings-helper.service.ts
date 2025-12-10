import { BadRequestException, Injectable } from '@nestjs/common';
import { TuitionsProject } from 'src/shared/enums/tuitions.enum';
import { SETTINGS_KEYS } from '../../database/entities/settings.entity';
import { SETTINGS_DEFAULT_VALUES } from './constants/settings.constants';
import { CrowdedClassCoefficient } from './dto/crowded-class-coefficient.dto';
import { DefaultSettingDto } from './dto/default-setting.dto';
import { OvertimeCoefficientDto } from './dto/overtime-coefficient.dto';
import { StandardLectureHoursDto } from './dto/standard-lecture-hours.dto';
import { ProjectStandardHoursDto } from './dto/StandardLectureHoursDto';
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

  /**
   * Lấy hệ số ngoài giờ giảng dạy
   */
  async getOvertimeCoefficient(): Promise<any> {
    const value = await this.settingsService.getSettingValue(
      SETTINGS_KEYS.OVERTIME_COEFFICIENT,
    );
    return value ?? SETTINGS_DEFAULT_VALUES.OVERTIME_COEFFICIENT;
  }

  /**
   * Cập nhật hệ số ngoài giờ giảng dạy
   */
  async setOvertimeCoefficient(value: OvertimeCoefficientDto): Promise<void> {
    await this.settingsService.upsertSetting({
      key: SETTINGS_KEYS.OVERTIME_COEFFICIENT,
      value,
    });
  }

  /**
   * Lấy cấu hình mặc định cho năm học và kỳ học
   */
  async getDefaultSetting(): Promise<DefaultSettingDto> {
    const value = await this.settingsService.getSettingValue(
      SETTINGS_KEYS.DEFAULT_SETTING,
    );
    return value ?? SETTINGS_DEFAULT_VALUES.DEFAULT_SETTING;
  }

  /**
   * Cập nhật cấu hình mặc định cho năm học và kỳ học
   */
  async setDefaultSetting(value: DefaultSettingDto): Promise<void> {
    await this.settingsService.upsertSetting({
      key: SETTINGS_KEYS.DEFAULT_SETTING,
      value,
    });
  }

  /**
   * Lấy cấu hình mặc định cho project standard hours
   */
  async getProjectStandardHours(): Promise<ProjectStandardHoursDto['data']> {
    const value = await this.settingsService.getSettingValue(
      SETTINGS_KEYS.PROJECT_STANDARD_HOURS,
    );

    if (!value || Object.keys(value).length === 0) {
      return SETTINGS_DEFAULT_VALUES.PROJECT_STANDARD_HOURS;
    }

    return value;
  }

  /**
   * Cập nhật cấu hình mặc định cho project standard hours
   */
  async setProjectStandardHours(
    value: ProjectStandardHoursDto['data'],
  ): Promise<void> {
    this.validateProjectStandardHours(value);

    await this.settingsService.upsertSetting({
      key: SETTINGS_KEYS.PROJECT_STANDARD_HOURS,
      value,
    });
  }

  private validateProjectStandardHours(data: any) {
    const tuitionKeys = Object.values(TuitionsProject);

    for (const key of tuitionKeys) {
      if (!data[key]) {
        throw new BadRequestException(`Thiếu dữ liệu cho loại hình: ${key}`);
      }

      const item = data[key];

      if (
        typeof item.firstLecturer !== 'number' ||
        typeof item.secondLecturer !== 'number' ||
        typeof item.total !== 'number'
      ) {
        throw new BadRequestException(`Sai định dạng số tại: ${key}`);
      }

      if (item.firstLecturer + item.secondLecturer !== item.total) {
        throw new BadRequestException(
          `Giá trị ${item.firstLecturer} + ${item.secondLecturer} không bằng ${item.total}`,
        );
      }
    }

    return data;
  }
}
