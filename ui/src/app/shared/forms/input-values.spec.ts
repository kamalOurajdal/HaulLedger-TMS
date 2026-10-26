import { calendarDate, compact, decimalString, iso, isoDate } from './input-values';

describe('API form values', () => {
  it('keeps a selected calendar day when serializing a date-only control', () => {
    const date = calendarDate('2026-03-29T00:00:00.000Z')!;
    expect([date.getFullYear(), date.getMonth(), date.getDate()]).toEqual([2026, 2, 29]);
    expect(isoDate(date)).toBe('2026-03-29T00:00:00.000Z');
    expect(isoDate('2026-10-26')).toBe('2026-10-26T00:00:00.000Z');
  });
  it('keeps the instant of appointment date/time controls', () => {
    expect(iso(new Date('2026-10-26T15:30:00-04:00'))).toBe('2026-10-26T19:30:00.000Z');
  });
  it('serializes zero and preserves explicit null clears', () => {
    expect(
      compact({ amount: decimalString(0), date: isoDate(null), notes: '', expiration: null }),
    ).toEqual({ amount: '0.00', expiration: null });
  });
});
