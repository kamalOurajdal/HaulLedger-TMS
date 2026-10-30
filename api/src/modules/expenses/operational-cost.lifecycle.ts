import { ErrorCode } from '../../common/domain/error-code.js';
import {
  eligibility,
  type LifecycleActions,
} from '../../common/domain/lifecycle.js';
import {
  expenseDeletionEligibility,
  expenseLifecycle,
} from './expenses.lifecycle.js';

// Fuel and maintenance have the same coordinated cost ownership rule.
export function operationalCostLifecycle(row: {
  deletedAt: Date | null;
  voidedAt: Date | null;
  odometer: unknown;
  expense: Parameters<typeof expenseLifecycle>[0] | null;
}): LifecycleActions {
  if (row.voidedAt || row.deletedAt) return {};
  const cost = row.expense
    ? expenseDeletionEligibility(row.expense, true)
    : eligibility();
  return {
    delete: eligibility(
      ...cost.reasons,
      row.odometer != null && {
        code: ErrorCode.OPERATIONAL_MEASUREMENT,
        message:
          'This record contains an odometer measurement. Void an erroneous cost to retain its operational history.',
      },
    ),
    ...(row.expense
      ? {
          void:
            expenseLifecycle(row.expense, true).void ??
            eligibility({
              code: ErrorCode.COST_ALREADY_REMOVED,
              message:
                'The linked expense is already removed. Complete safe deletion of this record or retain its history.',
            }),
        }
      : { void: eligibility() }),
  };
}
