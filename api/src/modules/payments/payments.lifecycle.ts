import { eligibility } from '../../common/domain/lifecycle.js';
export function paymentLifecycle(row: { reversedAt: Date | null }) {
  return row.reversedAt ? {} : { reverse: eligibility() };
}
