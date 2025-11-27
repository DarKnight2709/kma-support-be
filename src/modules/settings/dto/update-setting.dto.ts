import { IsNotEmpty, IsOptional } from 'class-validator';

export class UpdateSettingDto {
  @IsNotEmpty()
  @IsOptional()
  value?: any;
}
