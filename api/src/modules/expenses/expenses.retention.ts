import type { Prisma } from '../../generated/prisma/client.js';
import { protectedAdjustmentWhere } from '../settlements/settlements.retention.js';
import { AdjustmentType } from './expenses.enums.js';

export const retainedFuelOperationWhere: Prisma.FuelTransactionWhereInput = {
  deletedAt: null,
};
export const retainedMaintenanceOperationWhere: Prisma.MaintenanceRecordWhereInput =
  {
    deletedAt: null,
  };

// Expenses are deleted permanently, so every remaining expense is retained history.
export const retainedExpenseWhere: Prisma.ExpenseWhereInput = {};

export const retainedAdjustmentWhere: Prisma.DriverExpenseAdjustmentWhereInput =
  {
    OR: [
      protectedAdjustmentWhere,
      { type: { not: AdjustmentType.NONE } },
    ],
  };

export const retainedFuelWhere: Prisma.FuelTransactionWhereInput =
  retainedFuelOperationWhere;
export const retainedMaintenanceWhere: Prisma.MaintenanceRecordWhereInput = {
  OR: [
    retainedMaintenanceOperationWhere,
    { expenses: { some: retainedExpenseWhere } },
  ],
};
