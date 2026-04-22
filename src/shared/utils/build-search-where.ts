import { FindOperator, FindOptionsWhere } from 'typeorm';

// ==============================
// Primitive types
// ==============================
export type Primitive = string | number | boolean | bigint | symbol | null | undefined | Date;

// ==============================
// Main NestedKeyOf
// ==============================
export type NestedKeyOf<T, Visited = never> = {
  [K in keyof T & string]: NonNullable<T[K]> extends Primitive
    ? K
    : NonNullable<T[K]> extends Array<any>
      ? K
      : [NonNullable<T[K]>] extends [Visited]
        ? K
        : K | `${K}.${NestedKeyOf<NonNullable<T[K]>, Visited | NonNullable<T[K]>>}`;
}[keyof T & string];

// ==============================
// Lấy type của value tại nested path
// ==============================
type NestedValueOf<T, Path extends string> = Path extends `${infer K}.${infer Rest}`
  ? K extends keyof T
    ? NestedValueOf<NonNullable<T[K]>, Rest>
    : never
  : Path extends keyof T
    ? NonNullable<T[Path]>
    : never;

// ==============================
// Type-safe condition
// ==============================
type ConditionOf<T, Path extends string> = NestedValueOf<T, Path> extends infer V ? V | FindOperator<V> : never;

// ==============================
// SearchField type-safe hoàn chỉnh
// ==============================
export type SearchField<T> = {
  [K in NestedKeyOf<T>]: {
    field: K;
    condition: ConditionOf<T, K>;
  };
}[NestedKeyOf<T>];

// ==============================
// Helper: set nested value
// ==============================
function setNestedValue(obj: any, path: string, value: any) {
  const keys = path.split('.');
  let current = obj;

  keys.forEach((key, index) => {
    if (index === keys.length - 1) {
      current[key] = value;
    } else {
      if (!current[key]) {
        current[key] = {};
      }
      current = current[key];
    }
  });
}

// ==============================
// Main builder
// ==============================
export function buildSearchWhere<T>(
  base: FindOptionsWhere<T>,
  searchFields: SearchField<T>[],
): FindOptionsWhere<T> | FindOptionsWhere<T>[] {
  if (searchFields.length === 0) return base;

  return searchFields.map(({ field, condition }) => {
    const where: FindOptionsWhere<T> = { ...base };

    setNestedValue(where, field, condition);

    return where;
  });
}
