import { Body, Controller, Get, HttpCode, HttpStatus, Param, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { IsProtected } from 'src/shared/decorators/protected.decorator';
import { SettingsKey } from '../../database/entities/settings.entity';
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

@ApiTags('Settings')
@Controller('settings')
export class SettingsController {
  constructor(
    private readonly settingsService: SettingsService,
    private readonly settingsHelperService: SettingsHelperService,
    private readonly onlyOfficeConfigService: OnlyOfficeConfigService,
  ) {}

  @Get('standard-lecture-hours')
  @IsProtected()
  @ApiOperation({ summary: 'Lấy thông tin cấu hình số tiết định mức' })
  findOne() {
    return this.settingsHelperService.getStandardNumberOfPeriods();
  }

  @Put('standard-lecture-hours')
  @ApiOperation({
    summary: 'Cập nhật cấu hình số tiết định mức (tạo mới nếu chưa có)',
  })
  @HttpCode(HttpStatus.OK)
  async update(@Body() standardLectureHoursDto: StandardLectureHoursDto) {
    await this.settingsHelperService.setStandardNumberOfPeriods(standardLectureHoursDto);
    return standardLectureHoursDto;
  }

  @Get('crowded-class-coefficient')
  @IsProtected()
  @ApiOperation({ summary: 'Lấy thông tin cấu hình hệ số lớp đông' })
  findCrowdedClassCoefficient() {
    return this.settingsHelperService.getCrowdedClassCoefficient();
  }

  @Put('crowded-class-coefficient')
  @ApiOperation({
    summary: 'Cập nhật cấu hình hệ số lớp đông (tạo mới nếu chưa có)',
  })
  @HttpCode(HttpStatus.OK)
  async updateCrowdedClassCoefficient(@Body() crowdedClassCoefficientDto: CrowdedClassCoefficientDto) {
    await this.settingsHelperService.setCrowdedClassCoefficient(crowdedClassCoefficientDto.coefficients);
    return crowdedClassCoefficientDto.coefficients;
  }

  @Get('overtime-coefficient')
  @IsProtected()
  @ApiOperation({ summary: 'Lấy thông tin cấu hình hệ số ngoài giờ giảng dạy' })
  findOvertimeCoefficient() {
    return this.settingsHelperService.getOvertimeCoefficient();
  }

  @Put('overtime-coefficient')
  @ApiOperation({
    summary: 'Cập nhật cấu hình hệ số ngoài giờ giảng dạy (tạo mới nếu chưa có)',
  })
  @HttpCode(HttpStatus.OK)
  async updateOvertimeCoefficient(@Body() overtimeCoefficientDto: OvertimeCoefficientDto) {
    await this.settingsHelperService.setOvertimeCoefficient(overtimeCoefficientDto);
    return overtimeCoefficientDto;
  }

  /**
   * Lấy cấu hình mặc định cho năm học và kỳ học
   */
  @IsProtected()
  @Get('default-setting')
  @ApiOperation({ summary: 'Lấy cấu hình mặc định cho năm học và kỳ học' })
  getDefaultSetting() {
    return this.settingsHelperService.getDefaultSetting();
  }

  /**
   * Cập nhật cấu hình mặc định cho năm học và kỳ học
   */
  @Put('default-setting')
  @ApiOperation({
    summary: 'Cập nhật cấu hình mặc định cho năm học và kỳ học',
  })
  @HttpCode(HttpStatus.OK)
  async updateDefaultSetting(@Body() defaultSettingDto: DefaultSettingDto) {
    await this.settingsHelperService.setDefaultSetting(defaultSettingDto);
    return defaultSettingDto;
  }

  @Get('standard-hours-ratio')
  @ApiOperation({ summary: 'Lấy tỷ lệ số tiết định mức' })
  getStandardHoursRatio() {
    return this.settingsHelperService.getStandardHoursRatio();
  }

  /**
   * Cập nhật tỷ lệ số tiết định mức
   */
  @Put('standard-hours-ratio')
  @ApiOperation({ summary: 'Cập nhật tỷ lệ số tiết định mức' })
  @HttpCode(HttpStatus.OK)
  async updateStandardHoursRatio(@Body() standardHoursRatioDto: StandardHoursRatioDto) {
    await this.settingsHelperService.setStandardHoursRatio(standardHoursRatioDto);
    return standardHoursRatioDto;
  }

  /**
   * Lấy cấu hình thuế
   */
  @Get('tax-setting')
  @IsProtected()
  @ApiOperation({ summary: 'Lấy cấu hình thuế' })
  getTaxSetting() {
    return this.settingsHelperService.getTaxSetting();
  }

  /**
   * Cập nhật cấu hình thuế
   */
  @Put('tax-setting')
  @ApiOperation({ summary: 'Cập nhật cấu hình thuế' })
  @HttpCode(HttpStatus.OK)
  async updateTaxSetting(@Body() taxSettingDto: TaxSettingDto) {
    await this.settingsHelperService.setTaxSetting(taxSettingDto);
    return taxSettingDto;
  }

  /**
   * Lấy tất cả cấu hình
   */
  @Get()
  @ApiOperation({ summary: 'Lấy tất cả cấu hình hệ thống' })
  @ApiResponse({
    status: 200,
    description: 'Danh sách tất cả cấu hình',
    type: [SettingsResponseDto],
  })
  async getAllSettings(): Promise<SettingsResponseDto[]> {
    return this.settingsService.getAllSettings();
  }

  /**
   * Lấy cấu hình document cho OnlyOffice
   */
  @Get('onlyoffice-config')
  @IsProtected()
  @ApiOperation({ summary: 'Lấy cấu hình document cho OnlyOffice' })
  async getOnlyOfficeConfig(@Query() params: GetOnlyOfficeConfigDto): Promise<OnlyOfficeDocumentConfig> {
    return this.onlyOfficeConfigService.generateDocumentConfig(params);
  }

  /**
   * Lấy cấu hình theo key (thằng này phải để cuối cùng vì nó dùng :key)
   */
  @Get(':key')
  @ApiOperation({ summary: 'Lấy cấu hình theo key' })
  @ApiResponse({
    status: 200,
    description: 'Thông tin cấu hình',
    type: SettingsResponseDto,
  })
  @ApiResponse({ status: 404, description: 'Cấu hình không tồn tại' })
  async getSettingByKey(@Param('key') key: SettingsKey): Promise<SettingsResponseDto> {
    return this.settingsService.getSettingByKey(key);
  }
}
