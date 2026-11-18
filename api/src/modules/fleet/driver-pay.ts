import { isDeepStrictEqual } from 'node:util';
import { found, invariant } from '../../common/domain/domain-error.js';
import { ErrorCode } from '../../common/domain/error-code.js';
import { driverPay } from '../../common/domain/finance.js';
import { decimal, money } from '../../common/domain/money.js';
import { calculateTripMiles } from '../../common/domain/trip-mileage.js';
import type { Transaction } from '../../database/prisma.service.js';
import type { AuditService } from '../../database/audit.service.js';
import {
  TripLoadStatus,
  TripStatus,
  LoadStatus,
  PayMethod,
  FlatRateUnit,
  type Driver,
  type DriverPayPolicy,
  type Prisma,
} from '../../generated/prisma/client.js';
import type { Actor } from '../auth/actor.js';

export const salaryPeriods = ['WEEKLY', 'BIWEEKLY', 'MONTHLY', 'YEARLY'];

export function payTerms(
  d: Pick<
    Driver,
    'defaultPayMethod' | 'defaultPayRate' | 'flatRateUnit' | 'salaryPeriod'
  >,
) {
  return {
    method: d.defaultPayMethod,
    rate: d.defaultPayRate,
    flatRateUnit:
      d.defaultPayMethod === PayMethod.FLAT_RATE
        ? (d.flatRateUnit ?? FlatRateUnit.PER_LOAD)
        : null,
    salaryPeriod:
      d.defaultPayMethod === PayMethod.SALARY ? d.salaryPeriod : null,
  };
}

// Salary changes take effect after the active salary period. Keeping the anchor
// avoids overlaps or gaps when changing weekly/monthly frequency mid-period.
export async function salaryPolicyDates(
  tx: Transaction,
  companyId: string,
  driverId: string,
  terms: ReturnType<typeof payTerms>,
  at: Date,
) {
  const active = await tx.driverPayPolicy.findFirst({
    where: { companyId, driverId, salaryEffectiveAt: { lte: at } },
    orderBy: [{ salaryEffectiveAt: 'desc' }, { effectiveAt: 'desc' }],
  });
  if (
    active?.method === PayMethod.SALARY &&
    active.salaryPeriod &&
    salaryPeriods.includes(active.salaryPeriod)
  ) {
    const boundary = salaryPeriod(
      at,
      active.salaryPeriod,
      active.salaryAnchor,
    ).end;
    return {
      salaryEffectiveAt: boundary,
      salaryAnchor:
        terms.method === PayMethod.SALARY
          ? terms.salaryPeriod === active.salaryPeriod
            ? active.salaryAnchor
            : boundary
          : null,
    };
  }
  const bounds =
    terms.method === PayMethod.SALARY
      ? salaryPeriod(at, terms.salaryPeriod!)
      : null;
  return {
    salaryEffectiveAt: bounds
      ? at.getTime() === bounds.start.getTime()
        ? bounds.start
        : bounds.end
      : at,
    salaryAnchor: null,
  };
}

export async function policyAt(
  tx: Transaction,
  companyId: string,
  driverId: string,
  at: Date,
) {
  const policy = await tx.driverPayPolicy.findFirst({
    where: { companyId, driverId, effectiveAt: { lte: at } },
    orderBy: { effectiveAt: 'desc' },
  });
  invariant(
    policy,
    ErrorCode.PAY_INPUT_REQUIRED,
    `No historical pay policy applies to this driver on ${at.toISOString()}. Add or correct the driver's historical pay terms before recording this work.`,
    422,
  );
  return policy;
}

