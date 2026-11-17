import { Driver } from '../../features/drivers/drivers.models';
import { Load } from '../../features/loads/loads.models';
import { SettlementLineItem } from '../../features/settlements/settlements.models';
import { money, sumMoney } from './money';
export const calculateTripRevenue = (loads: Load[]) =>
  sumMoney(loads.filter((l) => l.status !== 'CANCELLED').map((l) => Number(l.rate)));
export const calculateTripMargin = (revenue: number, costs: number[]) =>
  money(revenue - sumMoney(costs));
/** Planning only. Historical costs come from the API earning ledger. */
export function estimatedDriverPay(
  driver: Driver | undefined,
  loads: Load[],
  actualMiles: number | null,
): number {
  const rate = Number(driver?.defaultPayRate ?? 0);
  switch (driver?.defaultPayMethod) {
    case 'PER_MILE':
      return money((actualMiles ?? 0) * rate);
    case 'PERCENTAGE':
      return money(
        (calculateTripRevenue(
          loads.filter((load) => ['DELIVERED', 'INVOICED', 'PAID'].includes(load.status)),
        ) *
          rate) /
          100,
      );
    case 'FLAT_RATE':
      return money(
        rate *
          (driver.flatRateUnit === 'PER_TRIP'
            ? 1
            : loads.filter((load) => ['DELIVERED', 'INVOICED', 'PAID'].includes(load.status))
                .length),
      );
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
