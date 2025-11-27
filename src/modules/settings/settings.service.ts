import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  SettingsEntity,
  SettingsKey,
} from '../../database/entities/settings.entity';
import { CreateSettingDto } from './dto/create-setting.dto';
import { SettingsResponseDto } from './dto/settings-response.dto';

@Injectable()
export class SettingsService {
  constructor(
    @InjectRepository(SettingsEntity)
    private readonly settingsRepository: Repository<SettingsEntity>,
  ) {}

  /**
   * Lấy tất cả cấu hình hệ thống
   */
  async getAllSettings(): Promise<SettingsResponseDto[]> {
    const settings = await this.settingsRepository.find();
    return settings;
  }

  /**
   * Lấy cấu hình theo key
   */
  async getSettingByKey(key: SettingsKey): Promise<SettingsResponseDto> {
    const setting = await this.settingsRepository.findOne({
      where: { key },
    });

    if (!setting) {
      throw new NotFoundException(`Cấu hình '${key}' không tồn tại`);
    }

    return setting;
  }

  /**
   * Lấy giá trị cấu hình trực tiếp
   */
  async getSettingValue(key: SettingsKey): Promise<any> {
    const setting = await this.settingsRepository.findOne({
      where: { key },
    });

    if (!setting) {
      return null;
    }

    return setting.value;
  }

  /**
   * Upsert cấu hình (cập nhật nếu tồn tại, tạo nếu không tồn tại)
   */
  async upsertSetting(
    createSettingDto: CreateSettingDto,
  ): Promise<SettingsResponseDto> {
    let setting = await this.settingsRepository.findOne({
      where: { key: createSettingDto.key },
    });

    if (setting) {
      setting.value = createSettingDto.value;
    } else {
      setting = this.settingsRepository.create({
        key: createSettingDto.key,
        value: createSettingDto.value,
      });
    }

    const savedSetting = await this.settingsRepository.save(setting);
    return savedSetting;
  }
}
