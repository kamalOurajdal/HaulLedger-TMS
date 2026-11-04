import {
  eligibility,
  type LifecycleActions,
} from '../../common/domain/lifecycle.js';
import { expenseDeletionEligibility } from './expenses.lifecycle.js';

// Fuel owns its single expense; maintenance has a separate multi-expense lifecycle.
export function operationalCostLifecycle(row: {
  deletedAt: Date | null;
  odometer: unknown;
  expense: Parameters<typeof expenseDeletionEligibility>[0] | null;
}): LifecycleActions {
  if (row.deletedAt) return {};
  return {
    // Soft deletion keeps the original record, including its odometer reading.
    delete: row.expense
      ? expenseDeletionEligibility(row.expense)
      : eligibility(),
  };
}
