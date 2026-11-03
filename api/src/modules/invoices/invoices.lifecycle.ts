import { eligibility } from '../../common/domain/lifecycle.js';

export function invoiceLifecycle() {
  return { delete: eligibility() };
}
