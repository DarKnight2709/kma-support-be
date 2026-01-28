import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { IsBoolean } from 'class-validator';

export function IsBooleanCustom() {
  return applyDecorators(
    Transform(({ value }) => {
      if (value === true || value === false) return value;

      if (typeof value === 'string') {
        const v = value.toLowerCase();
        if (['true', '1', 'yes'].includes(v)) return true;
        if (['false', '0', 'no'].includes(v)) return false;
      }

      return value;
    }),
    IsBoolean(),
  );
}
