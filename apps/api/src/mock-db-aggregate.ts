function getNested(obj: Record<string, unknown>, path: string): unknown {
  return path.split('.').reduce<unknown>((cur, key) => {
    if (cur && typeof cur === 'object') return (cur as Record<string, unknown>)[key];
    return undefined;
  }, obj);
}

function evalExpr(doc: Record<string, unknown>, expr: unknown): unknown {
  if (typeof expr === 'number' || typeof expr === 'boolean') return expr;
  if (typeof expr === 'string') return expr.startsWith('$') ? getNested(doc, expr.slice(1)) : expr;
  if (!expr || typeof expr !== 'object') return expr;

  const obj = expr as Record<string, unknown>;
  if ('$ifNull' in obj && Array.isArray(obj.$ifNull)) {
    for (const candidate of obj.$ifNull) {
      const val = evalExpr(doc, candidate);
      if (val !== undefined && val !== null) return val;
    }
    return undefined;
  }
  if ('$multiply' in obj && Array.isArray(obj.$multiply)) {
    return obj.$multiply.reduce<number>((acc, part) => acc * Number(evalExpr(doc, part) ?? 0), 1);
  }
  return undefined;
}

export function runMockAggregation(
  list: Record<string, unknown>[],
  pipeline: Array<Record<string, unknown>>,
  matchDoc: (item: Record<string, unknown>, filter: Record<string, unknown>) => boolean
): Record<string, unknown>[] {
  let rows = list.map((i) => ({ ...i }));

  for (const stage of pipeline) {
    if (stage.$match) {
      const filter = stage.$match as Record<string, unknown>;
      rows = rows.filter((doc) => matchDoc(doc, filter));
    } else if (typeof stage.$unwind === 'string') {
      const field = stage.$unwind.replace(/^\$/, '');
      const expanded: Record<string, unknown>[] = [];
      for (const doc of rows) {
        const arr = getNested(doc, field);
        if (Array.isArray(arr)) {
          for (const el of arr) {
            expanded.push({ ...doc, [field]: el });
          }
        }
      }
      rows = expanded;
    } else if (stage.$group && typeof stage.$group === 'object') {
      const groupSpec = stage.$group as Record<string, unknown>;
      const idSpec = groupSpec._id;
      const groups = new Map<string, { _id: unknown; docs: Record<string, unknown>[] }>();

      for (const doc of rows) {
        let keyVal: unknown = null;
        if (typeof idSpec === 'string') {
          keyVal = evalExpr(doc, idSpec);
        } else if (idSpec && typeof idSpec === 'object') {
          const built: Record<string, unknown> = {};
          for (const [k, v] of Object.entries(idSpec as Record<string, unknown>)) {
            built[k] = evalExpr(doc, v);
          }
          keyVal = built;
        }
        const mapKey = JSON.stringify(keyVal ?? null);
        const bucket = groups.get(mapKey) || { _id: keyVal, docs: [] };
        bucket.docs.push(doc);
        groups.set(mapKey, bucket);
      }

      const out: Record<string, unknown>[] = [];
      for (const bucket of groups.values()) {
        const resultRow: Record<string, unknown> = { _id: bucket._id };
        for (const [outField, accSpec] of Object.entries(groupSpec)) {
          if (outField === '_id' || !accSpec || typeof accSpec !== 'object') continue;
          const acc = accSpec as Record<string, unknown>;
          if ('$sum' in acc) {
            resultRow[outField] = bucket.docs.reduce(
              (sum, d) => sum + Number(evalExpr(d, acc.$sum) ?? 0),
              0
            );
          }
        }
        out.push(resultRow);
      }
      rows = out;
    }
  }

  return rows;
}
