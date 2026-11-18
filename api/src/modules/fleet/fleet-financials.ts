import {
  calculateTripMiles,
  fleetMiles,
} from '../../common/domain/trip-mileage.js';
import { isOneOf } from '../../common/domain/enum-values.js';
import { decimal, sum } from '../../common/domain/money.js';
import { dateRange } from '../../common/dto/query.dto.js';
import { ListQuery } from '../../common/query/list-query.dto.js';
import type { RecordRow } from '../../common/query/read-model.js';
import type { PrismaService } from '../../database/prisma.service.js';
import type { Actor } from '../auth/actor.js';
import type { ProfitabilityService } from '../profitability/profitability.service.js';
import { SettlementStatus } from '../settlements/settlements.enums.js';
import { TripLoadStatus, TripStatus } from '../trips/trips.enums.js';
export async function fleetFinancials(
  db: PrismaService,
  profits: ProfitabilityService,
  a: Actor,
  name: 'trucks' | 'trailers' | 'drivers',
  rows: RecordRow[],
  period = new ListQuery(),
) {
  const result: Record<string, unknown> = {};
  const field =
    name === 'trucks'
      ? 'truckId'
      : name === 'trailers'
        ? 'trailerId'
        : 'driverId';
  const ids = rows.map((r) => r.id);
  const trips = await db.trip.findMany({
    where: { companyId: a.companyId, [field]: { in: ids } },
    select: {
      id: true,
      truckId: true,
      trailerId: true,
      driverId: true,
      startDate: true,
      endDate: true,
      tripNumber: true,
      status: true,
      startOdometer: true,
      endOdometer: true,
    },
  });
  const summaries = await profits.trips(
    a,
    trips.map((t) => t.id),
    period,
  );
  const diesel = await db.fuelTransaction.findMany({
    where: {
      companyId: a.companyId,
      tripId: {
        in: summaries
          .filter((t) => t.actualMiles !== null)
          .map((t) => t.tripId),
      },
      fuelType: 'DIESEL',
      deletedAt: null,
    },
    select: { tripId: true, gallons: true },
  });
  const overhead = await db.expense.findMany({
    where: {
      companyId: a.companyId,
      [field]: { in: ids },
      tripId: null,
      loadId: null,
      date: dateRange(period),
    },
    select: {
      amount: true,
      truckId: true,
      trailerId: true,
      driverId: true,
    },
  });
  const periodEarnings =
    name === 'drivers'
      ? await db.driverEarning.findMany({
          where: {
            companyId: a.companyId,
            driverId: { in: ids },
            tripId: null,
            earnedAt: dateRange(period),
          },
        })
      : [];
  for (const row of rows) {
    const tripIds = new Set(
      trips.filter((t) => t[field] === row.id).map((t) => t.id),
    );
    const values = summaries.filter((v) => tripIds.has(v.tripId));
    const sumKey = (
      key: 'revenue' | 'expenses' | 'driverCost' | 'totalMiles' | 'margin',
    ) => sum(values.map((v) => v[key] ?? 0));
    const extra = sum(
      overhead.filter((e) => e[field] === row.id).map((e) => e.amount),
    );
    const measured = values.filter((v) => v.actualMiles !== null);
    const dieselGallons = sum(
      diesel
        .filter((f) => measured.some((t) => t.tripId === f.tripId))
        .map((f) => f.gallons),
    );
    const mpgMiles = fleetMiles(measured);
    const last = trips.reduce<(typeof trips)[number] | undefined>(
      (latest, trip) => {
        if (trip[field] !== row.id || trip.status !== TripStatus.COMPLETED)
          return latest;
        return !latest ||
          (trip.endDate?.getTime() ?? 0) > (latest.endDate?.getTime() ?? 0)
          ? trip
          : latest;
      },
      undefined,
    );
    result[name.slice(0, -1) + ':' + row.id] = {
      dieselGallons,
      mpgMiles,
      averageMpg:
        mpgMiles.gt(0) && dieselGallons.gt(0)
          ? mpgMiles.div(dieselGallons).toDecimalPlaces(2)
          : null,
      lastCompletedTrip: last
        ? {
            id: last.id,
            tripNumber: last.tripNumber,
            actualMiles: calculateTripMiles(last),
          }
        : null,
      trips: values.length,
      revenue: sumKey('revenue'),
      expenses: sumKey('expenses').plus(extra),
      driverCost: sumKey('driverCost').plus(
        sum(
          periodEarnings
            .filter((e) => e.driverId === row.id)
            .map((e) => e.amount),
        ),
      ),
      margin: sumKey('margin')
        .minus(extra)
        .minus(
          sum(
            periodEarnings
              .filter((e) => e.driverId === row.id)
              .map((e) => e.amount),
          ),
        ),
      totalMiles: fleetMiles(values),
    };
  }
  if (name === 'drivers') {
    const now = new Date(),
      month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const [settlements, tripCounts, loadCounts] = await Promise.all([
      db.driverSettlement.findMany({
        where: {
          companyId: a.companyId,
          driverId: { in: ids },
        },
        orderBy: { createdAt: 'desc' },
      }),
      db.trip.groupBy({
        by: ['driverId'],
        where: {
          companyId: a.companyId,
          driverId: { in: ids },
          startDate: { gte: month },
        },
        _count: true,
      }),
      db.tripLoad.findMany({
        where: {
          companyId: a.companyId,
          status: { not: TripLoadStatus.REMOVED },
          trip: { driverId: { in: ids }, startDate: { gte: month } },
        },
        select: { trip: { select: { driverId: true } } },
      }),
    ]);
    for (const row of rows) {
      const monthPay = settlements.filter(
          (s) => s.driverId === row.id && s.periodStart >= month,
        ),
        open = settlements.find(
          (s) =>
            s.driverId === row.id &&
            isOneOf(s.status, [
              SettlementStatus.DRAFT,
              SettlementStatus.APPROVED,
            ]),
        );
      result['driver-stats:' + row.id] = {
        trips: tripCounts.find((t) => t.driverId === row.id)?._count ?? 0,
        loads: loadCounts.filter((l) => l.trip.driverId === row.id).length,
        miles: sum(
          summaries
            .filter((summary) =>
              trips.some(
                (t) =>
                  t.id === summary.tripId &&
                  t.driverId === row.id &&
                  t.startDate &&
                  t.startDate >= month,
              ),
            )
            .map((summary) => summary.totalMiles ?? 0),
        ),
        grossPay: sum(monthPay.map((s) => s.grossPay)),
        reimbursements: sum(monthPay.map((s) => s.reimbursements)),
        deductions: sum(monthPay.map((s) => s.deductions)),
        perDiem: sum(monthPay.map((s) => s.perDiem)),
      };
      result['driver-period:' + row.id] = {
        loadPay: open?.grossPay ?? decimal(0),
        reimbursements: open?.reimbursements ?? decimal(0),
        deductions: open?.deductions ?? decimal(0),
        perDiem: open?.perDiem ?? decimal(0),
        bonuses: open?.bonuses ?? decimal(0),
        estimatedNet: open?.netPay ?? decimal(0),
      };
    }
  }

  return result;
}
