import { ErrorCode } from './error-code.js';
export class DomainError extends Error {
  constructor(
    public readonly code: ErrorCode,
    message: string,
    public readonly status = 409,
    public readonly reasons?: {
      code: ErrorCode;
      message: string;
      href?: string;
    }[],
  ) {
    super(message);
  }
}
export function invariant(
  condition: unknown,
  code: ErrorCode,
  message: string,
  status = 409,
): asserts condition {
  if (!condition) throw new DomainError(code, message, status);
}
export function found<T>(value: T | null | undefined, entity = 'Resource'): T {
  invariant(
    value != null,
    ErrorCode.NOT_FOUND,
    `${entity} was not found.`,
    404,
  );
  return value;
}
