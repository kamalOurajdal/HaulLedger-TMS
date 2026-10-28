import { describe, it, expect } from 'vitest';
import { decimal, sum } from '../../common/domain/money.js';
import {
  calculatePerDiems,
  calculationSnapshot,
  type EffectivePerDiemPolicy,
} from './per-diem-calculator.js';
const policy: EffectivePerDiemPolicy = {
  enabled: true,
  dailyRate: decimal('80'),
  departureDayPercent: decimal(75),
  fullDayPercent: decimal(100),
  returnDayPercent: decimal(75),
  requireOvernightTravel: true,
  autoSuggestOnTripCompletion: true,
  source: 'COMPANY_DEFAULT',
  timezone: 'America/Chicago',
};
const calc = (
  start: string,
  end: string,
  overrides: Partial<EffectivePerDiemPolicy> = {},
) =>
  calculatePerDiems(
    { ...policy, ...overrides },
    new Date(start),
    new Date(end),
  );
describe('per diem calendar-day calculator', () => {
  it('calculates four company-local travel days with immutable decimal snapshots', () => {
    const result = calc('2026-10-20T14:00:00Z', '2026-10-23T20:00:00Z');
    expect(result.reason).toBeNull();
    expect(
      result.entries.map((r) => [
        r.date.toISOString().slice(0, 10),
        r.dayType,
        r.amount.toString(),
      ]),
    ).toEqual([
      ['2026-10-20', 'DEPARTURE', '60'],
      ['2026-10-21', 'FULL', '80'],
      ['2026-10-22', 'FULL', '80'],
      ['2026-10-23', 'RETURN', '60'],
    ]);
    expect(sum(result.entries.map((r) => r.amount)).toString()).toBe('280');
  });
  it('requires overnight travel by default', () => {
    expect(calc('2026-10-20T14:00:00Z', '2026-10-20T20:00:00Z')).toEqual({
      entries: [],
      reason: 'NO_OVERNIGHT_TRAVEL',
    });
  });
  it('uses one full day when same-day travel is explicitly allowed', () => {
    const result = calc('2026-10-20T14:00:00Z', '2026-10-20T20:00:00Z', {
      requireOvernightTravel: false,
    });
    expect(result.entries.map((r) => r.amount.toString())).toEqual(['80']);
    expect(result.entries[0]!.dayType).toBe('FULL');
  });
  it('returns disabled and missing-dates reasons without inventing timestamps', () => {
    expect(
      calculatePerDiems({ ...policy, enabled: false }, null, null).reason,
    ).toBe('DISABLED');
    expect(calculatePerDiems(policy, new Date(), null).reason).toBe(
      'MISSING_ACTUAL_DATES',
    );
  });
  it('uses company boundaries rather than UTC midnight', () => {
    expect(calc('2026-10-20T23:00:00Z', '2026-10-21T02:00:00Z').reason).toBe(
      'NO_OVERNIGHT_TRAVEL',
    );
    expect(
      calc('2026-10-21T04:30:00Z', '2026-10-21T05:30:00Z').entries,
    ).toHaveLength(2);
  });
  it.each([
    ['2026-03-07T18:00:00Z', '2026-03-09T18:00:00Z'],
    ['2026-10-31T18:00:00Z', '2026-11-02T18:00:00Z'],
  ])('counts days across DST: %s', (start, end) => {
    expect(calc(start, end).entries.map((r) => r.dayType)).toEqual([
      'DEPARTURE',
      'FULL',
      'RETURN',
    ]);
  });
  it('handles custom policy values and rounds half cents exactly', () => {
    const result = calc('2026-10-20T14:00:00Z', '2026-10-21T14:00:00Z', {
      dailyRate: decimal('75.01'),
      source: 'DRIVER_OVERRIDE',
    });
    expect(result.entries.map((r) => r.amount.toString())).toEqual([
      '56.26',
      '56.26',
    ]);
    expect(calculationSnapshot('80.02', '25').amount.toString()).toBe('20.01');
  });
  it('skips zero-percentage days rather than producing zero allowances', () => {
    expect(
      calc('2026-10-20T14:00:00Z', '2026-10-21T14:00:00Z', {
        departureDayPercent: decimal(0),
        returnDayPercent: decimal(0),
      }).reason,
    ).toBe('ZERO_POLICY_AMOUNT');
  });
  it('rejects invalid dates, rates, and percentages', () => {
    expect(() =>
      calc('2026-10-23T00:00:00Z', '2026-10-20T00:00:00Z'),
    ).toThrow();
    expect(() => calculationSnapshot('-1', '75')).toThrow();
    expect(() => calculationSnapshot('80', '101')).toThrow();
    expect(() => calculationSnapshot('80', '0')).toThrow();
  });
});
