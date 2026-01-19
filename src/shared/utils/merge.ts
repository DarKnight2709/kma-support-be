type MergeOptions<A extends object> = {
  /** Có deep merge các nested objects không */
  deep?: boolean;
  /** Giá trị mặc định cho từng key */
  defaults?: Partial<A>;
  /** Có ghi đè khi source[key] là null không */
  overwriteNull?: boolean;
  /** Có ghi đè khi source[key] là undefined không */
  overwriteUndefined?: boolean;
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    !(value instanceof Date) &&
    !(value instanceof RegExp) &&
    !(value instanceof Map) &&
    !(value instanceof Set) &&
    Object.prototype.toString.call(value) === '[object Object]'
  );
}

function cloneSpecialObject<T>(value: T): T {
  if (value instanceof Date) {
    return new Date(value.getTime()) as T;
  }
  if (value instanceof RegExp) {
    return new RegExp(value.source, value.flags) as T;
  }
  if (value instanceof Map) {
    return new Map(value) as T;
  }
  if (value instanceof Set) {
    return new Set(value) as T;
  }
  return value;
}

function merge<A extends object>(
  target: A,
  source: Partial<A>,
  keys: readonly (keyof A)[],
  options: MergeOptions<A> = {},
): A {
  const {
    deep = false,
    defaults = {} as Partial<A>,
    overwriteNull = true,
    overwriteUndefined = true,
  } = options;

  for (const key of keys) {
    const sourceValue = source[key];
    const defaultValue = defaults[key];

    // Bỏ qua nếu source[key] là undefined và không cho phép ghi đè
    if (sourceValue === undefined && !overwriteUndefined) {
      // Sử dụng giá trị mặc định nếu có
      if (defaultValue !== undefined) {
        target[key] = defaultValue as A[typeof key];
      }
      continue;
    }

    // Bỏ qua nếu source[key] là null và không cho phép ghi đè
    if (sourceValue === null && !overwriteNull) {
      // Sử dụng giá trị mặc định nếu có
      if (defaultValue !== undefined) {
        target[key] = defaultValue as A[typeof key];
      }
      continue;
    }

    // Deep merge nếu cả target và source đều là plain objects
    if (deep && isPlainObject(target[key]) && isPlainObject(sourceValue)) {
      target[key] = {
        ...target[key],
        ...sourceValue,
      } as A[typeof key];
    } else {
      // Clone Date, RegExp, Map, Set objects
      const valueToAssign = sourceValue ?? defaultValue;
      if (
        valueToAssign instanceof Date ||
        valueToAssign instanceof RegExp ||
        valueToAssign instanceof Map ||
        valueToAssign instanceof Set
      ) {
        target[key] = cloneSpecialObject(valueToAssign) as A[typeof key];
      } else {
        target[key] = valueToAssign as A[typeof key];
      }
    }
  }

  return target;
}

export default merge;
