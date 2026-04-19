import { FindOptionsWhere } from 'typeorm';

type SearchField<T> = {
  field: keyof T;
  condition: FindOptionsWhere<T>[keyof T]; // cho phép truyền And(), Not(), ILike() tùy ý
};

export function buildSearchWhere<T>(
  base: FindOptionsWhere<T>,
  searchFields: SearchField<T>[],
): FindOptionsWhere<T> | FindOptionsWhere<T>[] {
  if (searchFields.length === 0) return base;

  return searchFields.map(({ field, condition }) => ({
    ...base,
    [field]: condition,
  }));
}
