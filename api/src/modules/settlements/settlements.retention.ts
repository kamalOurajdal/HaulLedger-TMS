import { SettlementStatus } from './settlements.enums.js';
import { AdjustmentStatus } from '../expenses/expenses.enums.js';
import { PerDiemStatus } from '../per-diems/per-diems.enums.js';
import type { Prisma } from '../../generated/prisma/client.js';

// A deleted draft releases reservations. Approval, payment and void history do not.
export const retainedSettlementWhere: Prisma.DriverSettlementWhereInput = {
  OR: [
    { deletedAt: null },
    { status: { not: SettlementStatus.DRAFT } },
    { paidDate: { not: null } },
    { voidedAt: { not: null } },
  ],
};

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

export const retainedPerDiemWhere: Prisma.PerDiemEntryWhereInput = {
  OR: [
    { deletedAt: null },
    { status: PerDiemStatus.SETTLED },
    { settlement: retainedSettlementWhere },
    {
      settlementLineItem_perDiem: {
        some: { settlement: retainedSettlementWhere },
      },
    },
  ],
};
