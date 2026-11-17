import { assertEligible, eligibility } from '../../common/domain/lifecycle.js';
import { ErrorCode } from '../../common/domain/error-code.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { Transaction } from '../../database/prisma.service.js';
import type { AuditService } from '../../database/audit.service.js';
import type { Actor } from '../auth/actor.js';

export const earningLifecycleInclude = {
  settlementLines: { include: { settlement: true } },
} satisfies Prisma.DriverEarningInclude;
type Earning = Prisma.DriverEarningGetPayload<{
  include: typeof earningLifecycleInclude;
}>;

export function earningRemovalEligibility(earnings: Earning[]) {
  return eligibility(
    ...earnings.flatMap((earning) => {
      if (earning.settlementLines.length)
        return earning.settlementLines.map(({ settlement }) => ({
          code: ErrorCode.SETTLEMENT_HISTORY,
          message: `${earning.description} is reserved in ${settlement.settlementNumber} (${settlement.status}). Correct or release that settlement before changing this work.`,
          href: `/settlements/${settlement.id}`,
        }));
      return earning.sourceKey === `trip:${earning.tripId}` ||
        earning.sourceKey === `load:${earning.loadId}`
        ? []
        : [
            {
              code: ErrorCode.COMPENSATION_HISTORY,
              message: `${earning.description} contains imported or manual compensation. Correct its accounting source before deleting or recalculating this work.`,
            },
          ];
    }),
  );
}

/** Call inside the same serializable transaction as the work correction. */
export async function removeGeneratedEarnings(
  tx: Transaction,
  a: Actor,
  audit: AuditService,
  where: Prisma.DriverEarningWhereInput,
  reason: string,
) {
  const earnings = await tx.driverEarning.findMany({
    where: { AND: [where, { companyId: a.companyId }] },
    include: earningLifecycleInclude,
  });
  assertEligible(earningRemovalEligibility(earnings));
  for (const { settlementLines: _, ...earning } of earnings) {
    await audit.write(
      tx,
      a,
      'DriverEarning',
      earning.id,
      'EARNING_SUPERSEDED',
      {
        oldValue: JSON.parse(JSON.stringify(earning)),
        newValue: { reason },
      },
    );
  }
  await tx.driverEarning.deleteMany({
    where: { companyId: a.companyId, id: { in: earnings.map((e) => e.id) } },
  });
  return earnings;
}
