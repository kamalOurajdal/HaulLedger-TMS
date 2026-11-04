import {
  eligibility,
  type LifecycleActions,
} from '../../common/domain/lifecycle.js';
import { expenseDeletionEligibility } from '../expenses/expenses.lifecycle.js';

export function maintenanceLifecycle(row: {
  deletedAt: Date | null;
  expenses: Parameters<typeof expenseDeletionEligibility>[0][];
}): LifecycleActions {
  if (row.deletedAt) return {};
  return {
    delete: eligibility(
      ...row.expenses.flatMap((expense) =>
        expenseDeletionEligibility(expense).reasons.map((reason) => ({
          ...reason,
          message: `${expense.description || 'Expense'} (${expense.amount}): ${reason.message}`,
          href: `/expenses/${expense.id}`,
        })),
      ),
    ),
  };
}
