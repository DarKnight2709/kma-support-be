export function selectFields<T>(alias: string, fields: (keyof T)[]): string[] {
  return fields.map((f) => `${alias}.${String(f)}`);
}