/** Capture historical terms only for an assigned driver, inside the caller’s work transaction. Existing captured terms remain stable until an audited correction. */
export async function captureTripPay(
  tx: Transaction,
  a: Actor,
  tripId: string,
  at: Date,
) {
  const trip = found(
    await tx.trip.findFirst({ where: { companyId: a.companyId, id: tripId } }),
    'Trip',
  );
  // Plans may be unassigned; captured execution pay must always identify its driver.
  invariant(
    trip.driverId,
    ErrorCode.PAY_INPUT_REQUIRED,
    'Assign a driver before capturing trip pay.',
    422,
  );
  const policy = await policyAt(tx, a.companyId, trip.driverId, at);
  await tx.trip.updateMany({
    where: { companyId: a.companyId, id: tripId, payPolicyId: null },
    data: { payPolicyId: policy.id },
  });
  await tx.tripLoad.updateMany({
    where: {
      companyId: a.companyId,
      tripId,
      payPolicyId: null,
      status: {
        in: [
          TripLoadStatus.ASSIGNED,
          TripLoadStatus.DISPATCHED,
          TripLoadStatus.IN_PROGRESS,
        ],
      },
    },
    data: { payPolicyId: policy.id },
  });
}

async function saveEarning(
  tx: Transaction,
  a: Actor,
  audit: AuditService,
  data: Omit<Prisma.DriverEarningUncheckedCreateInput, 'amount'> & {
    amount: ReturnType<typeof money>;
  },
) {
  const existing = await tx.driverEarning.findUnique({
    where: {
      companyId_sourceKey: {
        companyId: a.companyId,
        sourceKey: data.sourceKey,
      },
    },
  });
  if (existing) {
    invariant(
      existing.policyId === data.policyId &&
        existing.amount.eq(data.amount) &&
        isDeepStrictEqual(existing.inputs, data.inputs),
      ErrorCode.DUPLICATE_SOURCE,
      'This earning was already recorded. Use an audited correction to change it.',
    );
    return existing;
  }
  const earning = await tx.driverEarning.create({ data });
  await audit.write(tx, a, 'DriverEarning', earning.id, 'EARNING_CREATED', {
    newValue: {
      policyId: earning.policyId,
      sourceKey: earning.sourceKey,
      amount: earning.amount.toString(),
      inputs: earning.inputs,
    },
  });
  return earning;
}

export async function earnTripPay(
  tx: Transaction,
  a: Actor,
  audit: AuditService,
  tripId: string,
) {
  const trip = found(
    await tx.trip.findFirst({
      where: { companyId: a.companyId, id: tripId },
      include: { payPolicy: true },
    }),
    'Trip',
  );
  const policy = trip.payPolicy;
  if (trip.status !== TripStatus.COMPLETED || !trip.endDate) return;
  invariant(
    policy && policy.driverId === trip.driverId,
    ErrorCode.PAY_INPUT_REQUIRED,
    "This trip is missing the assigned driver's historical pay terms. Correct the driver or actual start date before generating earnings.",
    422,
  );
  if (
    policy.method !== PayMethod.PER_MILE &&
    !(
      policy.method === PayMethod.FLAT_RATE &&
      policy.flatRateUnit === FlatRateUnit.PER_TRIP
    )
  )
    return;
  // Imported settlement pay is already an earning, even if it used a legacy load source.
  if (
    await tx.driverEarning.findFirst({
      where: {
        companyId: a.companyId,
        tripId,
        sourceKey: { startsWith: 'legacy-line:' },
      },
    })
  )
    return;
  const miles = calculateTripMiles(trip);
  invariant(
    policy.method !== PayMethod.PER_MILE || miles !== null,
    ErrorCode.PAY_INPUT_REQUIRED,
    'Mileage pay requires completed odometer readings.',
    422,
  );
  return saveEarning(tx, a, audit, {
    companyId: a.companyId,
    driverId: trip.driverId,
    policyId: policy.id,
    sourceKey: `trip:${trip.id}`,
    tripId: trip.id,
    earnedAt: trip.endDate,
    description: `Trip pay · ${trip.tripNumber}`,
    amount: driverPay(policy.method, policy.rate, miles ?? 0, 0)!,
    inputs: {
      miles: miles?.toString() ?? null,
      startedAt: trip.startedAt?.toISOString() ?? null,
      completedAt: trip.endDate.toISOString(),
    },
  });
}

