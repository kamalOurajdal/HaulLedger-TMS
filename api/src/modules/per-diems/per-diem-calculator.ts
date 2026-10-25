import { Prisma } from '../../generated/prisma/client.js';
import { decimal, money, percentOf, positive } from '../../common/domain/money.js';
import { invariant } from '../../common/domain/domain-error.js';
import type { PerDiemDayType, PerDiemPolicySource } from '../../generated/prisma/enums.js';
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
export type SuggestionReason = 'DISABLED' | 'MISSING_ACTUAL_DATES' | 'NO_OVERNIGHT_TRAVEL' | 'ZERO_POLICY_AMOUNT' | 'AUTO_SUGGEST_DISABLED' | 'TRIP_NOT_COMPLETED';
export function calendarDate(value: Date, timezone: string): string {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(value);
  const part = (type: string) => parts.find((v) => v.type === type)!.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}
export function calculationSnapshot(baseRate: string | Prisma.Decimal, percentage: string | Prisma.Decimal) {
  const rate = money(positive(baseRate, 'Daily rate'));
  const percent = decimal(percentage);
  invariant(decimal(baseRate).decimalPlaces() <= 2 && percent.decimalPlaces() <= 2, "VALIDATION_ERROR", "Rates and percentages support at most two decimal places.", 422);
  const amount = percentOf(rate, percent);
  positive(amount);
  return { baseRate: rate, percentage: percent, amount };
}
/** Calendar-day arithmetic uses company-local dates; elapsed hours never determine day count. */
export function calculatePerDiems(policy: EffectivePerDiemPolicy, start?: Date | null, end?: Date | null): { entries: CalculatedPerDiem[]; reason: SuggestionReason | null } {
  if (!policy.enabled) return { entries: [], reason: 'DISABLED' };
  if (!start || !end) return { entries: [], reason: 'MISSING_ACTUAL_DATES' };
  invariant(Number.isFinite(start.getTime()) && Number.isFinite(end.getTime()) && end >= start, 'VALIDATION_ERROR', 'Actual trip end must follow actual start.', 422);
  const first = new Date(calendarDate(start, policy.timezone) + 'T00:00:00Z');
  const last = new Date(calendarDate(end, policy.timezone) + 'T00:00:00Z');
  const days = Math.round((last.getTime() - first.getTime()) / 86400000) + 1;
  invariant(days <= 366, 'PERIOD_TOO_LARGE', 'Use manual review for trips longer than 366 calendar days.', 422);
  if (days === 1 && policy.requireOvernightTravel) return { entries: [], reason: 'NO_OVERNIGHT_TRAVEL' };
  const entries: CalculatedPerDiem[] = [];
  for (let i = 0; i < days; i++) {
    // If overnight travel is not required, a same-day trip uses one FULL day (never two travel days).
    const dayType = days === 1 ? 'FULL' : i === 0 ? 'DEPARTURE' : i === days - 1 ? 'RETURN' : 'FULL';
    const percentage = dayType === 'DEPARTURE' ? policy.departureDayPercent : dayType === 'RETURN' ? policy.returnDayPercent : policy.fullDayPercent;
    if (percentOf(policy.dailyRate, percentage).eq(0)) continue;
    entries.push({ date: new Date(first.getTime() + i * 86400000), dayType, ...calculationSnapshot(policy.dailyRate, percentage) });
  }
  return { entries, reason: entries.length ? null : 'ZERO_POLICY_AMOUNT' };
}
