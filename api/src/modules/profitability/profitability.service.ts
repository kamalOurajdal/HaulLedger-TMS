import { Inject, Injectable } from '@nestjs/common';
import { found } from '../../common/domain/domain-error.js';
import { decimal, ratio, sum } from '../../common/domain/money.js';
import {
  calculateTripMiles,
  fleetMiles,
  tripMileageSummary,
  fleetDeadheadSummary,
} from '../../common/domain/trip-mileage.js';
import { dateRange } from '../../common/dto/query.dto.js';
import { ListQuery } from '../../common/query/list-query.dto.js';
import { PrismaService } from '../../database/prisma.service.js';
import type { Actor } from '../auth/actor.js';
import { ExpenseCategoryKey } from '../expenses/expenses.enums.js';
import { LoadStatus } from '../loads/loads.enums.js';
import { PerDiemStatus } from '../per-diems/per-diems.enums.js';
import {
  SettlementLineType,
  SettlementStatus,
} from '../settlements/settlements.enums.js';
import { TripLoadStatus } from '../trips/trips.enums.js';

// Keep each profitability batch bounded, even for large companies.
const TRIP_BATCH_SIZE = 200;

// Group once instead of scanning every expense/earning for every trip.
function groupByTrip<T extends { tripId: string | null }>(
  rows: T[],
): Map<string, T[]> {
  const groups = new Map<string, T[]>();

  for (const row of rows) {
    if (!row.tripId) continue;
    const group = groups.get(row.tripId);
    if (group) group.push(row);
    else groups.set(row.tripId, [row]);
  }

  return groups;
}