export async function earnLoadPay(
  tx: Transaction,
  a: Actor,
  audit: AuditService,
  tripId: string,
  loadId: string,
  deliveredAt: Date,
) {
  const link = found(
    await tx.tripLoad.findFirst({
      where: {
        companyId: a.companyId,
        tripId,
        loadId,
        status: TripLoadStatus.COMPLETED,
      },
      include: { payPolicy: true, trip: true, load: true },
    }),
    'Delivered load',
  );
  const policy = link.payPolicy;
  if (
    !(
      [
        LoadStatus.DELIVERED,
        LoadStatus.INVOICED,
        LoadStatus.PAID,
      ] as LoadStatus[]
    ).includes(link.load.status)
  )
    return;
  invariant(
    policy && policy.driverId === link.trip.driverId,
    ErrorCode.PAY_INPUT_REQUIRED,
    "This load is missing the assigned driver's historical pay terms. Correct its trip driver or actual start date before generating earnings.",
    422,
  );
  if (
    policy.method !== PayMethod.PERCENTAGE &&
    !(
      policy.method === PayMethod.FLAT_RATE &&
      policy.flatRateUnit === FlatRateUnit.PER_LOAD
    )
  )
    return;
  const existing = await tx.driverEarning.findFirst({
    where: { companyId: a.companyId, loadId },
  });
  if (existing) {
    invariant(
      existing.driverId === link.trip.driverId && existing.tripId === tripId,
      ErrorCode.COMPENSATION_HISTORY,
      'This load already has compensation attributed to another driver or trip. Correct that earning and its settlement before regenerating pay.',
      409,
    );
    return;
  }
  return saveEarning(tx, a, audit, {
    companyId: a.companyId,
    driverId: link.trip.driverId,
    policyId: policy.id,
    sourceKey: `load:${loadId}`,
    tripId,
    loadId,
    earnedAt: deliveredAt,
    description: `Load pay · ${link.load.loadNumber}`,
    amount: driverPay(policy.method, policy.rate, 0, link.load.rate)!,
    inputs: {
      revenue: link.load.rate.toString(),
      startedAt: link.executionStartedAt?.toISOString() ?? null,
      deliveredAt: deliveredAt.toISOString(),
    },
  });
}

// UTC calendar periods: Monday weeks, alternating weeks anchored on 1970-01-05.
export function salaryPeriod(at: Date, period: string, anchor?: Date | null) {
  if (anchor) {
    if (period === 'WEEKLY' || period === 'BIWEEKLY') {
      const width = (period === 'BIWEEKLY' ? 14 : 7) * 86400000;
      const start = new Date(
        anchor.getTime() +
          Math.floor((at.getTime() - anchor.getTime()) / width) * width,
      );
      return { start, end: new Date(start.getTime() + width) };
    }
    const width = period === 'YEARLY' ? 12 : 1;
    const months =
      (at.getUTCFullYear() - anchor.getUTCFullYear()) * 12 +
      at.getUTCMonth() -
      anchor.getUTCMonth();
    const boundary = (offset: number) => {
      const result = new Date(
        Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() + offset, 1),
      );
      const days = new Date(
        Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0),
      ).getUTCDate();
      result.setUTCDate(Math.min(anchor.getUTCDate(), days));
      return result;
    };
    let offset = Math.floor(months / width) * width;
    if (boundary(offset) > at) offset -= width;
    return { start: boundary(offset), end: boundary(offset + width) };
  }
  const start = new Date(
    Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate()),
  );
  let end: Date;
  if (period === 'MONTHLY' || period === 'YEARLY') {
    start.setUTCDate(1);
    if (period === 'YEARLY') start.setUTCMonth(0);
    end = new Date(start);
    end.setUTCMonth(end.getUTCMonth() + (period === 'YEARLY' ? 12 : 1));
  } else {
    const days = period === 'BIWEEKLY' ? 14 : 7;
    const anchor = Date.UTC(1970, 0, 5);
    start.setTime(
      anchor +
        Math.floor((start.getTime() - anchor) / (days * 86400000)) *
          days *
          86400000,
    );
    end = new Date(start.getTime() + days * 86400000);
  }
  return { start, end };
}

