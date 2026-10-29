import { describe, expect, it } from 'vitest';
import { loads } from '../../testing/records';
import { calculateSettlement, calculateTripMargin, calculateTripRevenue } from './finance';
import { calculateDeduction, calculateReimbursement } from './money';
describe('financial calculations', () => {
  const own = loads.filter((l) => ['HL-1030', 'HL-1031'].includes(l.id));
  it('keeps reimbursements and deductions separate from original expenses', () => {
    expect(calculateReimbursement(40, 100)).toBe(40);
    expect(calculateDeduction(1000, 20)).toBe(200);
    expect(() => calculateDeduction(100, 101)).toThrow();
    expect(
      calculateSettlement([
        { type: 'LOAD_PAY', amount: '1200' },
        { type: 'REIMBURSEMENT', amount: '40' },
        { type: 'PER_DIEM', amount: '69' },
        { type: 'BONUS', amount: '100' },
        { type: 'DEDUCTION', amount: '-200' },
        { type: 'ADVANCE', amount: '-50' },
      ]).netPay,
    ).toBe(1159);
    expect(calculateTripMargin(calculateTripRevenue(own), [40, 1000])).toBe(
      Number(own[0].rate) + Number(own[1].rate) - 1040,
    );
  });
});
