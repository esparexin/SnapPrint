function toComparableNumber(val: unknown): number {
  if (val instanceof Date) return val.getTime();
  if (typeof val === 'string' && !Number.isNaN(Date.parse(val))) return new Date(val).getTime();
  return typeof val === 'number' ? val : NaN;
}

function matchComparisonOp(actual: unknown, op: string, target: unknown): boolean {
  const a = toComparableNumber(actual);
  const b = toComparableNumber(target);
  if (Number.isNaN(a) || Number.isNaN(b)) return false;
  if (op === '$gt') return a > b;
  if (op === '$gte') return a >= b;
  return op === '$lt' ? a < b : op === '$lte' ? a <= b : false;
}

function resolveFieldValues(obj: unknown, parts: string[], idx = 0): unknown[] {
  if (idx >= parts.length) return [obj];
  if (Array.isArray(obj)) {
    return obj.flatMap((el) => resolveFieldValues(el, parts, idx));
  }
  if (obj && typeof obj === 'object') {
    const val = (obj as Record<string, unknown>)[parts[idx]!];
    return resolveFieldValues(val, parts, idx + 1);
  }
  return [undefined];
}

function matchSingleValue(actual: unknown, condition: unknown): boolean {
  if (typeof condition === 'object' && condition !== null && !(condition instanceof Date)) {
    const obj = condition as Record<string, unknown>;
    let hasOp = false;
    if ('$exists' in obj) {
      hasOp = true;
      if ((actual !== undefined) !== Boolean(obj.$exists)) return false;
    }
    if ('$in' in obj && Array.isArray(obj.$in)) {
      hasOp = true;
      if (!obj.$in.includes(actual)) return false;
    }
    if ('$nin' in obj && Array.isArray(obj.$nin)) {
      hasOp = true;
      if (obj.$nin.includes(actual)) return false;
    }
    if ('$ne' in obj) {
      hasOp = true;
      if (actual === obj.$ne) return false;
    }
    if ('$regex' in obj) {
      hasOp = true;
      const reg = obj.$regex instanceof RegExp ? obj.$regex : new RegExp(String(obj.$regex), 'i');
      if (!reg.test(String(actual ?? ''))) return false;
    }
    if ('$elemMatch' in obj && Array.isArray(actual)) {
      hasOp = true;
      const sub = obj.$elemMatch as Record<string, unknown>;
      if (
        !actual.some(
          (el) => el && typeof el === 'object' && matchDoc(el as Record<string, unknown>, sub)
        )
      ) {
        return false;
      }
    }
    for (const op of ['$gt', '$gte', '$lt', '$lte'] as const) {
      if (op in obj && !matchComparisonOp(actual, op, obj[op])) return false;
      if (op in obj) hasOp = true;
    }
    if (hasOp) return true;
  }
  return actual === condition;
}

export function matchDoc(
  item: Record<string, unknown>,
  filter: Record<string, unknown> = {}
): boolean {
  for (const [k, v] of Object.entries(filter)) {
    if (v === undefined) continue;
    if (k === '$or' && Array.isArray(v)) {
      if (!v.some((sub) => matchDoc(item, sub as Record<string, unknown>))) return false;
      continue;
    }
    if (k === '$and' && Array.isArray(v)) {
      if (!v.every((sub) => matchDoc(item, sub as Record<string, unknown>))) return false;
      continue;
    }
    if (k.includes('.')) {
      const vals = resolveFieldValues(item, k.split('.'));
      if (!vals.some((val) => matchSingleValue(val, v))) return false;
      continue;
    }
    if (!matchSingleValue(item[k], v)) return false;
  }
  return true;
}

export function compareSortValues(left: unknown, right: unknown): number {
  const a = left instanceof Date ? left.getTime() : left;
  const b = right instanceof Date ? right.getTime() : right;
  if (a === b || (a == null && b == null)) return 0;
  return a == null ? -1 : b == null ? 1 : a < b ? -1 : 1;
}

export function applyUpdate(item: Record<string, unknown>, update: Record<string, unknown>) {
  if (update.$set) Object.assign(item, update.$set);
  if (update.$inc) {
    for (const [k, v] of Object.entries(update.$inc as Record<string, number>)) {
      item[k] = ((item[k] as number) ?? 0) + v;
    }
  }
  if (update.$push) {
    for (const [k, v] of Object.entries(update.$push as Record<string, unknown>)) {
      ((item[k] as unknown[]) ??= []).push(v);
    }
  }
  if (update.$addToSet) {
    for (const [k, v] of Object.entries(update.$addToSet as Record<string, unknown>)) {
      const arr = ((item[k] as unknown[]) ??= []);
      if (!arr.includes(v)) arr.push(v);
    }
  }
  if (update.$pull) {
    for (const [k, v] of Object.entries(update.$pull as Record<string, unknown>)) {
      if (Array.isArray(item[k])) item[k] = (item[k] as unknown[]).filter((el) => el !== v);
    }
  }
  if (update.$unset) {
    for (const k of Object.keys(update.$unset as Record<string, unknown>)) delete item[k];
  }
}
