import { Injectable } from '@nestjs/common';
import { TaxSettingDto } from 'src/modules/settings/dto/tax-setting';
import { SettingsHelperService } from 'src/modules/settings/settings-helper.service';

@Injectable()
export class TaxService {
  constructor(private readonly settingsHelperService: SettingsHelperService) {}

  async getTaxSetting(): Promise<TaxSettingDto> {
    return this.settingsHelperService.getTaxSetting();
  }

  calculateTax(
    totalMoney: number,
    taxSetting: TaxSettingDto,
  ): {
    taxAmount: number;
    netAmount: number;
  } {
    const taxAmount =
      totalMoney > taxSetting.minimumTaxableIncome ? Math.round((totalMoney * taxSetting.taxRate) / 100) : 0;

    const netAmount = totalMoney > taxSetting.minimumTaxableIncome ? totalMoney - taxAmount : totalMoney;

    return { taxAmount, netAmount };
  }
}
