import type { Prisma } from '../../generated/prisma/client.js';

export const perDiemSettlementInclude = {
  settlementLineItem_perDiem: {
    select: {
      id: true,
      type: true,
      amount: true,
      settlementId: true,
      settlement: {
        select: {
          id: true,
          settlementNumber: true,
          driverId: true,
          status: true,
          paidDate: true,
        },
      },
    },
  },
} satisfies Prisma.PerDiemEntryInclude;
