import { DynamicFieldType } from '../enums/dynamic-field-type.enum';

export interface DynamicFieldDefinition {
  key: string;
  label: string;
  type: DynamicFieldType;
  required: boolean;
  options?: string[];
  defaultValue?: DynamicFieldValue;
}

export type DynamicFieldValue = string | number | boolean | Date | null;

export type DynamicFieldValues = Record<string, DynamicFieldValue>;
