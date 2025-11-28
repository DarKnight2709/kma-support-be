/**
 * DTO for Overtime Coefficient settings (hệ số ngoài giờ)
 * {
 *   [EducationLevels.University]: {
 *      officeHours: number;
 *      outsideOfficeHours: number;
 *   },
 *   [EducationLevels.GraduateSchool]: {
 *      officeHours: number;
 *      outsideOfficeHours: number;
 *   },
 *  [EducationLevels.PhdStudent]: {
 *      officeHours: number;
 *      outsideOfficeHours: number;
 *   }
 * }
 */

import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsNotEmpty, IsNumber, ValidateNested } from 'class-validator';
import { EducationLevels } from '../../../shared/enums/education-levels.enum';

export class OvertimeCoefficientItemDto {
  @ApiProperty({
    description: 'Hệ số ngoài giờ giảng dạy trong giờ hành chính',
    example: 1.5,
  })
  @IsNumber()
  @IsNotEmpty()
  officeHours: number;

  @ApiProperty({
    description: 'Hệ số ngoài giờ giảng dạy ngoài giờ hành chính',
    example: 2,
  })
  @IsNumber()
  @IsNotEmpty()
  outsideOfficeHours: number;
}

export class OvertimeCoefficientDto {
  @ApiProperty({
    description: 'Hệ số ngoài giờ giảng dạy bậc đại học',
    type: OvertimeCoefficientItemDto,
  })
  @IsNotEmpty()
  @Type(() => OvertimeCoefficientItemDto)
  @ValidateNested({ each: true })
  [EducationLevels.University]: OvertimeCoefficientItemDto;

  @ApiProperty({
    description: 'Hệ số ngoài giờ giảng dạy bậc cao học (thạc sĩ)',
    type: OvertimeCoefficientItemDto,
  })
  @IsNotEmpty()
  @Type(() => OvertimeCoefficientItemDto)
  @ValidateNested({ each: true })
  [EducationLevels.GraduateSchool]: OvertimeCoefficientItemDto;

  @ApiProperty({
    description: 'Hệ số ngoài giờ giảng dạy bậc nghiên cứu sinh (tiến sĩ)',
    type: OvertimeCoefficientItemDto,
  })
  @IsNotEmpty()
  @Type(() => OvertimeCoefficientItemDto)
  @ValidateNested({ each: true })
  [EducationLevels.PhdStudent]: OvertimeCoefficientItemDto;
}
