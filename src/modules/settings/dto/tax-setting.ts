import { IsNotEmpty, IsNumber, Max, Min } from 'class-validator';

export class TaxSettingDto {
  @IsNumber()
  @IsNotEmpty()
  @Min(0)
  @Max(100)
  taxRate: number;

  @IsNumber()
  @IsNotEmpty()
  @Min(0)
  minimumTaxableIncome: number;
}
