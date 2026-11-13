import { ErrorCode } from '../../common/domain/error-code.js';
import { AdjustmentStatus, AdjustmentType } from './expenses.enums.js';
import {
  eligibility,
  type LifecycleActions,
} from '../../common/domain/lifecycle.js';
import type { Prisma } from '../../generated/prisma/client.js';
export const expenseLifecycleInclude = {
  fuelTransaction_expense: true,
  maintenanceRecord: true,
  document_expense: true,
  driverExpenseAdjustment_expense: {
    include: {
      settlementLineItem_expenseAdjustment: true,
    },
  },
} satisfies Prisma.ExpenseInclude;

type Record = Prisma.ExpenseGetPayload<{
  include: typeof expenseLifecycleInclude;
}>;

function costBlockers(row: Record) {
  const reserved = row.driverExpenseAdjustment_expense.some(
    (a) =>
      a.status !== AdjustmentStatus.PENDING ||
      a.settlementLineItem_expenseAdjustment.length,
  );

  const settlement = reserved && {
    code: ErrorCode.SETTLEMENT_LOCKED,
    message:
      'This expense is included in a driver settlement or has already been paid. Remove it from the unpaid settlement before deleting it. Expenses already paid cannot be deleted.',
  };

  return [settlement];
}

export function expenseDeletionEligibility(row: Record) {
  return eligibility(...costBlockers(row));
}

export function expenseLifecycle(
  row: Record,
  coordinated = false,
): LifecycleActions {
  const [settlement] = costBlockers(row);
  return {
    delete: expenseDeletionEligibility(row),
    ...(!coordinated &&
    row.driverExpenseAdjustment_expense.some(
      (a) => a.type !== AdjustmentType.NONE,
    )
      ? { 'remove-adjustment': eligibility(settlement) }
      : {}),
  };
}
