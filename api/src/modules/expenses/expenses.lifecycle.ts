import { ErrorCode } from '../../common/domain/error-code.js';
import { AdjustmentStatus, AdjustmentType } from './expenses.enums.js';
import {
  dependency,
  eligibility,
  type LifecycleActions,
} from '../../common/domain/lifecycle.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { protectedDocumentWhere } from '../documents/documents.retention.js';
import { retainedSettlementWhere } from '../settlements/settlements.retention.js';
import {
  retainedFuelOperationWhere,
  retainedMaintenanceOperationWhere,
} from './expenses.retention.js';
export const expenseLifecycleInclude = {
  fuelTransaction_expense: { where: retainedFuelOperationWhere },
  maintenanceRecord_expense: { where: retainedMaintenanceOperationWhere },
  document_expense: { where: { deletedAt: null } },
  _count: { select: { document_expense: { where: protectedDocumentWhere } } },
  driverExpenseAdjustment_expense: {
    include: {
      settlementLineItem_expenseAdjustment: {
        where: { settlement: retainedSettlementWhere },
      },
    },
  },
} satisfies Prisma.ExpenseInclude;
type Record = Prisma.ExpenseGetPayload<{
  include: typeof expenseLifecycleInclude;
}>;
function costBlockers(row: Record, coordinated: boolean) {
  const fuel = row.fuelTransaction_expense[0],
    maintenance = row.maintenanceRecord_expense[0];
  const linked = (!coordinated ||
    row.fuelTransaction_expense.length + row.maintenanceRecord_expense.length >
      1) &&
    (!!fuel || !!maintenance) && {
      code: ErrorCode.LINKED_OPERATION,
      message: `Manage this expense through its ${fuel ? 'fuel purchase' : 'maintenance record'} so both records remain consistent.`,
      href: fuel ? '/fuel' : '/maintenance',
    };
  const reserved = row.driverExpenseAdjustment_expense.some(
    (a) =>
      a.status !== AdjustmentStatus.PENDING ||
      a.settlementLineItem_expenseAdjustment.length,
  );
  const settlement = reserved && {
    code: ErrorCode.SETTLEMENT_LOCKED,
    message:
      'This cost has reserved or settled driver compensation. Resolve its settlement first; paid settlement reversal is not supported.',
  };
  return [linked, settlement];
}

// Also used to finish coordinated cleanup when the cost was already deleted.
export function expenseDeletionEligibility(row: Record, coordinated = false) {
  return eligibility(
    row.voidedAt && {
      code: ErrorCode.VOID_HISTORY,
      message: 'This cost has void history and must be retained.',
    },
    ...costBlockers(row, coordinated),
    dependency(
      row._count.document_expense,
      ErrorCode.PROTECTED_DOCUMENT,
      'verified, archived, or confirmed source document(s) require retention. Void the erroneous cost instead.',
    ),
  );
}

export function expenseLifecycle(
  row: Record,
  coordinated = false,
): LifecycleActions {
  if (row.voidedAt || row.deletedAt) return {};
  const [linked, settlement] = costBlockers(row, coordinated);
  return {
    delete: expenseDeletionEligibility(row, coordinated),
    void: eligibility(linked, settlement),
    ...(!coordinated &&
    row.driverExpenseAdjustment_expense.some(
      (a) => a.type !== AdjustmentType.NONE,
    )
      ? { 'remove-adjustment': eligibility(settlement) }
      : {}),
  };
}
