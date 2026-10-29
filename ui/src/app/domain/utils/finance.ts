import { Driver } from '../../features/drivers/drivers.models';
import { Load } from '../../features/loads/loads.models';
import { SettlementLineItem } from '../../features/settlements/settlements.models';
import { TripSegment } from '../../features/trips/trips.models';
import { money, sumMoney } from './money';
import { calculateTripMiles } from './route';
export const calculateTripRevenue = (loads: Load[]) =>
  sumMoney(loads.filter((l) => l.status !== 'CANCELLED').map((l) => Number(l.rate)));
export const calculateTripMargin = (revenue: number, costs: number[]) =>
  money(revenue - sumMoney(costs));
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
      return money(rate);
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
