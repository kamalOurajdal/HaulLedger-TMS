import { Injectable, inject } from '@angular/core';
import { WorkspaceState } from './workspace-state';
import { FinancialSummary } from '../../domain/models/models';
import { calculateTripMiles, loadMileageWeights } from '../../domain/utils/route';
import {
  calculateTripRevenue,
  estimatedDriverPay,
  calculateTripProfit,
} from '../../domain/utils/finance';
import { money, splitMoney, sumMoney } from '../../domain/utils/money';
const empty = (): FinancialSummary => ({
  revenue: 0,
  expenses: 0,
  operatingCost: 0,
  driverCost: 0,
  profit: 0,
  loadedMiles: 0,
  deadheadMiles: 0,
  totalMiles: 0,
  unallocatedCost: 0,
});
@Injectable({ providedIn: 'root' })
export class ProfitabilityService {
  private data = inject(WorkspaceState);
  /** Settlement reimbursements/recoveries move cash; the original expense remains authoritative. */
  private tripDriverCost(id: string): number {
    const trip = this.data.trips().find((t) => t.id === id),
      loads = this.data.tripLoads(id),
      ids = loads.map((l) => l.id);
    const recorded = this.data
      .settlementLines()
      .filter((l) => l.type === 'LOAD_PAY' && !!l.loadId && ids.includes(l.loadId));
    const remaining = loads.filter((l) => !recorded.some((line) => line.loadId === l.id));
    const estimate = estimatedDriverPay(
      this.data.drivers().find((d) => d.id === trip?.driverId),
      loads,
      this.data.tripSegments().filter((s) => s.tripId === id),
    );
    const weights = loadMileageWeights(
      ids,
      this.data.tripSegments().filter((s) => s.tripId === id),
    );
    const shares = splitMoney(estimate, weights);
    const perDiem = sumMoney(
      this.data
        .perDiems()
        .filter((p) => p.tripId === id && ['APPROVED', 'SETTLED'].includes(p.status))
        .map((p) => p.amount),
    );
    return money(
      sumMoney(recorded.map((l) => l.amount)) +
        remaining.reduce((n, l) => n + (shares[ids.indexOf(l.id)] || 0), 0) +
        (loads.length ? 0 : estimate) +
        perDiem,
    );
  }
  tripFinance(id: string): FinancialSummary {
    const trip = this.data.trips().find((t) => t.id === id);
    if (!trip) return empty();
    const loads = this.data.tripLoads(id),
      segments = this.data.tripSegments().filter((s) => s.tripId === id),
      miles = calculateTripMiles(segments);
    const revenue = calculateTripRevenue(loads),
      expenses = sumMoney(this.data.tripExpenses(id).map((e) => e.amount));
    const operatingCost = money(
      miles.totalMiles * this.data.profitabilitySettings().operatingCostPerMile,
    );
    const driverExpense = sumMoney(
      this.data
        .tripExpenses(id)
        .filter((e) => this.data.categoryKey(e.categoryId) === 'DRIVER_PAY')
        .map((e) => e.amount),
    );
    const driverCost = Math.max(0, money(this.tripDriverCost(id) - driverExpense));
    const shared = this.data.tripExpenses(id).filter((e) => !e.loadId);
    const allocated = sumMoney(
      this.data
        .allocations()
        .filter(
          (a) => shared.some((e) => e.id === a.expenseId) && loads.some((l) => l.id === a.loadId),
        )
        .map((a) => a.amount),
    );
    const unallocatedCost = money(
      sumMoney(shared.map((e) => e.amount)) -
        allocated +
        (loads.length ? 0 : operatingCost + driverCost),
    );
    return {
      revenue,
      expenses,
      operatingCost,
      driverCost,
      profit: calculateTripProfit(revenue, [expenses, operatingCost, driverCost]),
      ...miles,
      unallocatedCost,
    };
  }
  loadFinance(id: string): FinancialSummary {
    const load = this.data.loads().find((l) => l.id === id);
    if (!load) return empty();
    const trip = this.data.loadTrip(id),
      loads = trip ? this.data.tripLoads(trip.id) : [],
      index = loads.findIndex((l) => l.id === id);
    const segments = this.data.tripSegments().filter((s) => s.tripId === trip?.id),
      weights = loadMileageWeights(
        loads.map((l) => l.id),
        segments,
      ),
      f = trip ? this.tripFinance(trip.id) : empty();
    const direct = sumMoney(
      this.data
        .expenses()
        .filter((e) => e.loadId === id)
        .map((e) => e.amount),
    );
    const allocated = sumMoney(
      this.data
        .allocations()
        .filter(
          (a) =>
            a.loadId === id &&
            this.data
              .expenses()
              .some((e) => e.id === a.expenseId && !e.loadId && e.tripId === trip?.id),
        )
        .map((a) => a.amount),
    );
    const expenses = money(direct + allocated),
      operatingCost = splitMoney(f.operatingCost, weights)[index] || 0,
      driverCost = splitMoney(f.driverCost, weights)[index] || 0;
    const loadedMiles = loadMileageWeights([id], segments, false)[0] || 0,
      attributableMiles = loadMileageWeights([id], segments, true)[0] || 0;
    const revenue = load.status === 'CANCELLED' ? 0 : load.rate;
    return {
      revenue,
      expenses,
      operatingCost,
      driverCost,
      profit: calculateTripProfit(revenue, [expenses, operatingCost, driverCost]),
      loadedMiles,
      deadheadMiles: attributableMiles - loadedMiles,
      totalMiles: attributableMiles,
    };
  }
  companyFinance(): FinancialSummary {
    const trips = this.data
      .trips()
      .filter((t) => t.status !== 'CANCELLED')
      .map((t) => this.tripFinance(t.id));
    const revenue = calculateTripRevenue(this.data.loads()),
      expenses = sumMoney(this.data.expenses().map((e) => e.amount)),
      operatingCost = sumMoney(trips.map((t) => t.operatingCost));
    const unlinkedEarnings = sumMoney(
      this.data
        .settlementLines()
        .filter((l) => ['LOAD_PAY', 'BONUS', 'OTHER'].includes(l.type) && !l.loadId)
        .map((l) => l.amount),
    );
    const unlinkedPerDiem = sumMoney(
      this.data
        .perDiems()
        .filter((p) => !p.tripId && ['APPROVED', 'SETTLED'].includes(p.status))
        .map((p) => p.amount),
    );
    const driverCost = money(
      sumMoney(trips.map((t) => t.driverCost)) + unlinkedEarnings + unlinkedPerDiem,
    );
    return {
      ...calculateTripMiles(
        this.data
          .tripSegments()
          .filter((s) =>
            this.data.trips().some((t) => t.id === s.tripId && t.status !== 'CANCELLED'),
          ),
      ),
      revenue,
      expenses,
      operatingCost,
      driverCost,
      profit: calculateTripProfit(revenue, [expenses, operatingCost, driverCost]),
      unallocatedCost: money(
        sumMoney(trips.map((t) => t.unallocatedCost || 0)) +
          sumMoney(
            this.data
              .expenses()
              .filter((e) => !e.tripId && !e.loadId)
              .map((e) => e.amount),
          ),
      ),
    };
  }
  entityFinance(kind: 'truck' | 'trailer' | 'driver', id: string): FinancialSummary {
    const field = kind === 'truck' ? 'truckId' : kind === 'trailer' ? 'trailerId' : 'driverId';
    const trips = this.data.trips().filter((t) => t[field] === id),
      totals = trips.map((t) => this.tripFinance(t.id)),
      summary = empty();
    for (const key of [
      'revenue',
      'operatingCost',
      'driverCost',
      'loadedMiles',
      'deadheadMiles',
      'totalMiles',
    ] as const)
      summary[key] = sumMoney(totals.map((t) => t[key]));
    const expenseIds = new Set(trips.flatMap((t) => this.data.tripExpenses(t.id).map((e) => e.id)));
    summary.expenses = sumMoney(
      this.data
        .expenses()
        .filter((e) => expenseIds.has(e.id) || e[field] === id)
        .map((e) => e.amount),
    );
    summary.profit = calculateTripProfit(summary.revenue, [
      summary.expenses,
      summary.operatingCost,
      summary.driverCost,
    ]);
    return summary;
  }
  reconciliation(id: string) {
    const trip = this.tripFinance(id),
      loadProfit = sumMoney(this.data.tripLoads(id).map((l) => this.loadFinance(l.id).profit));
    return {
      loadProfit,
      tripProfit: trip.profit,
      unallocatedCost: trip.unallocatedCost || 0,
      difference: money(loadProfit - (trip.unallocatedCost || 0) - trip.profit),
    };
  }
}
