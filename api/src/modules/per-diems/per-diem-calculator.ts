import { ErrorCode } from '../../common/domain/error-code.js';
import { invariant } from '../../common/domain/domain-error.js';
import {
  decimal,
  money,
  percentOf,
  positive,
} from '../../common/domain/money.js';
import { Prisma } from '../../generated/prisma/client.js';
import {
  PerDiemDayType,
  PerDiemPolicySource,
  SuggestionReason,
} from './per-diems.enums.js';
export { SuggestionReason } from './per-diems.enums.js';

export interface EffectivePerDiemPolicy {
  enabled: boolean;
  dailyRate: Prisma.Decimal;
  departureDayPercent: Prisma.Decimal;
  fullDayPercent: Prisma.Decimal;
  returnDayPercent: Prisma.Decimal;
  requireOvernightTravel: boolean;
  autoSuggestOnTripCompletion: boolean;
  source: Exclude<PerDiemPolicySource, 'MANUAL'>;
  timezone: string;
}
export interface CalculatedPerDiem {
  date: Date;
  dayType: PerDiemDayType;
  baseRate: Prisma.Decimal;
  percentage: Prisma.Decimal;
  amount: Prisma.Decimal;
}

export function calendarDate(value: Date, timezone: string): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(value);
  const part = (type: string) => parts.find((v) => v.type === type)!.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export function calculationSnapshot(
  baseRate: string | Prisma.Decimal,
  percentage: string | Prisma.Decimal,
) {
  const rate = money(positive(baseRate, 'Daily rate'));
  const percent = decimal(percentage);
  invariant(
    decimal(baseRate).decimalPlaces() <= 2 && percent.decimalPlaces() <= 2,
    ErrorCode.VALIDATION_ERROR,
    'Rates and percentages support at most two decimal places.',
    422,
  );
  const amount = percentOf(rate, percent);
  positive(amount);
  return { baseRate: rate, percentage: percent, amount };
}

/** Calendar-day arithmetic uses company-local dates; elapsed hours never determine day count. */
const MS_PER_DAY = 86_400_000;

export function calculatePerDiems(
  policy: EffectivePerDiemPolicy,
  start?: Date | null,
  end?: Date | null,
): { entries: CalculatedPerDiem[]; reason: SuggestionReason | null } {
  // 1. Early Exits & Validation
  if (!policy.enabled) {
    return { entries: [], reason: SuggestionReason.DISABLED };
  }

  if (!start || !end) {
    return { entries: [], reason: SuggestionReason.MISSING_ACTUAL_DATES };
  }

  const startTime = start.getTime();
  const endTime = end.getTime();

  invariant(
    Number.isFinite(startTime) &&
      Number.isFinite(endTime) &&
      endTime >= startTime,
    ErrorCode.VALIDATION_ERROR,
    'Actual trip end must follow actual start.',
    422,
  );

  // 2. Date Boundary Math
  const firstDayMs = new Date(
    `${calendarDate(start, policy.timezone)}T00:00:00Z`,
  ).getTime();
  const lastDayMs = new Date(
    `${calendarDate(end, policy.timezone)}T00:00:00Z`,
  ).getTime();
  const totalDays = Math.round((lastDayMs - firstDayMs) / MS_PER_DAY) + 1;

  invariant(
    totalDays <= 366,
    ErrorCode.PERIOD_TOO_LARGE,
    'Use manual review for trips longer than 366 calendar days.',
    422,
  );

  if (totalDays === 1 && policy.requireOvernightTravel) {
    return { entries: [], reason: SuggestionReason.NO_OVERNIGHT_TRAVEL };
  }

  // 3. Optimization: Pre-calculate the financial snapshots for the 3 possible day types
  // This prevents running complex decimal math inside the loop over and over.
  const rateConfigs = {
    [PerDiemDayType.FULL]: {
      isZero: percentOf(policy.dailyRate, policy.fullDayPercent).eq(0),
      snapshot: calculationSnapshot(policy.dailyRate, policy.fullDayPercent),
    },
    [PerDiemDayType.DEPARTURE]: {
      isZero: percentOf(policy.dailyRate, policy.departureDayPercent).eq(0),
      snapshot: calculationSnapshot(
        policy.dailyRate,
        policy.departureDayPercent,
      ),
    },
    [PerDiemDayType.RETURN]: {
      isZero: percentOf(policy.dailyRate, policy.returnDayPercent).eq(0),
      snapshot: calculationSnapshot(policy.dailyRate, policy.returnDayPercent),
    },
  };

  // 4. Generate Entries
  const entries: CalculatedPerDiem[] = [];

  for (let i = 0; i < totalDays; i++) {
    let dayType: PerDiemDayType;

    if (totalDays === 1) {
      dayType = PerDiemDayType.FULL;
    } else if (i === 0) {
      dayType = PerDiemDayType.DEPARTURE;
    } else if (i === totalDays - 1) {
      dayType = PerDiemDayType.RETURN;
    } else {
      dayType = PerDiemDayType.FULL;
    }

    const config = rateConfigs[dayType];

    if (!config.isZero) {
      entries.push({
        date: new Date(firstDayMs + i * MS_PER_DAY),
        dayType,
        ...config.snapshot,
      });
    }
  }

  return {
    entries,
    reason: entries.length > 0 ? null : SuggestionReason.ZERO_POLICY_AMOUNT,
  };
}
