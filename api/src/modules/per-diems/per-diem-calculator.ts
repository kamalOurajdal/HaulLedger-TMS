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
export function calculatePerDiems(
  policy: EffectivePerDiemPolicy,
  start?: Date | null,
  end?: Date | null,
): { entries: CalculatedPerDiem[]; reason: SuggestionReason | null } {
  if (!policy.enabled)
    return { entries: [], reason: SuggestionReason.DISABLED };
  if (!start || !end)
    return { entries: [], reason: SuggestionReason.MISSING_ACTUAL_DATES };
  invariant(
    Number.isFinite(start.getTime()) &&
      Number.isFinite(end.getTime()) &&
      end >= start,
    ErrorCode.VALIDATION_ERROR,
    'Actual trip end must follow actual start.',
    422,
  );
  const first = new Date(calendarDate(start, policy.timezone) + 'T00:00:00Z');
  const last = new Date(calendarDate(end, policy.timezone) + 'T00:00:00Z');
  const days = Math.round((last.getTime() - first.getTime()) / 86400000) + 1;
  invariant(
    days <= 366,
    ErrorCode.PERIOD_TOO_LARGE,
    'Use manual review for trips longer than 366 calendar days.',
    422,
  );
  if (days === 1 && policy.requireOvernightTravel)
    return { entries: [], reason: SuggestionReason.NO_OVERNIGHT_TRAVEL };
  const entries: CalculatedPerDiem[] = [];
  for (let i = 0; i < days; i++) {
    // If overnight travel is not required, a same-day trip uses one FULL day (never two travel days).
    const dayType =
      days === 1
        ? PerDiemDayType.FULL
        : i === 0
          ? PerDiemDayType.DEPARTURE
          : i === days - 1
            ? PerDiemDayType.RETURN
            : PerDiemDayType.FULL;
    const percentage =
      dayType === PerDiemDayType.DEPARTURE
        ? policy.departureDayPercent
        : dayType === PerDiemDayType.RETURN
          ? policy.returnDayPercent
          : policy.fullDayPercent;
    if (percentOf(policy.dailyRate, percentage).eq(0)) continue;
    entries.push({
      date: new Date(first.getTime() + i * 86400000),
      dayType,
      ...calculationSnapshot(policy.dailyRate, percentage),
    });
  }
  return {
    entries,
    reason: entries.length ? null : SuggestionReason.ZERO_POLICY_AMOUNT,
  };
}
