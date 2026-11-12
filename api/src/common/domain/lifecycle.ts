import { ErrorCode } from './error-code.js';
import { DomainError } from './domain-error.js';

export interface LifecycleReason {
  code: ErrorCode;
  message: string;
  href?: string;
}
export interface LifecycleEligibility {
  allowed: boolean;
  reasons: LifecycleReason[];
}
export type LifecycleActions = Partial<
  Record<
    | 'delete'
    | 'cancel'
    | 'deactivate'
    | 'activate'
    | 'archive'
    | 'dismiss'
    | 'remove-adjustment',
    LifecycleEligibility
  >
>;
export function eligibility(
  ...reasons: (LifecycleReason | false | null | undefined)[]
): LifecycleEligibility {
  const blocked = reasons.filter(
    (reason): reason is LifecycleReason => !!reason,
  );
  return { allowed: blocked.length === 0, reasons: blocked };
}
export function dependency(
  count: number,
  code: ErrorCode,
  message: string,
  href?: string,
): LifecycleReason | false {
  return (
    count > 0 && {
      code,
      message: `${count} ${message}`,
      ...(href ? { href } : {}),
    }
  );
}
export function assertEligible(value: LifecycleEligibility) {
  if (!value.allowed)
    throw new DomainError(
      ErrorCode.LIFECYCLE_BLOCKED,
      value.reasons.map((r) => r.message).join('\n'),
      409,
      value.reasons,
    );
}
