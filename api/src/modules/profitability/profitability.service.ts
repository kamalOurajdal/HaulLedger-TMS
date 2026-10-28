import { Inject, Injectable } from '@nestjs/common';
import { found } from '../../common/domain/domain-error.js';
import { driverPay } from '../../common/domain/finance.js';
import {
  decimal,
  money,
  ratio,
  positive as requirePositive,
  money as roundedMoney,
  splitMoney,
  sum,
} from '../../common/domain/money.js';
import { loadMiles, tripMiles } from '../../common/domain/route.js';
import { PrismaService } from '../../database/prisma.service.js';
import type { Actor } from '../auth/actor.js';
import { AdjustmentType } from '../expenses/expenses.enums.js';
import { PayMethod } from '../fleet/fleet.enums.js';
import { LoadStatus } from '../loads/loads.enums.js';
import { PerDiemStatus } from '../per-diems/per-diems.enums.js';
import {
  SettlementLineType,
  SettlementStatus,
} from '../settlements/settlements.enums.js';
import { TripLoadStatus, TripStatus } from '../trips/trips.enums.js';
import { EstimateDto } from './estimate.dto.js';
@Injectable()
export class ProfitabilityService {
  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}
  async estimate(a: Actor, d: EstimateDto) {
    const company = await this.db.company.findUniqueOrThrow({
      where: { id: a.companyId },
    });
    const totalMiles = requirePositive(
      decimal(d.loadedMiles).plus(d.deadheadMiles),
      'Total miles',
    );
    const rate = requirePositive(d.rate, 'Offered rate');
    const fuel = roundedMoney(totalMiles.mul(d.fuelCostPerMile));
    const driver = roundedMoney(totalMiles.mul(d.driverCostPerMile));
    const other = roundedMoney(totalMiles.mul(d.otherCostPerMile));
    const operating = roundedMoney(
      totalMiles.mul(company.operatingCostPerMile),
    );
    const costs = fuel.plus(driver).plus(other).plus(operating);
    const profit = rate.minus(costs);
    return {
      rate,
      loadedMiles: decimal(d.loadedMiles),
      deadheadMiles: decimal(d.deadheadMiles),
      totalMiles,
      fuel,
      driver,
      other,
      operating,
      costs,
      profit,
      profitPerMile: profit.div(totalMiles).toDecimalPlaces(4),
      revenuePerMile: rate.div(totalMiles).toDecimalPlaces(4),
      targetProfitPerMile: company.targetProfitPerMile,
      minimumRate: roundedMoney(
        costs.plus(totalMiles.mul(company.targetProfitPerMile)),
      ),
    };
  }
  async trip(a: Actor, id: string) {
    return found((await this.trips(a, [id]))[0], 'Trip');
  }
  async trips(a: Actor, tripIds?: string[]) {
    const trips = await this.db.trip.findMany({
      where: {
        companyId: a.companyId,
        ...(tripIds ? { id: { in: tripIds } } : {}),
      },
      include: {
        driver: true,
        company: true,
        tripLoad_trip: {
          where: {
            status: { not: TripLoadStatus.REMOVED },
            load: { status: { not: LoadStatus.CANCELLED }, deletedAt: null },
          },
          include: { load: true },
        },
        tripSegment_trip: { include: { tripSegmentLoad_tripSegment: true } },
      },
    });
    const ids = trips.flatMap((t) => t.tripLoad_trip.map((l) => l.loadId));
    const allTripIds = trips.map((t) => t.id);
    const [allExpenses, allSettlementLines, allPerDiems] = await Promise.all([
      this.db.expense.findMany({
        where: {
          companyId: a.companyId,
          deletedAt: null,
          OR: [
            { tripId: { in: allTripIds } },
            { loadId: { in: ids }, tripId: null },
          ],
        },
        include: {
          expenseAllocation_expense: true,
          driverExpenseAdjustment_expense: true,
        },
      }),
      this.db.settlementLineItem.findMany({
        where: {
          companyId: a.companyId,
          loadId: { in: ids },
          type: SettlementLineType.LOAD_PAY,
          settlement: {
            status: { in: [SettlementStatus.APPROVED, SettlementStatus.PAID] },
          },
        },
      }),
      this.db.perDiemEntry.findMany({
        where: {
          companyId: a.companyId,
          tripId: { in: allTripIds },
          status: { in: [PerDiemStatus.APPROVED, PerDiemStatus.SETTLED] },
        },
      }),
    ]);
    return trips.map((trip) => {
      const id = trip.id;
      const loads = trip.tripLoad_trip.map((l) => l.load);
      const loadIds = new Set(loads.map((l) => l.id));
      const expenses = allExpenses.filter(
        (e) =>
          e.tripId === id || (!e.tripId && e.loadId && loadIds.has(e.loadId)),
      );
      const settlementLines = allSettlementLines.filter(
        (l) => l.loadId && loadIds.has(l.loadId),
      );
      const perDiems = allPerDiems.filter((p) => p.tripId === id);
      const segments = trip.tripSegment_trip.map((s) => ({
        ...s,
        loadIds: s.tripSegmentLoad_tripSegment.map((l) => l.loadId),
      }));
      const mileage = tripMiles(segments);
      const revenue = sum(loads.map((l) => l.rate));
      const expenseTotal = sum(expenses.map((e) => e.amount));
      const estimate =
        trip.status === TripStatus.CANCELLED
          ? decimal(0)
          : driverPay(
              trip.driver.defaultPayMethod,
              trip.driver.defaultPayRate,
              mileage.totalMiles,
              revenue,
            );
      const weights = loads.map((l) => loadMiles(l.id, segments));
      const driverWeights = loads.map((l, i) =>
        trip.driver.defaultPayMethod === PayMethod.PERCENTAGE
          ? l.rate
          : weights[i]!,
      );
      const estimatedShares = splitMoney(estimate ?? 0, driverWeights);
      const driverShares = loads.map((load, index) => {
        const lines = settlementLines.filter((l) => l.loadId === load.id);
        return lines.length
          ? sum(lines.map((l) => l.amount))
          : estimatedShares[index]!;
      });
      const perDiemCost = sum(perDiems.map((p) => p.amount));
      const operatingCost =
        trip.status === TripStatus.CANCELLED
          ? decimal(0)
          : money(mileage.totalMiles.mul(trip.company.operatingCostPerMile));
      const supplementary = splitMoney(
        perDiemCost.plus(operatingCost),
        weights,
      );
      const driverCost = loads.length
        ? sum(driverShares).plus(perDiemCost)
        : (estimate ?? decimal(0)).plus(perDiemCost);
      const loadResults = loads.map((load, index) => {
        const direct = sum(
          expenses.filter((e) => e.loadId === load.id).map((e) => e.amount),
        );
        const allocated = sum(
          expenses
            .filter((e) => !e.loadId)
            .flatMap((e) =>
              e.expenseAllocation_expense
                .filter((v) => v.loadId === load.id)
                .map((v) => v.amount),
            ),
        );
        const costs = direct
          .plus(allocated)
          .plus(driverShares[index]!)
          .plus(supplementary[index]!);
        return {
          loadId: load.id,
          loadNumber: load.loadNumber,
          revenue: load.rate,
          directExpenses: direct,
          allocatedExpenses: allocated,
          driverCost: driverShares[index]!,
          operatingAndPerDiemCost: supplementary[index]!,
          costs,
          profit: load.rate.minus(costs),
          attributableMiles: weights[index]!,
        };
      });
      const costs = expenseTotal.plus(driverCost).plus(operatingCost);
      const profit = revenue.minus(costs);
      const allocatedCosts = sum(loadResults.map((l) => l.costs));
      const unallocatedAmount = costs.minus(allocatedCosts);
      return {
        tripId: id,
        revenue,
        expenses: expenseTotal,
        driverCost,
        operatingCost,
        costs,
        profit,
        ...mileage,
        revenuePerMile: ratio(revenue, mileage.totalMiles),
        costPerMile: ratio(costs, mileage.totalMiles),
        profitPerMile: ratio(profit, mileage.totalMiles),
        unallocatedAmount,
        loadProfits: loadResults,
        reconciliationDifference: sum(loadResults.map((l) => l.profit))
          .minus(unallocatedAmount)
          .minus(profit),
        driverPayNeedsConfirmation:
          estimate === null &&
          loads.some((l) => !settlementLines.some((s) => s.loadId === l.id)),
        missingMileageSegments: segments.filter(
          (s) => s.actualMiles === null && s.plannedMiles.eq(0),
        ).length,
        driverRecovery: sum(
          expenses.flatMap((e) =>
            e.driverExpenseAdjustment_expense
              .filter((v) => v.type === AdjustmentType.DEDUCT)
              .map((v) => v.amount),
          ),
        ),
      };
    });
  }
  async load(a: Actor, id: string) {
    const load = found(
      await this.db.load.findFirst({
        where: { companyId: a.companyId, id, deletedAt: null },
      }),
      'Load',
    );
    const assignment = await this.db.tripLoad.findFirst({
      where: {
        companyId: a.companyId,
        loadId: id,
        status: { not: TripLoadStatus.REMOVED },
      },
    });
    if (assignment) {
      const result = await this.trip(a, assignment.tripId);
      return {
        ...found(
          result.loadProfits.find((l) => l.loadId === id),
          'Active trip load',
        ),
        tripId: assignment.tripId,
      };
    }
    const expenses = await this.db.expense.findMany({
      where: { companyId: a.companyId, loadId: id, deletedAt: null },
    });
    const costs = sum(expenses.map((e) => e.amount));
    const revenue =
      load.status === LoadStatus.CANCELLED ? decimal(0) : load.rate;
    return {
      loadId: id,
      revenue,
      costs,
      profit: revenue.minus(costs),
      unallocatedAmount: decimal(0),
    };
  }
  async truck(a: Actor, id: string) {
    found(
      await this.db.truck.findFirst({ where: { companyId: a.companyId, id } }),
      'Truck',
    );
    const trips = await this.db.trip.findMany({
      where: { companyId: a.companyId, truckId: id },
      select: { id: true },
    });
    const results = await this.trips(
      a,
      trips.map((t) => t.id),
    );
    const unassigned = await this.db.expense.findMany({
      where: {
        companyId: a.companyId,
        truckId: id,
        tripId: null,
        loadId: null,
        deletedAt: null,
      },
    });
    const overhead = sum(unassigned.map((e) => e.amount));
    return {
      truckId: id,
      ...this.summarize(results),
      unassignedExpenses: overhead,
      costs: sum(results.map((r) => r.costs)).plus(overhead),
      profit: sum(results.map((r) => r.profit)).minus(overhead),
    };
  }
  async customer(a: Actor, id: string) {
    found(
      await this.db.customer.findFirst({
        where: { companyId: a.companyId, id },
      }),
      'Customer',
    );
    const loads = await this.db.load.findMany({
      where: {
        companyId: a.companyId,
        customerId: id,
        deletedAt: null,
        status: { not: LoadStatus.CANCELLED },
      },
      select: { id: true },
    });
    const results = await Promise.all(loads.map((l) => this.load(a, l.id)));
    return { customerId: id, ...this.summarize(results) };
  }
  async overview(a: Actor) {
    const [
      trips,
      unassignedExpenses,
      unassignedLoads,
      unassignedPay,
      unassignedPerDiems,
    ] = await Promise.all([
      this.db.trip.findMany({
        where: { companyId: a.companyId },
        select: { id: true },
      }),
      this.db.expense.findMany({
        where: {
          companyId: a.companyId,
          tripId: null,
          loadId: null,
          deletedAt: null,
        },
      }),
      this.db.load.findMany({
        where: {
          companyId: a.companyId,
          deletedAt: null,
          tripLoad_load: { none: { status: { not: TripLoadStatus.REMOVED } } },
        },
        select: { id: true, rate: true, status: true },
      }),
      this.db.settlementLineItem.findMany({
        where: {
          companyId: a.companyId,
          type: { in: [SettlementLineType.BONUS, SettlementLineType.OTHER] },
          settlement: {
            status: { in: [SettlementStatus.APPROVED, SettlementStatus.PAID] },
          },
        },
      }),
      this.db.perDiemEntry.findMany({
        where: {
          companyId: a.companyId,
          tripId: null,
          status: { in: [PerDiemStatus.APPROVED, PerDiemStatus.SETTLED] },
        },
      }),
    ]);
    // Bound report concurrency to avoid exhausting the PostgreSQL connection pool.
    const tripResults = await this.trips(
      a,
      trips.map((t) => t.id),
    );
    const direct = await this.db.expense.groupBy({
      by: ['loadId'],
      where: {
        companyId: a.companyId,
        deletedAt: null,
        loadId: { in: unassignedLoads.map((load) => load.id) },
      },
      _sum: { amount: true },
    });
    const loadResults = unassignedLoads.map((load) => {
      const revenue =
          load.status === LoadStatus.CANCELLED ? decimal(0) : load.rate,
        costs =
          direct.find((row) => row.loadId === load.id)?._sum.amount ??
          decimal(0);
      return { revenue, costs, profit: revenue.minus(costs) };
    });
    const ledgerOverhead = sum(unassignedExpenses.map((e) => e.amount));
    const unassignedDriverCost = sum(unassignedPay.map((l) => l.amount)).plus(
      sum(unassignedPerDiems.map((p) => p.amount)),
    );
    const totals = this.summarize([...tripResults, ...loadResults]);
    const costs = totals.costs.plus(ledgerOverhead).plus(unassignedDriverCost);
    return {
      ...totals,
      expenses: sum(tripResults.map((t) => t.expenses))
        .plus(ledgerOverhead)
        .plus(sum(loadResults.map((l) => l.costs))),
      driverCost: sum(tripResults.map((t) => t.driverCost)).plus(
        unassignedDriverCost,
      ),
      operatingCost: sum(tripResults.map((t) => t.operatingCost)),
      loadedMiles: sum(tripResults.map((t) => t.loadedMiles)),
      deadheadMiles: sum(tripResults.map((t) => t.deadheadMiles)),
      totalMiles: sum(tripResults.map((t) => t.totalMiles)),
      costs,
      profit: totals.revenue.minus(costs),
      unallocatedAmount: sum(tripResults.map((r) => r.unallocatedAmount)),
      unassignedExpenses: ledgerOverhead,
      unassignedDriverCost,
      scope:
        'Commercial load revenue, operating ledger expenses, estimated or confirmed trip pay, and approved unassigned driver earnings',
    };
  }
  private summarize(
    rows: {
      revenue: import('../../generated/prisma/client.js').Prisma.Decimal;
      costs: import('../../generated/prisma/client.js').Prisma.Decimal;
      profit: import('../../generated/prisma/client.js').Prisma.Decimal;
    }[],
  ) {
    return {
      revenue: sum(rows.map((r) => r.revenue)),
      costs: sum(rows.map((r) => r.costs)),
      profit: sum(rows.map((r) => r.profit)),
    };
  }
}
