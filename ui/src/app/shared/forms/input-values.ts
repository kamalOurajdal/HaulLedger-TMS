/** Form-control serialization. API records themselves are never transformed. */
export const decimalString = (value: unknown, places = 2): string | undefined =>
  value === undefined || value === null || value === '' ? undefined : Number(value).toFixed(places);
export const iso = (value: unknown): string | undefined =>
  value
    ? new Date(
        typeof value === 'string' && value.length === 10 ? value + 'T00:00:00Z' : (value as string),
      ).toISOString()
    : undefined;
export const compact = <T extends object>(value: T): T =>
  Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined && v !== '')) as T;

export function dateTime(value?: string | null): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export const numberOrNull = (value: string | number | null | undefined): number | null =>
  value == null ? null : Number(value);

/** Date-only controls use local calendar days; the API stores them at UTC midnight. */
export function calendarDate(value?: string | null): Date | null {
  if (!value) return null;
  const [year, month, day] = value.slice(0, 10).split('-').map(Number);
  return new Date(year, month - 1, day);
}
export function isoDate(value: Date | string | null | undefined): string | undefined {
  if (!value) return undefined;
  if (typeof value === 'string') return iso(value.slice(0, 10));
  return new Date(Date.UTC(value.getFullYear(), value.getMonth(), value.getDate())).toISOString();
}
