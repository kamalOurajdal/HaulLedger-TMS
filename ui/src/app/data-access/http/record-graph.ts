import { ApiRecord, collectionKey, relations } from './api-types';
/** Index included records without changing their fields, values, or relationships. */
export function collectRecords(resource: string, rows: ApiRecord[]): Record<string, ApiRecord[]> {
  const collected: Record<string, Map<string, ApiRecord>> = {};
  const seen = new WeakSet<object>();
  const visit = (key: string, row: ApiRecord) => {
    if (!row?.['id'] || seen.has(row)) return;
    seen.add(row);
    const bucket = (collected[key] ??= new Map());
    bucket.set(row['id'], { ...bucket.get(row['id']), ...row });
    for (const [field, kind] of Object.entries(relations)) {
      const value = row[field];
      if (Array.isArray(value)) value.forEach((v) => visit(kind, v));
      else if (value && typeof value === 'object') visit(kind, value);
    }
  };
  rows.forEach((row) => visit(collectionKey(resource), row));
  return Object.fromEntries(
    Object.entries(collected).map(([key, values]) => [key, [...values.values()]]),
  );
}
