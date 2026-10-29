import {
  driverPay,
  settlementTotals,
  validatePaymentAllocation,
} from './finance.js';
import { money, percentOf, splitMoney, sum } from './money.js';
import { validateCommercialStops } from './route.js';
describe('commercial stops', () => {
  it('requires customer pickups and deliveries', () => {
    expect(() => validateCommercialStops([{ type: 'PICKUP' }])).toThrow(
      'pickup and one delivery',
    );
  });
});
describe('decimal financial calculations', () => {
  it('rounds money explicitly and conserves cents', () => {
    expect(money('1.005').toString()).toBe('1.01');
    expect(splitMoney('0.01', [1, 1, 1]).map(String)).toEqual([
      '0.01',
      '0',
      '0',
    ]);
    expect(sum(splitMoney('100.00', [1, 3, 7])).toString()).toBe('100');
  });
  it('calculates reimbursement and recovery without changing the original expense', () => {
    expect(percentOf('40', '100').toString()).toBe('40');
    expect(percentOf('1000', '20').toString()).toBe('200');
    expect(() => percentOf('100', '101')).toThrow('between 0 and 100');
  });
  it('derives settlement totals from signed line types', () => {
    const totals = settlementTotals([
      { type: 'LOAD_PAY', amount: '1000' },
      { type: 'REIMBURSEMENT', amount: '40' },
      { type: 'PER_DIEM', amount: '69' },
      { type: 'BONUS', amount: '50' },
      { type: 'DEDUCTION', amount: '200' },
      { type: 'ADVANCE', amount: '100' },
    ]);
    expect(totals.netPay.toString()).toBe('859');
    expect(totals.grossPay.toString()).toBe('1000');
  });
  it('rejects payment overallocations and duplicated invoices', () => {
    expect(() =>
      validatePaymentAllocation('100', [
        { invoiceId: 'a', amount: '101', balance: '1000' },
      ]),
    ).toThrow('exceed');
    expect(() =>
      validatePaymentAllocation('100', [
        { invoiceId: 'a', amount: '100', balance: '99' },
      ]),
    ).toThrow('balance');
    expect(() =>
      validatePaymentAllocation('100', [
        { invoiceId: 'a', amount: '50', balance: '100' },
        { invoiceId: 'a', amount: '50', balance: '100' },
      ]),
    ).toThrow('once');
  });
  it('requires confirmed hours for hourly pay', () => {
    expect(driverPay('HOURLY', '25', '542', '3000')).toBeNull();
    expect(driverPay('PER_MILE', '0.65', '542', '3000')?.toString()).toBe(
      '352.3',
    );
  });
});
