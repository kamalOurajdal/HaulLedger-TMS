export class DomainError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status = 409,
  ) {
    super(message);
  }
}
export function invariant(
  condition: unknown,
  code: string,
  message: string,
  status = 409,
): asserts condition {
  if (!condition) throw new DomainError(code, message, status);
}
export function found<T>(value: T | null | undefined, entity = 'Resource'): T {
  invariant(value != null, 'NOT_FOUND', `${entity} was not found.`, 404);
  return value;
}
