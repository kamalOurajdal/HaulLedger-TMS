import { AllocationMethod } from '../../modules/expenses/expenses.enums.js';
import { PayMethod } from '../../modules/fleet/fleet.enums.js';
import { SettlementLineType } from '../../modules/settlements/settlements.enums.js';

import { invariant } from './domain-error.js';
import {
  decimal,
  money,
  positive,
  splitMoney,
  sum,
  type DecimalValue,
} from './money.js';
import { loadMiles, type SegmentMileage } from './route.js';
export function allocateExpense(
  amount: DecimalValue,
  method: AllocationMethod,
  loads: { id: string; rate: DecimalValue }[],
  segments: SegmentMileage[],
  manual: { loadId: string; amount: DecimalValue }[] = [],
) {
  if (method === AllocationMethod.NONE) return [];
  if (method === AllocationMethod.MANUAL) {
    invariant(
      new Set(manual.map((m) => m.loadId)).size === manual.length,
      'INVALID_ALLOCATION',
      'Each load can appear only once.',
      422,
    );
    invariant(
      manual.every(
        (m) => loads.some((l) => l.id === m.loadId) && decimal(m.amount).gte(0),
      ),
      'INVALID_ALLOCATION',
      'Allocations must reference assigned loads with nonnegative amounts.',
      422,
    );
    invariant(
      sum(manual.map((m) => m.amount)).lte(amount),
      'INVALID_ALLOCATION',
      'Allocations exceed the expense amount.',
      422,
    );
    return manual.map((m) => ({ loadId: m.loadId, amount: money(m.amount) }));
  }
  const weights = loads.map((load) =>
    method === AllocationMethod.REVENUE
      ? decimal(load.rate)
      : method === AllocationMethod.EQUAL
        ? decimal(1)
        : loadMiles(
            load.id,
            segments,
            method === AllocationMethod.ATTRIBUTABLE_MILES,
          ),
  );
  const values = splitMoney(amount, weights);
  return loads.map((load, index) => ({
    loadId: load.id,
    amount: values[index]!,
  }));
}
export function settlementTotals(
  lines: { type: SettlementLineType; amount: DecimalValue }[],
) {
  for (const line of lines)
    invariant(
      decimal(line.amount).gte(0),
      'VALIDATION_ERROR',
      'Settlement line amounts cannot be negative.',
      422,
    );
  const total = (...types: SettlementLineType[]) =>
    money(
      sum(lines.filter((l) => types.includes(l.type)).map((l) => l.amount)),
    );
  const grossPay = total(SettlementLineType.LOAD_PAY, SettlementLineType.OTHER);
  const reimbursements = total(SettlementLineType.REIMBURSEMENT);
  const perDiem = total(SettlementLineType.PER_DIEM);
  const bonuses = total(SettlementLineType.BONUS);
  const deductions = total(
    SettlementLineType.DEDUCTION,
    SettlementLineType.ADVANCE,
  );
  return {
    grossPay,
    reimbursements,
    perDiem,
    bonuses,
    deductions,
    netPay: money(
      grossPay
        .plus(reimbursements)
        .plus(perDiem)
        .plus(bonuses)
        .minus(deductions),
    ),
  };
}
export function driverPay(
  method: PayMethod,
  rate: DecimalValue,
  miles: DecimalValue,
  revenue: DecimalValue,
) {
  switch (method) {
    case PayMethod.PER_MILE:
      return money(decimal(rate).mul(miles));
    case PayMethod.PERCENTAGE:
      return money(decimal(rate).mul(revenue).div(100));
    case PayMethod.FLAT_RATE:
      return money(rate);
    default:
      return null; // Hours/period inputs must be confirmed; never invent paid hours.
  }
}
export function validatePaymentAllocation(
  amount: DecimalValue,
  allocations: {
    invoiceId: string;
    amount: DecimalValue;
    balance: DecimalValue;
  }[],
) {
  positive(amount);
  invariant(
    new Set(allocations.map((a) => a.invoiceId)).size === allocations.length,
    'INVALID_ALLOCATION',
    'An invoice can appear only once per payment.',
    422,
  );
  for (const allocation of allocations) {
    positive(allocation.amount);
    invariant(
      decimal(allocation.amount).lte(allocation.balance),
      'OVERPAYMENT',
      'Payment allocation exceeds the invoice balance.',
    );
  }
  invariant(
    sum(allocations.map((a) => a.amount)).lte(amount),
    'INVALID_ALLOCATION',
    'Allocations exceed the payment amount.',
    422,
  );
}