@Injectable()
export class ProfitabilityService {
  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}

  async trip(a: Actor, id: string) {
    return found((await this.trips(a, [id]))[0], 'Trip');
  }

  /**
   * Build profitability for a known set of trips.
   * For large reports, call this through tripSummaryBatches() rather than
   * passing an entire company's trip history in one request.
   */
  async trips(
    a: Actor,
    tripIds?: string[],
    period = new ListQuery(),
    filter: { truckId?: string } = {},
  ) {
    // An empty selection should never trigger four database calls.
    if (tripIds && tripIds.length === 0) return [];

    const trips = await this.db.trip.findMany({
      where: {
        companyId: a.companyId,
        ...(tripIds ? { id: { in: tripIds } } : {}),
        ...(filter.truckId ? { truckId: filter.truckId } : {}),
        startDate: dateRange(period),
      },
      include: {
        payPolicy: {
          select: { method: true, flatRateUnit: true, legacy: true },
        },
        tripLoad_trip: {
          where: {
            status: { not: TripLoadStatus.REMOVED },
            load: { status: { not: LoadStatus.CANCELLED } },
          },
          select: {
            loadId: true,
            status: true,
            load: { select: { id: true, rate: true } },
            payPolicy: {
              select: { method: true, flatRateUnit: true },
            },
          },
        },
      },
    });

    if (!trips.length) return [];

    const ids = trips.map((trip) => trip.id);
    const tripsByLoad = new Map<string, string[]>();
    for (const trip of trips)
      for (const link of trip.tripLoad_trip) {
        const assigned = tripsByLoad.get(link.loadId) ?? [];
        assigned.push(trip.id);
        tripsByLoad.set(link.loadId, assigned);
      }
    const loadIds = [...tripsByLoad.keys()];

    // Only fetch fields used by the calculations, not complete related rows.
    const [expenses, earnings, perDiems] = await Promise.all([
      this.db.expense.findMany({
        where: {
          companyId: a.companyId,
          OR: [
            { tripId: { in: ids } },
            ...(loadIds.length ? [{ loadId: { in: loadIds } }] : []),
          ],
        },
        select: {
          tripId: true,
          loadId: true,
          amount: true,
          category: { select: { systemKey: true } },
          fuelTransaction_expense: {
            select: { id: true },
            take: 1, // We only need to know whether a link exists.
          },
        },
      }),
      this.db.driverEarning.findMany({
        where: { companyId: a.companyId, tripId: { in: ids } },
        select: {
          tripId: true,
          loadId: true,
          amount: true,
          sourceKey: true,
        },
      }),
      this.db.perDiemEntry.findMany({
        where: {
          companyId: a.companyId,
          tripId: { in: ids },
          status: { in: [PerDiemStatus.APPROVED, PerDiemStatus.SETTLED] },
        },
        select: { tripId: true, amount: true },
      }),
    ]);

    const expensesByTrip = new Map<string, typeof expenses>();
    for (const expense of expenses) {
      const assignedTrips = expense.tripId
        ? [expense.tripId]
        : (tripsByLoad.get(expense.loadId ?? '') ?? []);
      for (const tripId of assignedTrips) {
        const group = expensesByTrip.get(tripId);
        if (group) group.push(expense);
        else expensesByTrip.set(tripId, [expense]);
      }
    }
    const earningsByTrip = groupByTrip(earnings);
    const perDiemsByTrip = groupByTrip(perDiems);

    return trips.map((trip) => {
      const links = trip.tripLoad_trip;
      const tripExpenses = expensesByTrip.get(trip.id) ?? [];
      const earnedPay = earningsByTrip.get(trip.id) ?? [];
      const tripPerDiems = perDiemsByTrip.get(trip.id) ?? [];

      // Build one lookup set for load-related earning checks.
      const paidLoadIds = new Set(
        earnedPay
          .map((earning) => earning.loadId)
          .filter((loadId): loadId is string => loadId !== null),
      );
      const loads = links.map((link) => link.load);
      const actualMiles = calculateTripMiles(trip);

      // Keep the existing financial rules and Decimal arithmetic.
      // Cancellation removes unfinished assignments, not earned deliveries.
      const revenue = sum(loads.map((load) => load.rate));
      const expenseTotal = sum(tripExpenses.map((expense) => expense.amount));
      const fuel = sum(
        tripExpenses
          .filter((expense) => this.isFuel(expense))
          .map((expense) => expense.amount),
      );
      const basePay = sum(earnedPay.map((earning) => earning.amount));
      const perDiemCost = sum(tripPerDiems.map((entry) => entry.amount));
      const driverCost = basePay.plus(perDiemCost);
      const costs = expenseTotal.plus(driverCost);
      const margin = revenue.minus(costs);

      const requiresTripPay =
        trip.status === 'COMPLETED' &&
        earnedPay.length === 0 &&
        (trip.payPolicy?.method === 'PER_MILE' ||
          (trip.payPolicy?.method === 'FLAT_RATE' &&
            trip.payPolicy.flatRateUnit === 'PER_TRIP'));

      const missingLoadPay = links.some(
        (link) =>
          link.status === 'COMPLETED' &&
          (link.payPolicy?.method === 'PERCENTAGE' ||
            (link.payPolicy?.method === 'FLAT_RATE' &&
              link.payPolicy.flatRateUnit === 'PER_LOAD')) &&
          !paidLoadIds.has(link.loadId),
      );

      const legacyPayNeedsReview =
        trip.payPolicy?.legacy === true &&
        trip.payPolicy.method === 'PER_MILE' &&
        earnedPay.some((earning) =>
          earning.sourceKey.startsWith('legacy-line:'),
        ) &&
        loads.some((load) => !paidLoadIds.has(load.id));

      return {
        tripId: trip.id,
        revenue,
        expenses: expenseTotal,
        fuel,
        otherDirectCosts: expenseTotal.minus(fuel),
        driverCost,
        perDiemCost,
        costs,
        margin,
        truckId: trip.truckId,
        status: trip.status,
        startOdometer: trip.startOdometer,
        endOdometer: trip.endOdometer,
        ...tripMileageSummary(trip),
        totalMiles: actualMiles,
        revenuePerMile: actualMiles?.gt(0) ? ratio(revenue, actualMiles) : null,
        costPerMile: actualMiles?.gt(0) ? ratio(costs, actualMiles) : null,
        marginPerMile: actualMiles?.gt(0) ? ratio(margin, actualMiles) : null,
        driverPayEstimated: false,
        driverPayNeedsConfirmation:
          (!!trip.startedAt && !trip.payPolicy) ||
          requiresTripPay ||
          missingLoadPay ||
          legacyPayNeedsReview,
      };
    });
  }

  /**
   * Fetch trip summaries in bounded chunks using a unique ID cursor.
   * This prevents loading all related expenses/earnings at once.
   * Results across batches are not a transactionally consistent snapshot.
   */
  private async *tripSummaryBatches(
    a: Actor,
    period: ListQuery,
    truckId?: string,
  ) {
    let cursor: string | undefined;

    while (true) {
      const rows = await this.db.trip.findMany({
        where: {
          companyId: a.companyId,
          ...(truckId ? { truckId } : {}),
          startDate: dateRange(period),
        },
        select: { id: true },
        orderBy: { id: 'asc' },
        take: TRIP_BATCH_SIZE,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      });

      if (rows.length === 0) return;

      yield await this.trips(
        a,
        rows.map((row) => row.id),
        period,
        truckId ? { truckId } : {},
      );

      cursor = rows[rows.length - 1]!.id;
      if (rows.length < TRIP_BATCH_SIZE) return;
    }
  }

  async truck(a: Actor, id: string, period = new ListQuery()) {
    found(
      await this.db.truck.findFirst({
        where: { companyId: a.companyId, id },
        select: { id: true },
      }),
      'Truck',
    );

    // Filter the truck and date in SQL; don't fetch every historic trip ID.
    const results: Awaited<ReturnType<ProfitabilityService['trips']>> = [];
    for await (const batch of this.tripSummaryBatches(a, period, id)) {
      results.push(...batch);
    }

    const assetExpenses = await this.db.expense.aggregate({
      where: {
        companyId: a.companyId,
        truckId: id,
        tripId: null,
        loadId: null,
        date: dateRange(period),
      },
      _sum: { amount: true },
    });

    const revenue = sum(results.map((r) => r.revenue));
    const assetCosts = decimal(assetExpenses._sum.amount ?? 0);
    const costs = sum(results.map((r) => r.costs)).plus(assetCosts);
    const totalMiles = fleetMiles(results);

    return {
      truckId: id,
      trips: results.length,
      revenue,
      expenses: sum(results.map((r) => r.expenses)).plus(assetCosts),
      driverCost: sum(results.map((r) => r.driverCost)),
      assetCosts,
      costs,
      margin: revenue.minus(costs),
      totalMiles,
      ...fleetDeadheadSummary(results),
      costPerMile: totalMiles.gt(0) ? ratio(costs, totalMiles) : null,
      marginPerMile: totalMiles.gt(0)
        ? ratio(revenue.minus(costs), totalMiles)
        : null,
    };
  }

  async customer(a: Actor, id: string, period = new ListQuery()) {
    found(
      await this.db.customer.findFirst({
        where: { companyId: a.companyId, id },
        select: { id: true },
      }),
      'Customer',
    );

    // SQL calculates the sums and count instead of returning every load.
    const result = await this.db.load.aggregate({
      where: {
        companyId: a.companyId,
        customerId: id,
        status: { not: LoadStatus.CANCELLED },
        createdAt: dateRange(period),
      },
      _count: { _all: true },
      _sum: { rate: true, estimatedRouteMiles: true },
    });

    const revenue = decimal(result._sum.rate ?? 0);
    const totalMiles = decimal(result._sum.estimatedRouteMiles ?? 0);
    const count = result._count._all;

    return {
      customerId: id,
      revenue,
      loads: count,
      averageRate: count ? revenue.div(count) : decimal(0),
      totalMiles,
      revenuePerMile: ratio(revenue, totalMiles),
    };
  }

  async overview(a: Actor, period = new ListQuery()) {
    const companyId = a.companyId;
    const range = dateRange(period);
    const expenseWhere = { companyId, date: range };

    // Use SQL sums for figures that don't require per-trip business rules.
    // These queries return one aggregate row each, not all ledger records.
    const [
      loadTotals,
      expenseTotals,
      directTripTotals,
      assetTotals,
      overheadTotals,
      fuelTotals,
      extraPayTotals,
      perDiemTotals,
      periodPayTotals,
    ] = await Promise.all([
      this.db.load.aggregate({
        where: {
          companyId,
          status: { not: LoadStatus.CANCELLED },
          createdAt: range,
        },
        _sum: { rate: true },
      }),
      this.db.expense.aggregate({
        where: expenseWhere,
        _sum: { amount: true },
      }),
      this.db.expense.aggregate({
        where: {
          ...expenseWhere,
          OR: [{ tripId: { not: null } }, { loadId: { not: null } }],
        },
        _sum: { amount: true },
      }),
      this.db.expense.aggregate({
        where: {
          ...expenseWhere,
          tripId: null,
          loadId: null,
          OR: [{ truckId: { not: null } }, { trailerId: { not: null } }],
        },
        _sum: { amount: true },
      }),
      this.db.expense.aggregate({
        where: {
          ...expenseWhere,
          tripId: null,
          loadId: null,
          truckId: null,
          trailerId: null,
        },
        _sum: { amount: true },
      }),
      this.db.expense.aggregate({
        where: {
          ...expenseWhere,
          OR: [
            { fuelTransaction_expense: { some: {} } },
            {
              category: {
                is: {
                  systemKey: {
                    in: [ExpenseCategoryKey.FUEL, ExpenseCategoryKey.DEF],
                  },
                },
              },
            },
          ],
        },
        _sum: { amount: true },
      }),
      this.db.settlementLineItem.aggregate({
        where: {
          companyId,
          earningId: null,
          type: {
            in: [
              SettlementLineType.LOAD_PAY,
              SettlementLineType.BONUS,
              SettlementLineType.OTHER,
            ],
          },
          settlement: {
            status: {
              in: [SettlementStatus.APPROVED, SettlementStatus.PAID],
            },
            periodEnd: range,
          },
        },
        _sum: { amount: true },
      }),
      this.db.perDiemEntry.aggregate({
        where: {
          companyId,
          status: { in: [PerDiemStatus.APPROVED, PerDiemStatus.SETTLED] },
          date: range,
        },
        _sum: { amount: true },
      }),
      this.db.driverEarning.aggregate({
        where: { companyId, tripId: null, earnedAt: range },
        _sum: { amount: true },
      }),
    ]);

    // Keep existing trip formulas (including mileage and pay warning rules).
    // Financial relations are only fetched for one batch at a time.
    let tripBasePay = decimal(0);
    let driverPayEstimated = false;
    let driverPayNeedsConfirmation = false;
    const mileageSummaries: Awaited<ReturnType<ProfitabilityService['trips']>> =
      [];

    for await (const batch of this.tripSummaryBatches(a, period)) {
      for (const trip of batch) {
        tripBasePay = tripBasePay.plus(trip.driverCost.minus(trip.perDiemCost));
        driverPayEstimated ||= trip.driverPayEstimated;
        driverPayNeedsConfirmation ||= trip.driverPayNeedsConfirmation;
        // fleetMiles() needs trip data; retain only summaries, not DB relations.
        mileageSummaries.push(trip);
      }
    }

    const revenue = decimal(loadTotals._sum.rate ?? 0);
    const expenseTotal = decimal(expenseTotals._sum.amount ?? 0);
    const additionalPay = decimal(extraPayTotals._sum.amount ?? 0).plus(
      periodPayTotals._sum.amount ?? 0,
    );

    // Only approved/settled per diems are counted. Trip earnings exclude
    // per diems here to avoid counting them twice.
    const driverCost = tripBasePay
      .plus(additionalPay)
      .plus(perDiemTotals._sum.amount ?? 0);
    const costs = expenseTotal.plus(driverCost);
    const totalMiles = fleetMiles(mileageSummaries);
    const operatingResult = revenue.minus(costs);

    return {
      revenue,
      expenses: expenseTotal,
      driverCost,
      costs,
      operatingResult,
      directTripCosts: decimal(directTripTotals._sum.amount ?? 0),
      fuel: decimal(fuelTotals._sum.amount ?? 0),
      fleetAssetCosts: decimal(assetTotals._sum.amount ?? 0),
      businessOverheadCosts: decimal(overheadTotals._sum.amount ?? 0),
      totalMiles,
      ...fleetDeadheadSummary(mileageSummaries),
      costPerMile: totalMiles.gt(0) ? ratio(costs, totalMiles) : null,
      marginPerMile: totalMiles.gt(0)
        ? ratio(operatingResult, totalMiles)
        : null,
      driverPayEstimated,
      driverPayNeedsConfirmation,
      scope:
        'Load revenue by creation date, ledger expenses and per diem by expense date, trip pay and mileage by trip start date. Fuel is included in ledger expenses.',
    };
  }

  private isFuel(expense: {
    category: { systemKey: string | null };
    fuelTransaction_expense: unknown[];
  }) {
    return (
      expense.fuelTransaction_expense.length > 0 ||
      expense.category.systemKey === ExpenseCategoryKey.FUEL ||
      expense.category.systemKey === ExpenseCategoryKey.DEF
    );
  }
}
