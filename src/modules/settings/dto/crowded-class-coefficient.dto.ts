import { Type } from 'class-transformer';
import {
  IsInt,
  IsNumber,
  IsOptional,
  Min,
  Validate,
  ValidateNested,
} from 'class-validator';
import { CrowdedClassCoefficientValidator } from '../validator/crowded-class-coefficient.validator';

export class CrowdedClassCoefficient {
  @IsInt()
  @Min(0)
  min: number;

  @IsInt()
  @IsOptional()
  @Min(0)
  max?: number;

  @IsNumber()
  @Min(0)
  coefficient: number;
}

export class CrowdedClassCoefficientDto {
  @ValidateNested({ each: true })
  @Type(() => CrowdedClassCoefficient)
  @Validate(CrowdedClassCoefficientValidator)
  coefficients: CrowdedClassCoefficient[];
}
