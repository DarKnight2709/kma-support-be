import { ValueTransformer } from 'typeorm';

export const ColumnNumericTransformer: ValueTransformer = {
  to: (value: number) => value,
  from: (value: string) => (value !== null ? parseFloat(value) : null),
};
