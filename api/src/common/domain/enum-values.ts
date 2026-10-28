export function isOneOf<T extends string>(
  value: T,
  values: readonly T[],
): boolean {
  return values.includes(value);
}