export async function recordPeriodPay(
  tx: Transaction,
  a: Actor,
  audit: AuditService,
  d: { driverId: string; workDate: Date; approvedHours?: string },
) {
  const workDate = new Date(d.workDate.toISOString().slice(0, 10));
  found(
    await tx.driver.findFirst({
      where: { companyId: a.companyId, id: d.driverId, deletedAt: null },
    }),
    'Driver',
  );
  invariant(
    workDate <= new Date(),
    ErrorCode.VALIDATION_ERROR,
    'Work date cannot be in the future.',
    422,
  );
  let policy: DriverPayPolicy;
  let amount;
  let periodStart = workDate,
    periodEnd = workDate;
  let inputs: Prisma.InputJsonObject;
  let sourceKey: string;
  if (d.approvedHours !== undefined) {
    policy = await policyAt(tx, a.companyId, d.driverId, workDate);
    invariant(
      policy.method === PayMethod.HOURLY,
      ErrorCode.PAY_INPUT_REQUIRED,
      'The work date must have an hourly pay policy.',
      422,
    );
    const hours = decimal(d.approvedHours);
    invariant(
      hours.gt(0) && hours.lte(24),
      ErrorCode.VALIDATION_ERROR,
      'Approve more than zero and at most 24 hours per work date.',
      422,
    );
    amount = money(hours.mul(policy.rate));
    sourceKey = `hours:${d.driverId}:${workDate.toISOString().slice(0, 10)}`;
    inputs = {
      approvedHours: hours.toString(),
      workDate: workDate.toISOString(),
      approvedBy: a.id,
    };
  } else {
    policy = found(
      await tx.driverPayPolicy.findFirst({
        where: {
          companyId: a.companyId,
          driverId: d.driverId,
          salaryEffectiveAt: { lte: workDate },
        },
        orderBy: [{ salaryEffectiveAt: 'desc' }, { effectiveAt: 'desc' }],
      }),
      'Salary policy effective on this date',
    );
    invariant(
      policy.method === PayMethod.SALARY &&
        policy.salaryPeriod &&
        salaryPeriods.includes(policy.salaryPeriod),
      ErrorCode.PAY_INPUT_REQUIRED,
      'No salary policy applies to this work date.',
      422,
    );
    const bounds = salaryPeriod(
      workDate,
      policy.salaryPeriod,
      policy.salaryAnchor,
    );
    periodStart = bounds.start;
    periodEnd = bounds.end;
    invariant(
      periodStart >= policy.salaryEffectiveAt,
      ErrorCode.PAY_INPUT_REQUIRED,
      'Choose a full salary period after the policy takes effect.',
      422,
    );
    invariant(
      periodEnd <= new Date(),
      ErrorCode.PAY_INPUT_REQUIRED,
      'Salary can be earned only after the full pay period ends.',
      422,
    );
    const overlap = await tx.driverEarning.findFirst({
      where: {
        companyId: a.companyId,
        driverId: d.driverId,
        policy: { method: PayMethod.SALARY },
        periodStart: { lt: periodEnd },
        periodEnd: { gt: periodStart },
      },
    });
    sourceKey = `salary:${d.driverId}:${periodStart.toISOString().slice(0, 10)}`;
    invariant(
      !overlap || overlap.sourceKey === sourceKey,
      ErrorCode.DUPLICATE_SOURCE,
      'A salary earning already covers part of this period.',
    );
    amount = money(policy.rate);
    inputs = {
      period: policy.salaryPeriod,
      periodStart: periodStart.toISOString(),
      periodEndExclusive: periodEnd.toISOString(),
      approvedBy: a.id,
    };
  }
  return saveEarning(tx, a, audit, {
    companyId: a.companyId,
    driverId: d.driverId,
    policyId: policy.id,
    sourceKey,
    earnedAt:
      d.approvedHours === undefined
        ? new Date(periodEnd.getTime() - 86400000)
        : workDate,
    periodStart,
    periodEnd,
    description:
      d.approvedHours === undefined
        ? `Salary · ${periodStart.toISOString().slice(0, 10)} · ${policy.salaryPeriod}`
        : `Approved hours · ${workDate.toISOString().slice(0, 10)}`,
    amount,
    inputs,
  });
}
