import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { IsBoolean } from 'class-validator';

export function IsBooleanCustom() {
  return applyDecorators(
    Transform(({ obj, key }) => {
      const val = obj[key];
      if (val === 'true' || val === '1' || val === 'yes') return true;
      if (val === 'false' || val === '0' || val === 'no') return false;
      return val;
    }),
    IsBoolean(),
  );
}
