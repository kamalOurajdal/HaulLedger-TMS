import type { Prisma } from '../../generated/prisma/client.js';
import {
  protectedDocumentWhere,
  retainedDocumentWhere,
} from '../documents/documents.retention.js';
import { protectedAdjustmentWhere } from '../settlements/settlements.retention.js';
import { AdjustmentType } from './expenses.enums.js';

export const protectedExpenseWhere: Prisma.ExpenseWhereInput = {
  OR: [
    { driverExpenseAdjustment_expense: { some: protectedAdjustmentWhere } },
    { document_expense: { some: protectedDocumentWhere } },
  ],
};

// Deleted operations keep their readings but no longer count as dependencies.
// Keep these predicates independent of Expense to avoid circular relation queries.
export const retainedFuelOperationWhere: Prisma.FuelTransactionWhereInput = {
  deletedAt: null,
};
export const retainedMaintenanceOperationWhere: Prisma.MaintenanceRecordWhereInput =
  {
    deletedAt: null,
  };

export const retainedExpenseWhere: Prisma.ExpenseWhereInput = {
  OR: [
    { deletedAt: null },
    protectedExpenseWhere,
    { document_expense: { some: retainedDocumentWhere } },
    { fuelTransaction_expense: { some: retainedFuelOperationWhere } },
  ],
};

export const retainedAdjustmentWhere: Prisma.DriverExpenseAdjustmentWhereInput =
  {
    OR: [
      protectedAdjustmentWhere,
      { type: { not: AdjustmentType.NONE }, expense: retainedExpenseWhere },
    ],
  };

const retainedCostWhere: Prisma.ExpenseWhereInput = {
  OR: [
    { deletedAt: null },
    protectedExpenseWhere,
    { document_expense: { some: retainedDocumentWhere } },
  ],
};
export const retainedFuelWhere: Prisma.FuelTransactionWhereInput = {
  OR: [retainedFuelOperationWhere, { expense: retainedCostWhere }],
};
export const retainedMaintenanceWhere: Prisma.MaintenanceRecordWhereInput = {
  OR: [
    retainedMaintenanceOperationWhere,
    { expenses: { some: retainedCostWhere } },
  ],
};
