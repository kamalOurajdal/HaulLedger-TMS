import type { Prisma } from '../../generated/prisma/client.js';
import {
  protectedDocumentWhere,
  retainedDocumentWhere,
} from '../documents/documents.retention.js';
import { protectedAdjustmentWhere } from '../settlements/settlements.retention.js';
import { AdjustmentType } from './expenses.enums.js';

export const protectedExpenseWhere: Prisma.ExpenseWhereInput = {
  OR: [
    { voidedAt: { not: null } },
    { driverExpenseAdjustment_expense: { some: protectedAdjustmentWhere } },
    { document_expense: { some: protectedDocumentWhere } },
  ],
};

// Measurements and voids retain operational evidence even on legacy deleted rows.
// Keep these predicates independent of Expense to avoid circular relation queries.
export const retainedFuelOperationWhere: Prisma.FuelTransactionWhereInput = {
  OR: [
    { deletedAt: null },
    { voidedAt: { not: null } },
    { odometer: { not: null } },
  ],
};
export const retainedMaintenanceOperationWhere: Prisma.MaintenanceRecordWhereInput =
  {
    OR: [
      { deletedAt: null },
      { voidedAt: { not: null } },
      { odometer: { not: null } },
    ],
  };

export const retainedExpenseWhere: Prisma.ExpenseWhereInput = {
  OR: [
    { deletedAt: null },
    protectedExpenseWhere,
    { document_expense: { some: retainedDocumentWhere } },
    { fuelTransaction_expense: { some: retainedFuelOperationWhere } },
    { maintenanceRecord_expense: { some: retainedMaintenanceOperationWhere } },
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
  OR: [retainedMaintenanceOperationWhere, { expense: retainedCostWhere }],
};
