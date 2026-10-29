import { Inject, Injectable } from '@nestjs/common';
import { found, invariant } from '../../common/domain/domain-error.js';
import { isOneOf } from '../../common/domain/enum-values.js';
import { decimal, sum } from '../../common/domain/money.js';
import { calculateTripMiles } from '../../common/domain/trip-mileage.js';
import { ListQuery } from '../../common/query/list-query.dto.js';
import {
  readDetail,
  readPage,
  type RecordRow,
} from '../../common/query/read-model.js';
import { AuditService } from '../../database/audit.service.js';
import {
  PrismaService,
  type Transaction,
} from '../../database/prisma.service.js';
import { validateReferences } from '../../database/references.js';
import { SequenceService } from '../../database/sequence.service.js';
import type { Actor } from '../auth/actor.js';
import { AssetStatus, DriverStatus } from '../fleet/fleet.enums.js';
import { LoadStatus } from '../loads/loads.enums.js';
import { PerDiemSuggestionService } from '../per-diems/per-diem-suggestion.service.js';
import { ProfitabilityService } from '../profitability/profitability.service.js';
import {
  CompleteTripDto,
  CreateTripDto,
  StartTripDto,
  TripOdometersDto,
  UpdateTripDto,
} from './trips.dto.js';
import {
  activeTripStatuses as activeTrips,
  TripLoadStatus,
  TripStatus,
} from './trips.enums.js';
import { tripReadOptions, tripWhere } from './trips.read-model.js';

