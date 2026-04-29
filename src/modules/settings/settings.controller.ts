import { Body, Controller, Get, HttpCode, HttpStatus, Param, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from 'src/shared/constants/permissions';
import { Permissions } from 'src/shared/decorators/permissions.decorator';
import { SkipPermission } from 'src/shared/decorators/protected.decorator';
import { SettingsKeyEnum } from '../../database/entities/settings.entity';
import { CrowdedClassCoefficientDto } from './dto/crowded-class-coefficient.dto';
import { DefaultSettingDto } from './dto/default-setting.dto';
import { GetOnlyOfficeConfigDto, OnlyOfficeDocumentConfig } from './dto/onlyoffice-config.dto';
import { OvertimeCoefficientDto } from './dto/overtime-coefficient.dto';
import { SettingsResponseDto } from './dto/settings-response.dto';
import { StandardHoursRatioDto, StandardLectureHoursDto } from './dto/standard-lecture-hours.dto';
import { TaxSettingDto } from './dto/tax-setting';
import { OnlyOfficeConfigService } from './onlyoffice-config.service';
import { SettingsHelperService } from './settings-helper.service';
import { SettingsService } from './settings.service';

@ApiTags('Cấu hình hệ thống')
@Controller('settings')
export class SettingsController {
  constructor(
    private readonly settingsService: SettingsService,
    private readonly settingsHelperService: SettingsHelperService,
    private readonly onlyOfficeConfigService: OnlyOfficeConfigService,
  ) {}

  @Get('standard-lecture-hours')
  @SkipPermission()
  @ApiOperation({ summary: PERMISSIONS.SETTINGS.STANDARD_LECTURE_HOURS.description })
  @Permissions(PERMISSIONS.SETTINGS.STANDARD_LECTURE_HOURS.value)
  findOne() {
    return this.settingsHelperService.getStandardNumberOfPeriods();
  }

  @Put('standard-lecture-hours')
  @ApiOperation({ summary: PERMISSIONS.SETTINGS.UPDATE_STANDARD_LECTURE_HOURS.description })
  @Permissions(PERMISSIONS.SETTINGS.UPDATE_STANDARD_LECTURE_HOURS.value)
  @HttpCode(HttpStatus.OK)
  async update(@Body() standardLectureHoursDto: StandardLectureHoursDto) {
    await this.settingsHelperService.setStandardNumberOfPeriods(standardLectureHoursDto);
    return standardLectureHoursDto;
  }

  @Get('crowded-class-coefficient')
  @SkipPermission()
  @ApiOperation({ summary: PERMISSIONS.SETTINGS.CROWDED_CLASS_COEFFICIENT.description })
  @Permissions(PERMISSIONS.SETTINGS.CROWDED_CLASS_COEFFICIENT.value)
  findCrowdedClassCoefficient() {
    return this.settingsHelperService.getCrowdedClassCoefficient();
  }

  @Put('crowded-class-coefficient')
  @ApiOperation({ summary: PERMISSIONS.SETTINGS.UPDATE_CROWDED_CLASS_COEFFICIENT.description })
  @Permissions(PERMISSIONS.SETTINGS.UPDATE_CROWDED_CLASS_COEFFICIENT.value)
  @HttpCode(HttpStatus.OK)
  async updateCrowdedClassCoefficient(@Body() crowdedClassCoefficientDto: CrowdedClassCoefficientDto) {
    await this.settingsHelperService.setCrowdedClassCoefficient(crowdedClassCoefficientDto.coefficients);
    return crowdedClassCoefficientDto.coefficients;
  }

  @Get('overtime-coefficient')
  @SkipPermission()
  @ApiOperation({ summary: PERMISSIONS.SETTINGS.OVERTIME_COEFFICIENT.description })
  @Permissions(PERMISSIONS.SETTINGS.OVERTIME_COEFFICIENT.value)
  findOvertimeCoefficient() {
    return this.settingsHelperService.getOvertimeCoefficient();
  }

  @Put('overtime-coefficient')
  @ApiOperation({ summary: PERMISSIONS.SETTINGS.UPDATE_OVERTIME_COEFFICIENT.description })
  @Permissions(PERMISSIONS.SETTINGS.UPDATE_OVERTIME_COEFFICIENT.value)
  @HttpCode(HttpStatus.OK)
  async updateOvertimeCoefficient(@Body() overtimeCoefficientDto: OvertimeCoefficientDto) {
    await this.settingsHelperService.setOvertimeCoefficient(overtimeCoefficientDto);
    return overtimeCoefficientDto;
  }

  /**
   * Lấy cấu hình mặc định cho năm học và kỳ học
   */
  @SkipPermission()
  @Get('default-setting')
  @ApiOperation({ summary: PERMISSIONS.SETTINGS.DEFAULT_SETTING.description })
  @Permissions(PERMISSIONS.SETTINGS.DEFAULT_SETTING.value)
  getDefaultSetting() {
    return this.settingsHelperService.getDefaultSetting();
  }

  /**
   * Cập nhật cấu hình mặc định cho năm học và kỳ học
   */
  @Put('default-setting')
  @ApiOperation({ summary: PERMISSIONS.SETTINGS.UPDATE_DEFAULT_SETTING.description })
  @Permissions(PERMISSIONS.SETTINGS.UPDATE_DEFAULT_SETTING.value)
  @HttpCode(HttpStatus.OK)
  async updateDefaultSetting(@Body() defaultSettingDto: DefaultSettingDto) {
    await this.settingsHelperService.setDefaultSetting(defaultSettingDto);
    return defaultSettingDto;
  }

  @Get('standard-hours-ratio')
  @ApiOperation({ summary: PERMISSIONS.SETTINGS.STANDARD_HOURS_RATIO.description })
  @Permissions(PERMISSIONS.SETTINGS.STANDARD_HOURS_RATIO.value)
  getStandardHoursRatio() {
    return this.settingsHelperService.getStandardHoursRatio();
  }

  /**
   * Cập nhật tỷ lệ số tiết định mức
   */
  @Put('standard-hours-ratio')
  @ApiOperation({ summary: PERMISSIONS.SETTINGS.UPDATE_STANDARD_HOURS_RATIO.description })
  @Permissions(PERMISSIONS.SETTINGS.UPDATE_STANDARD_HOURS_RATIO.value)
  @HttpCode(HttpStatus.OK)
  async updateStandardHoursRatio(@Body() standardHoursRatioDto: StandardHoursRatioDto) {
    await this.settingsHelperService.setStandardHoursRatio(standardHoursRatioDto);
    return standardHoursRatioDto;
  }

  /**
   * Lấy cấu hình thuế
   */
  @Get('tax-setting')
  @SkipPermission()
  @ApiOperation({ summary: PERMISSIONS.SETTINGS.TAX_SETTING.description })
  @Permissions(PERMISSIONS.SETTINGS.TAX_SETTING.value)
  getTaxSetting() {
    return this.settingsHelperService.getTaxSetting();
  }

  /**
   * Cập nhật cấu hình thuế
   */
  @Put('tax-setting')
  @ApiOperation({ summary: PERMISSIONS.SETTINGS.UPDATE_TAX_SETTING.description })
  @Permissions(PERMISSIONS.SETTINGS.UPDATE_TAX_SETTING.value)
  @HttpCode(HttpStatus.OK)
  async updateTaxSetting(@Body() taxSettingDto: TaxSettingDto) {
    await this.settingsHelperService.setTaxSetting(taxSettingDto);
    return taxSettingDto;
  }

  /**
   * Lấy tất cả cấu hình
   */
  @Get()
  @ApiOperation({ summary: PERMISSIONS.SETTINGS.GET_ALL_SETTINGS.description })
  @Permissions(PERMISSIONS.SETTINGS.GET_ALL_SETTINGS.value)
  async getAllSettings(): Promise<SettingsResponseDto[]> {
    return this.settingsService.getAllSettings();
  }

  /**
   * Lấy cấu hình document cho OnlyOffice
   */
  @Get('onlyoffice-config')
  @SkipPermission()
  @ApiOperation({ summary: PERMISSIONS.SETTINGS.GET_ONLY_OFFICE_CONFIG.description })
  @Permissions(PERMISSIONS.SETTINGS.GET_ONLY_OFFICE_CONFIG.value)
  async getOnlyOfficeConfig(@Query() params: GetOnlyOfficeConfigDto): Promise<OnlyOfficeDocumentConfig> {
    return this.onlyOfficeConfigService.generateDocumentConfig(params);
  }

  /**
   * Lấy cấu hình theo key (thằng này phải để cuối cùng vì nó dùng :key)
   */
  @Get(':key')
  @ApiOperation({ summary: PERMISSIONS.SETTINGS.GET_SETTING_BY_KEY.description })
  @Permissions(PERMISSIONS.SETTINGS.GET_SETTING_BY_KEY.value)
  async getSettingByKey(@Param('key') key: SettingsKeyEnum): Promise<SettingsResponseDto> {
    return this.settingsService.getSettingByKey(key);
  }
}
