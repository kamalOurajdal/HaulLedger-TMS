import { PerDiemStatus } from '../per-diems/per-diems.enums.js';
import { SettlementStatus } from './settlements.enums.js';
import { ErrorCode } from '../../common/domain/error-code.js';
import { dependency, eligibility } from '../../common/domain/lifecycle.js';
import type { Prisma } from '../../generated/prisma/client.js';
export const settlementLifecycleInclude = {
  _count: {
    select: {
      perDiemEntry_settlement: { where: { status: PerDiemStatus.SETTLED } },
    },
  },
} satisfies Prisma.DriverSettlementInclude;
export function settlementLifecycle(row: {
  status: SettlementStatus;
  paidDate: Date | null;
  voidedAt: Date | null;
  _count: { perDiemEntry_settlement: number };
}) {
  if (row.status === SettlementStatus.VOID || row.voidedAt) return {};
  if (row.status === SettlementStatus.DRAFT && !row.paidDate)
    return {
      delete: eligibility(
        dependency(
          row._count.perDiemEntry_settlement,
          ErrorCode.COMPENSATION_STATE_CHANGED,
          'settled per diem source(s) cannot be released from this draft. Resolve their settlement state first.',
        ),
      ),
    };
  return {
    void: eligibility(
      (row.status === SettlementStatus.PAID || !!row.paidDate) && {
        code: ErrorCode.SETTLEMENT_PAYMENT_REVERSAL_REQUIRED,
        message:
          'This settlement has been paid. A payment correction workflow is required and is not supported yet. Its pay history must be retained.',
      },
    ),
  };
}
