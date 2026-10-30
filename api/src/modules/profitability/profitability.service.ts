import { Inject, Injectable } from '@nestjs/common';
import { found } from '../../common/domain/domain-error.js';
import { driverPay } from '../../common/domain/finance.js';
import { decimal, ratio, sum } from '../../common/domain/money.js';
import {
  calculateTripMiles,
  fleetMiles,
} from '../../common/domain/trip-mileage.js';
import { PayMethod } from '../fleet/fleet.enums.js';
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
import { TripLoadStatus, TripStatus } from '../trips/trips.enums.js';

@Injectable()
export class ProfitabilityService {
  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}

  async trip(a: Actor, id: string) {
    return found((await this.trips(a, [id]))[0], 'Trip');
  }

  async trips(a: Actor, tripIds?: string[], period = new ListQuery()) {
    const trips = await this.db.trip.findMany({
      where: {
        companyId: a.companyId,
        deletedAt: null,
        ...(tripIds ? { id: { in: tripIds } } : {}),
        startDate: dateRange(period),
      },
      include: {
        driver: true,
        tripLoad_trip: {
          where: {
            status: { not: TripLoadStatus.REMOVED },
            load: { status: { not: LoadStatus.CANCELLED }, deletedAt: null },
          },
          include: { load: true },
        },
      },
    });
    const ids = trips.map((t) => t.id);
    const loadIds = trips.flatMap((t) => t.tripLoad_trip.map((l) => l.loadId));
    const [expenses, pay, perDiems] = await Promise.all([
      this.db.expense.findMany({
        where: {
          voidedAt: null,
          companyId: a.companyId,
          deletedAt: null,
          tripId: { in: ids },
        },
        include: {
          category: true,
          fuelTransaction_expense: { select: { id: true } },
        },
      }),
      this.db.settlementLineItem.findMany({
        where: {
          companyId: a.companyId,
          loadId: { in: loadIds },
          type: SettlementLineType.LOAD_PAY,
          settlement: {
            status: { in: [SettlementStatus.APPROVED, SettlementStatus.PAID] },
          },
        },
      }),
      this.db.perDiemEntry.findMany({
        where: {
          deletedAt: null,
          companyId: a.companyId,
          tripId: { in: ids },
          status: { in: [PerDiemStatus.APPROVED, PerDiemStatus.SETTLED] },
        },
      }),
    ]);
    return trips.map((trip) => {
      const loads = trip.tripLoad_trip.map((l) => l.load);
      const tripExpenses = expenses.filter((e) => e.tripId === trip.id);
      const confirmedPay = pay.filter((p) =>
        loads.some((l) => l.id === p.loadId),
      );
      const actualMiles = calculateTripMiles(trip);
      // Cancellation releases uncompleted loads; completed/billed deliveries keep earned revenue.
      const revenue = sum(loads.map((l) => l.rate));
      const expenseTotal = sum(tripExpenses.map((e) => e.amount));
      const fuel = sum(
        tripExpenses.filter((e) => this.isFuel(e)).map((e) => e.amount),
      );
      const estimate =
        trip.status === TripStatus.CANCELLED
          ? null
          : trip.driver.defaultPayMethod === PayMethod.PER_MILE &&
              actualMiles === null
            ? null
            : driverPay(
                trip.driver.defaultPayMethod,
                trip.driver.defaultPayRate,
                actualMiles ?? 0,
                revenue,
              );
      // Existing settlement lines are summed at trip level. Never distribute costs to loads.
      // A partial settlement is reported as confirmed pay with a warning, without inventing the remainder.
      const basePay = confirmedPay.length
        ? sum(confirmedPay.map((p) => p.amount))
        : (estimate ?? decimal(0));
      const perDiemCost = sum(
        perDiems.filter((p) => p.tripId === trip.id).map((p) => p.amount),
      );
      const driverCost = basePay.plus(perDiemCost);
      const costs = expenseTotal.plus(driverCost);
      const margin = revenue.minus(costs);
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
        actualMiles,
        totalMiles: actualMiles,
        revenuePerMile: actualMiles?.gt(0) ? ratio(revenue, actualMiles) : null,
        costPerMile: actualMiles?.gt(0) ? ratio(costs, actualMiles) : null,
        marginPerMile: actualMiles?.gt(0) ? ratio(margin, actualMiles) : null,
        driverPayEstimated:
          !confirmedPay.length &&
          estimate !== null &&
          trip.status !== TripStatus.CANCELLED,
        driverPayNeedsConfirmation: confirmedPay.length
          ? loads.some((l) => !confirmedPay.some((p) => p.loadId === l.id))
          : estimate === null,
      };
    });
  }

  async truck(a: Actor, id: string, period = new ListQuery()) {
    found(
      await this.db.truck.findFirst({ where: { companyId: a.companyId, id } }),
      'Truck',
    );
    const trips = await this.db.trip.findMany({
      where: { deletedAt: null, companyId: a.companyId, truckId: id },
      select: { id: true },
    });
    const [results, assetExpenses] = await Promise.all([
      this.trips(
        a,
        trips.map((t) => t.id),
        period,
      ),
      this.db.expense.findMany({
        where: {
          voidedAt: null,
          companyId: a.companyId,
          truckId: id,
          tripId: null,
          deletedAt: null,
          date: dateRange(period),
        },
      }),
    ]);
    const revenue = sum(results.map((r) => r.revenue));
    const assetCosts = sum(assetExpenses.map((e) => e.amount));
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
      }),
      'Customer',
    );
    const loads = await this.db.load.findMany({
      where: {
        companyId: a.companyId,
        customerId: id,
        deletedAt: null,
        status: { not: LoadStatus.CANCELLED },
        createdAt: dateRange(period),
      },
    });
    const revenue = sum(loads.map((l) => l.rate));
    const totalMiles = sum(loads.map((l) => l.estimatedRouteMiles ?? 0));
    return {
      customerId: id,
      revenue,
      loads: loads.length,
      averageRate: loads.length ? revenue.div(loads.length) : decimal(0),
      totalMiles,
      revenuePerMile: ratio(revenue, totalMiles),
    };
  }

  async overview(a: Actor, period = new ListQuery()) {
    const [loads, expenses, trips, extraPay, perDiems, activeAssignments] =
      await Promise.all([
        this.db.load.findMany({
          where: {
            companyId: a.companyId,
            deletedAt: null,
            status: { not: LoadStatus.CANCELLED },
            createdAt: dateRange(period),
          },
        }),
        this.db.expense.findMany({
          where: {
            voidedAt: null,
            companyId: a.companyId,
            deletedAt: null,
            date: dateRange(period),
          },
          include: {
            category: true,
            fuelTransaction_expense: { select: { id: true } },
          },
        }),
        this.trips(a, undefined, period),
        this.db.settlementLineItem.findMany({
          where: {
            companyId: a.companyId,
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
              periodEnd: dateRange(period),
            },
          },
        }),
        this.db.perDiemEntry.findMany({
          where: {
            deletedAt: null,
            companyId: a.companyId,
            status: { in: [PerDiemStatus.APPROVED, PerDiemStatus.SETTLED] },
            date: dateRange(period),
          },
        }),
        this.db.tripLoad.findMany({
          where: {
            companyId: a.companyId,
            status: { not: TripLoadStatus.REMOVED },
            load: { status: { not: LoadStatus.CANCELLED }, deletedAt: null },
          },
          select: { loadId: true, tripId: true },
        }),
      ]);
    const includedTrips = new Set(trips.map((t) => t.tripId));
    const includedLoads = new Set(
      activeAssignments
        .filter((l) => includedTrips.has(l.tripId))
        .map((l) => l.loadId),
    );
    const additionalPay = sum(
      extraPay
        .filter(
          (p) =>
            p.type !== SettlementLineType.LOAD_PAY ||
            !p.loadId ||
            !includedLoads.has(p.loadId),
        )
        .map((p) => p.amount),
    );
    // Reimbursement/deduction settlement lines are adjustments to expenses, not new costs.
    // Per diem entries supply the cost; their settlement lines are deliberately excluded.
    const driverCost = sum(trips.map((t) => t.driverCost.minus(t.perDiemCost)))
      .plus(additionalPay)
      .plus(sum(perDiems.map((p) => p.amount)));
    const revenue = sum(loads.map((l) => l.rate));
    const expenseTotal = sum(expenses.map((e) => e.amount));
    const costs = expenseTotal.plus(driverCost);
    const totalMiles = fleetMiles(trips);
    const operatingResult = revenue.minus(costs);
    return {
      revenue,
      expenses: expenseTotal,
      driverCost,
      costs,
      operatingResult,
      directTripCosts: sum(
        expenses.filter((e) => e.tripId).map((e) => e.amount),
      ),
      fuel: sum(expenses.filter((e) => this.isFuel(e)).map((e) => e.amount)),
      fleetAssetCosts: sum(
        expenses
          .filter((e) => !e.tripId && (e.truckId || e.trailerId))
          .map((e) => e.amount),
      ),
      businessOverheadCosts: sum(
        expenses
          .filter((e) => !e.tripId && !e.truckId && !e.trailerId)
          .map((e) => e.amount),
      ),
      totalMiles,
      costPerMile: totalMiles.gt(0) ? ratio(costs, totalMiles) : null,
      marginPerMile: totalMiles.gt(0)
        ? ratio(operatingResult, totalMiles)
        : null,
      driverPayEstimated: trips.some((t) => t.driverPayEstimated),
      driverPayNeedsConfirmation: trips.some(
        (t) => t.driverPayNeedsConfirmation,
      ),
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
