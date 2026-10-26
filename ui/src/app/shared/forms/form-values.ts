export type ActionValues = Record<string, string | number | boolean | Date | null>;
export function formValues(values: ActionValues) {
  const s = (key: string) => String(values[key] ?? '');
  const n = (key: string) => Number(values[key] || 0);
  const optionalNumber = (key: string) =>
    values[key] === '' || values[key] == null ? undefined : n(key);
  const date = (key: string) => {
    const value = values[key];
    return value instanceof Date
      ? [
          value.getFullYear(),
          String(value.getMonth() + 1).padStart(2, '0'),
          String(value.getDate()).padStart(2, '0'),
        ].join('-')
      : s(key);
  };
  return { s, n, optionalNumber, date };
}
