import { Driver } from '../../features/drivers/drivers.models';
import { AllocationMethod } from '../../features/expenses/expenses.models';
import { Load } from '../../features/loads/loads.models';
import { SettlementLineItem } from '../../features/settlements/settlements.models';
import { TripSegment } from '../../features/trips/trips.models';
import { money, splitMoney, sumMoney } from './money';
import { calculateTripMiles, loadMileageWeights } from './route';
export const calculateTripRevenue = (loads: Load[]) =>
  sumMoney(loads.filter((l) => l.status !== 'CANCELLED').map((l) => Number(l.rate)));
export const calculateTripProfit = (revenue: number, costs: number[]) =>
  money(revenue - sumMoney(costs));
export const calculateLoadProfit = calculateTripProfit;
export function allocateExpense(
  amount: number,
  loads: Load[],
  segments: TripSegment[],
  method: AllocationMethod,
  manual: { loadId: string; amount: number }[] = [],
) {
  if (method === 'NONE') return [];
  if (method === 'MANUAL') {
    if (
      new Set(manual.map((r) => r.loadId)).size !== manual.length ||
      manual.some(
        (r) => !loads.some((l) => l.id === r.loadId) || !Number.isFinite(r.amount) || r.amount < 0,
      ) ||
      sumMoney(manual.map((r) => r.amount)) > money(amount)
    )
      throw Error(
        'Allocations must be nonnegative, belong to this trip, and not exceed the expense.',
      );
    return manual.map((r) => ({ ...r, amount: money(r.amount) }));
  }
  const weights =
    method === 'REVENUE'
      ? loads.map((l) => Number(l.rate))
      : method === 'EQUAL'
        ? loads.map(() => 1)
        : loadMileageWeights(
            loads.map((l) => l.id),
            segments,
            method === 'ATTRIBUTABLE_MILES',
          );
  const amounts = splitMoney(amount, weights);
  return loads.map((l, i) => ({ loadId: l.id, amount: amounts[i] }));
}
export function estimatedDriverPay(
  driver: Driver | undefined,
  loads: Load[],
  segments: TripSegment[],
): number {
  const rate = Number(driver?.defaultPayRate ?? 0);
  switch (driver?.defaultPayMethod) {
    case 'PER_MILE':
      return money(calculateTripMiles(segments).totalMiles * rate);
    case 'PERCENTAGE':
      return money((calculateTripRevenue(loads) * rate) / 100);
    case 'FLAT_RATE':
      return money(loads.length * rate);
    // Hourly/salary/custom need a confirmed period line; no invented hours or repeated salary per trip.
    default:
      return 0;
  }
}
export function calculateSettlement(lines: Pick<SettlementLineItem, 'type' | 'amount'>[]) {
  const sum = (type: SettlementLineItem['type']) =>
    sumMoney(lines.filter((l) => l.type === type).map((l) => Math.abs(Number(l.amount))));
  const grossPay = sum('LOAD_PAY'),
    reimbursements = sum('REIMBURSEMENT'),
    deductions = sum('DEDUCTION'),
    perDiem = sum('PER_DIEM'),
    bonus = sum('BONUS'),
    advance = sum('ADVANCE');
  return {
    grossPay,
    reimbursements,
    deductions,
    perDiem,
    bonus,
    advance,
    netPay: money(
      grossPay +
        reimbursements +
        perDiem +
        bonus +
        sumMoney(lines.filter((l) => l.type === 'OTHER').map((l) => Number(l.amount))) -
        deductions -
        advance,
    ),
  };
}
