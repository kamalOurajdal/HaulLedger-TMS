import { SettlementStatus } from '../settlements/settlements.enums.js';
import { PerDiemStatus } from './per-diems.enums.js';
import { ErrorCode } from '../../common/domain/error-code.js';
import { eligibility } from '../../common/domain/lifecycle.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { retainedSettlementWhere } from '../settlements/settlements.retention.js';

export const perDiemLifecycleInclude = {
  settlement: {
    select: {
      id: true,
      settlementNumber: true,
      deletedAt: true,
      status: true,
      paidDate: true,
      voidedAt: true,
    },
  },
  _count: {
    select: {
      settlementLineItem_perDiem: {
        where: { settlement: retainedSettlementWhere },
      },
    },
  },
} satisfies Prisma.PerDiemEntryInclude;

export function perDiemLifecycle(
  row: Prisma.PerDiemEntryGetPayload<{
    include: typeof perDiemLifecycleInclude;
  }>,
) {
  const settlement = row.settlement;
  const reserved =
    settlement &&
    (!settlement.deletedAt ||
      settlement.status !== SettlementStatus.DRAFT ||
      settlement.paidDate ||
      settlement.voidedAt);
  return {
    delete: eligibility(
      (row.status === PerDiemStatus.SETTLED ||
        !!reserved ||
        row._count.settlementLineItem_perDiem > 0) && {
        code: ErrorCode.SETTLEMENT_LOCKED,
        message:
          'This per diem has an active reservation or finalized settlement history. Release draft reservations first; finalized and voided pay history must be retained.',
      },
    ),
  };
}
