/**
 * Definition for a single dynamic field in scientific research type schema
 */
export interface DynamicFieldDefinition {
  type: 'string' | 'number' | 'date' | 'boolean' | 'array' | 'object';
  required?: boolean;
  label: string;
  description?: string;
  defaultValue?: any;
  validation?: {
    min?: number;
    max?: number;
    pattern?: string;
    enum?: any[];
  };
}

/**
 * Schema definition for dynamic fields in scientific research types
 * Key is the field name, value is the field definition
 */
export type DynamicFieldsSchema = Record<string, DynamicFieldDefinition> | null;