@Injectable()
export class TripsService {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(SequenceService) private readonly numbers: SequenceService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(PerDiemSuggestionService)
    private readonly perDiems: PerDiemSuggestionService,
    @Inject(ProfitabilityService)
    private readonly profits: ProfitabilityService,
  ) {}
  list(a: Actor, q: ListQuery) {
    return readPage(this.db.trip, tripWhere(a, q), q, {
      ...tripReadOptions,
      financials: (rows: RecordRow[]) => this.financials(a, rows),
    });
  }
  async get(a: Actor, id: string) {
    return (await this.detail(a, id)).data;
  }
  create(a: Actor, input: CreateTripDto) {
    return this.db.transaction((tx) => this.createInTransaction(tx, a, input));
  }
  async createInTransaction(tx: Transaction, a: Actor, input: CreateTripDto) {
    await this.validateAssets(tx, a.companyId, input);
    if (input.startDate !== undefined)
      this.validateDate(input.startDate, 'Start');
    const trip = await tx.trip.create({
      data: {
        truckId: input.truckId,
        driverId: input.driverId,
        trailerId: input.trailerId,
        startDate: input.startDate,
        notes: input.notes,
        companyId: a.companyId,
        tripNumber: await this.numbers.next(tx, a.companyId, 'trip'),
      },
    });
    await this.audit.write(tx, a, 'Trip', trip.id, 'CREATE');
    return trip;
  }
  private async validateAssets(
    tx: Transaction,
    companyId: string,
    input: { truckId: string; driverId: string; trailerId?: string | null },
    exceptId?: string,
  ) {
    await validateReferences(tx, companyId, {
      ...input,
      trailerId: input.trailerId ?? undefined,
    });
    const truck = found(
      await tx.truck.findFirst({ where: { id: input.truckId, companyId } }),
      'Truck',
    );
    const driver = found(
      await tx.driver.findFirst({ where: { id: input.driverId, companyId } }),
      'Driver',
    );
    invariant(
      truck.status === AssetStatus.AVAILABLE &&
        driver.status === DriverStatus.ACTIVE,
      'ASSET_UNAVAILABLE',
      'Truck must be available and driver active.',
    );
    if (input.trailerId) {
      const trailer = found(
        await tx.trailer.findFirst({
          where: { id: input.trailerId, companyId },
        }),
        'Trailer',
      );
      invariant(
        trailer.status === AssetStatus.AVAILABLE,
        'ASSET_UNAVAILABLE',
        'Trailer is unavailable.',
      );
    }
    const busy = await tx.trip.findFirst({
      where: {
        companyId,
        id: exceptId ? { not: exceptId } : undefined,
        status: { in: [...activeTrips] },
        OR: [
          { truckId: input.truckId },
          { driverId: input.driverId },
          ...(input.trailerId ? [{ trailerId: input.trailerId }] : []),
        ],
      },
    });
    invariant(
      !busy,
      'ASSET_UNAVAILABLE',
      'A selected asset already has an active trip.',
    );
  }

  startTrip(a: Actor, id: string, input: StartTripDto) {
    return this.db.transaction(async (tx) => {
      const trip = found(
        await tx.trip.findFirst({ where: { companyId: a.companyId, id } }),
        'Trip',
      );
      invariant(
        isOneOf(trip.status, [TripStatus.PLANNED, TripStatus.DISPATCHED]),
        'INVALID_STATE',
        'Only planned or dispatched trips can be started.',
      );
      await this.validateAssets(tx, a.companyId, trip, id);
      const truck = found(
        await tx.truck.findFirst({
          where: { companyId: a.companyId, id: trip.truckId },
        }),
        'Truck',
      );
      const startOdometer = this.validateOdometer(
        input.startOdometer === undefined
          ? truck.currentOdometer
          : input.startOdometer,
        'Start',
      );
      invariant(
        truck.currentOdometer === null ||
          startOdometer.gte(truck.currentOdometer),
        'INVALID_START_ODOMETER',
        'Start odometer cannot be lower than the truck current odometer.',
        422,
      );
      const startDate =
        input.startDate === undefined ? new Date() : input.startDate;
      this.validateDate(startDate, 'Start');
      const previous = await tx.trip.findFirst({
        where: {
          companyId: a.companyId,
          truckId: trip.truckId,
          status: TripStatus.COMPLETED,
          endDate: { gt: startDate },
        },
      });
      invariant(
        !previous,
        'TRIP_OVERLAP',
        'Start date overlaps a later completed trip for this truck.',
        422,
      );
      const updated = await tx.trip.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: {
          startDate,
          startOdometer,
          endDate: null,
          endOdometer: null,
          status: TripStatus.IN_PROGRESS,
        },
      });
      await this.advanceOdometer(tx, a, trip.truckId, startOdometer);
      await tx.tripLoad.updateMany({
        where: {
          companyId: a.companyId,
          tripId: id,
          status: { in: [TripLoadStatus.ASSIGNED, TripLoadStatus.DISPATCHED] },
        },
        data: { status: TripLoadStatus.IN_PROGRESS },
      });
      await tx.load.updateMany({
        where: {
          companyId: a.companyId,
          tripLoad_load: {
            some: { tripId: id, status: TripLoadStatus.IN_PROGRESS },
          },
          status: { in: [LoadStatus.DISPATCHED, LoadStatus.PICKED_UP] },
        },
        data: { status: LoadStatus.IN_TRANSIT },
      });
      await this.audit.write(tx, a, 'Trip', id, 'TRIP_STARTED', {
        newValue: {
          startDate: startDate.toISOString(),
          startOdometer: startOdometer.toString(),
        },
      });
      await this.audit.write(tx, a, 'Trip', id, 'START_ODOMETER_CHANGED', {
        oldValue: { startOdometer: trip.startOdometer?.toString() ?? null },
        newValue: { startOdometer: startOdometer.toString() },
      });
      return updated;
    });
  }
  completeTrip(a: Actor, id: string, input: CompleteTripDto) {
    return this.db.transaction(async (tx) => {
      const trip = found(
        await tx.trip.findFirst({ where: { companyId: a.companyId, id } }),
        'Trip',
      );
      invariant(
        trip.status === TripStatus.IN_PROGRESS,
        'INVALID_STATE',
        'Start the trip before completing it.',
      );
      const start = this.validateOdometer(trip.startOdometer, 'Start');
      const end = this.validateOdometer(input.endOdometer, 'End');
      this.validateEnd(start, end, trip.startDate, input.endDate);
      await this.validateOverlap(
        tx,
        a,
        trip.truckId,
        id,
        trip.startDate!,
        input.endDate,
        start,
        end,
      );
      const updated = await tx.trip.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: {
          endDate: input.endDate,
          endOdometer: end,
          status: TripStatus.COMPLETED,
        },
      });
      await this.advanceOdometer(tx, a, trip.truckId, end);
      await tx.tripLoad.updateMany({
        where: {
          companyId: a.companyId,
          tripId: id,
          status: { not: TripLoadStatus.REMOVED },
        },
        data: { status: TripLoadStatus.COMPLETED },
      });
      await tx.load.updateMany({
        where: {
          companyId: a.companyId,
          tripLoad_load: {
            some: { tripId: id, status: TripLoadStatus.COMPLETED },
          },
          status: {
            in: [
              LoadStatus.DISPATCHED,
              LoadStatus.PICKED_UP,
              LoadStatus.IN_TRANSIT,
            ],
          },
        },
        data: { status: LoadStatus.DELIVERED },
      });
      await this.perDiems.generateInTransaction(tx, a, id, { automatic: true });
      await this.audit.write(tx, a, 'Trip', id, 'TRIP_COMPLETED', {
        newValue: {
          endDate: input.endDate.toISOString(),
          endOdometer: end.toString(),
        },
      });
      await this.audit.write(tx, a, 'Trip', id, 'END_ODOMETER_CHANGED', {
        oldValue: { endOdometer: trip.endOdometer?.toString() ?? null },
        newValue: { endOdometer: end.toString() },
      });
      return { ...updated, actualMiles: calculateTripMiles(updated) };
    });
  }
  update(a: Actor, id: string, input: UpdateTripDto) {
    return this.db.transaction(async (tx) => {
      const old = found(
        await tx.trip.findFirst({ where: { companyId: a.companyId, id } }),
        'Trip',
      );
      invariant(
        activeTrips.includes(old.status),
        'INVALID_STATE',
        'Closed trips are immutable.',
      );
      invariant(
        !input.status ||
          isOneOf(input.status, [
            TripStatus.PLANNED,
            TripStatus.DISPATCHED,
            TripStatus.CANCELLED,
          ]),
        'TRIP_WORKFLOW_REQUIRED',
        'Use Start Trip or Complete Trip to record dates and odometers.',
        422,
      );
      if (input.status && input.status !== old.status) {
        invariant(
          isOneOf(old.status, [TripStatus.PLANNED, TripStatus.DISPATCHED]) &&
            input.status !== TripStatus.PLANNED,
          'INVALID_STATE',
          `Cannot change trip from ${old.status} to ${input.status}.`,
        );
        if (input.status === TripStatus.CANCELLED)
          invariant(
            !(await tx.tripLoad.count({
              where: {
                companyId: a.companyId,
                tripId: id,
                status: { not: TripLoadStatus.REMOVED },
              },
            })),
            'INVALID_STATE',
            'Remove assigned loads before cancelling a trip.',
          );
      }
      if (
        ['truckId', 'driverId', 'trailerId', 'startDate'].some(
          (key) => input[key as keyof UpdateTripDto] !== undefined,
        )
      )
        invariant(
          isOneOf(old.status, [TripStatus.PLANNED, TripStatus.DISPATCHED]),
          'INVALID_STATE',
          'Assignments and planned dates can only be edited before starting.',
        );
      if (input.truckId || input.driverId || input.trailerId)
        await this.validateAssets(
          tx,
          a.companyId,
          {
            truckId: input.truckId ?? old.truckId,
            driverId: input.driverId ?? old.driverId,
            trailerId: input.trailerId ?? old.trailerId,
          },
          id,
        );
      if (input.startDate !== undefined)
        this.validateDate(input.startDate, 'Start');
      const updated = await tx.trip.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: {
          truckId: input.truckId,
          driverId: input.driverId,
          trailerId: input.trailerId,
          startDate: input.startDate,
          notes: input.notes,
          status: input.status,
        },
      });
      await this.audit.write(tx, a, 'Trip', id, 'UPDATE', {
        oldValue: { status: old.status },
        newValue: { status: updated.status },
      });
      return updated;
    });
  }
  updateActualDates(
    a: Actor,
    id: string,
    input: { actualStartDate: Date; actualEndDate: Date },
  ) {
    return this.db.transaction(async (tx) => {
      const old = found(
        await tx.trip.findFirst({ where: { companyId: a.companyId, id } }),
        'Trip',
      );
      invariant(
        old.status === TripStatus.COMPLETED,
        'INVALID_STATE',
        'Correct actual dates on completed trips.',
      );
      this.validateDate(input.actualStartDate, 'Start');
      this.validateDate(input.actualEndDate, 'End');
      invariant(
        input.actualEndDate >= input.actualStartDate,
        'INVALID_END_DATE',
        'End date cannot be before the trip start date.',
        422,
      );
      await this.validateOverlap(
        tx,
        a,
        old.truckId,
        id,
        input.actualStartDate,
        input.actualEndDate,
      );
      const row = await tx.trip.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: {
          startDate: input.actualStartDate,
          endDate: input.actualEndDate,
        },
      });
      await this.audit.write(tx, a, 'Trip', id, 'ACTUAL_DATES_CORRECTED', {
        oldValue: {
          startDate: old.startDate?.toISOString(),
          endDate: old.endDate?.toISOString(),
        },
        newValue: {
          startDate: row.startDate!.toISOString(),
          endDate: row.endDate!.toISOString(),
        },
      });
      await this.perDiems.generateInTransaction(tx, a, id, {
        automatic: true,
        regenerate: true,
      });
      return row;
    });
  }
  correctOdometers(a: Actor, id: string, input: TripOdometersDto) {
    return this.db.transaction(async (tx) => {
      const old = found(
        await tx.trip.findFirst({ where: { companyId: a.companyId, id } }),
        'Trip',
      );
      invariant(
        isOneOf(old.status, [TripStatus.IN_PROGRESS, TripStatus.COMPLETED]),
        'INVALID_STATE',
        'Correct odometers after starting the trip.',
      );
      if (old.status === TripStatus.IN_PROGRESS) {
        invariant(
          input.endOdometer === undefined,
          'TRIP_WORKFLOW_REQUIRED',
          'Record the end odometer through Complete Trip.',
          422,
        );
        const start = this.validateOdometer(input.startOdometer, 'Start');
        const row = await tx.trip.update({
          where: { companyId_id: { companyId: a.companyId, id } },
          data: { startOdometer: start },
        });
        await this.advanceOdometer(tx, a, old.truckId, start);
        await this.audit.write(tx, a, 'Trip', id, 'START_ODOMETER_CHANGED', {
          oldValue: { startOdometer: old.startOdometer?.toString() ?? null },
          newValue: { startOdometer: start.toString() },
        });
        return row;
      }
      const start = this.validateOdometer(input.startOdometer, 'Start'),
        end = this.validateOdometer(input.endOdometer, 'End');
      this.validateEnd(start, end, old.startDate, old.endDate);
      await this.validateOverlap(
        tx,
        a,
        old.truckId,
        id,
        old.startDate!,
        old.endDate!,
        start,
        end,
      );
      const row = await tx.trip.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: { startOdometer: start, endOdometer: end },
      });
      // A historical correction never lowers the live truck reading.
      await this.advanceOdometer(tx, a, old.truckId, end);
      for (const [key, action] of [
        ['startOdometer', 'START_ODOMETER_CHANGED'],
        ['endOdometer', 'END_ODOMETER_CHANGED'],
      ] as const)
        if (old[key]?.toString() !== row[key]?.toString())
          await this.audit.write(tx, a, 'Trip', id, action, {
            oldValue: { [key]: old[key]?.toString() ?? null },
            newValue: { [key]: row[key]!.toString() },
          });
      return { ...row, actualMiles: calculateTripMiles(row) };
    });
  }
  deliverLoad(a: Actor, tripId: string, loadId: string) {
    return this.db.transaction(async (tx) => {
      const link = found(
        await tx.tripLoad.findFirst({
          where: {
            companyId: a.companyId,
            tripId,
            loadId,
            status: TripLoadStatus.IN_PROGRESS,
          },
          include: { trip: true },
        }),
        'In-progress trip load',
      );
      invariant(
        link.trip.status === TripStatus.IN_PROGRESS,
        'INVALID_STATE',
        'Start the trip before confirming delivery.',
      );
      await tx.tripLoad.update({
        where: { companyId_id: { companyId: a.companyId, id: link.id } },
        data: { status: TripLoadStatus.COMPLETED },
      });
      const load = await tx.load.update({
        where: { companyId_id: { companyId: a.companyId, id: loadId } },
        data: { status: LoadStatus.DELIVERED },
      });
      await this.audit.write(tx, a, 'Load', loadId, 'DELIVER', {
        newValue: { tripId },
      });
      return load;
    });
  }
  private validateDate(date: Date | null | undefined, label: string) {
    invariant(
      date instanceof Date && Number.isFinite(date.getTime()),
      'INVALID_TRIP_DATE',
      `${label} date is required and must be valid.`,
      422,
    );
  }
  private validateOdometer(
    value: string | ReturnType<typeof decimal> | null | undefined,
    label: string,
  ) {
    invariant(
      value != null &&
        /^(0|[1-9][0-9]{0,11})(\.[0-9]{1,2})?$/.test(value.toString()),
      `INVALID_${label.toUpperCase()}_ODOMETER`,
      `${label} odometer is required and must be a nonnegative number with at most two decimal places.`,
      422,
    );
    return decimal(value);
  }
  private validateEnd(
    start: ReturnType<typeof decimal>,
    end: ReturnType<typeof decimal>,
    startDate: Date | null,
    endDate: Date | null,
  ) {
    invariant(
      end.gte(start),
      'INVALID_END_ODOMETER',
      'End odometer cannot be lower than the trip start odometer.',
      422,
    );
    this.validateDate(startDate, 'Start');
    this.validateDate(endDate, 'End');
    invariant(
      endDate! >= startDate!,
      'INVALID_END_DATE',
      'End date cannot be before the trip start date.',
      422,
    );
  }
  private async advanceOdometer(
    tx: Transaction,
    a: Actor,
    truckId: string,
    odometer: ReturnType<typeof decimal>,
  ) {
    await tx.truck.updateMany({
      where: {
        companyId: a.companyId,
        id: truckId,
        OR: [{ currentOdometer: null }, { currentOdometer: { lt: odometer } }],
      },
      data: { currentOdometer: odometer },
    });
  }
  private async validateOverlap(
    tx: Transaction,
    a: Actor,
    truckId: string,
    id: string,
    startDate: Date,
    endDate: Date,
    start?: ReturnType<typeof decimal>,
    end?: ReturnType<typeof decimal>,
  ) {
    const overlap = await tx.trip.findFirst({
      where: {
        companyId: a.companyId,
        truckId,
        id: { not: id },
        status: TripStatus.COMPLETED,
        OR: [
          { startDate: { lt: endDate }, endDate: { gt: startDate } },
          ...(start && end
            ? [
                ...(end.gt(start)
                  ? [{ startOdometer: { lt: end }, endOdometer: { gt: start } }]
                  : []),
                { endDate: { lte: startDate }, endOdometer: { gt: start } },
                { startDate: { gte: endDate }, startOdometer: { lt: end } },
              ]
            : []),
        ],
      },
    });
    invariant(
      !overlap,
      'TRIP_OVERLAP',
      'Trip dates or odometers conflict with another completed trip for this truck.',
      422,
    );
  }
  private async financials(a: Actor, rows: RecordRow[]) {
    const result: Record<string, unknown> = {};

    const tripIds: string[] = rows.map((r) => r.id);
    for (const summary of await this.profits.trips(a, [...new Set(tripIds)])) {
      result['trip:' + summary.tripId] = summary;
    }

    return result;
  }

  detail(a: Actor, id: string) {
    return readDetail(
      this.db.trip,
      { ...tripWhere(a, new ListQuery()), id },
      {
        ...tripReadOptions,
        financials: (rows: RecordRow[]) => this.financials(a, rows),
      },
    );
  }

  async stats(a: Actor, q: ListQuery) {
    const where = tripWhere(a, q),
      delegate = this.db.trip;

    const rows = await delegate.findMany({
      where,
      select: { id: true, status: true },
    });
    const summaries = await this.profits.trips(
      a,
      rows.map((row) => row.id),
    );
    return {
      total: rows.length,
      active: rows.filter((r) =>
        isOneOf(r.status, [TripStatus.DISPATCHED, TripStatus.IN_PROGRESS]),
      ).length,
      miles: Number(sum(summaries.map((r) => r.totalMiles ?? 0))),
      margin: Number(sum(summaries.map((r) => r.margin))),
    };
  }
}
