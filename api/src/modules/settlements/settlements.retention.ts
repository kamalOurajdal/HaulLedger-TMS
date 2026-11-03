import { AdjustmentStatus } from '../expenses/expenses.enums.js';
import type { Prisma } from '../../generated/prisma/client.js';

// Settlements and per diems are permanently deleted; every remaining row is retained.
export const retainedSettlementWhere: Prisma.DriverSettlementWhereInput = {};

export const protectedAdjustmentWhere: Prisma.DriverExpenseAdjustmentWhereInput =
  {
    OR: [
      { status: { not: AdjustmentStatus.PENDING } },
      {
        settlementLineItem_expenseAdjustment: {
          some: { settlement: retainedSettlementWhere },
        },
      },
    ],
  };

export const retainedPerDiemWhere: Prisma.PerDiemEntryWhereInput = {};
