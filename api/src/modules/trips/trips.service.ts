import { PerDiemSuggestionService } from '../per-diems/per-diem-suggestion.service.js';
import { Injectable, Inject } from '@nestjs/common';
import {
  PrismaService,
  type Transaction,
} from '../../database/prisma.service.js';
import { SequenceService } from '../../database/sequence.service.js';
import { AuditService } from '../../database/audit.service.js';
import { validateReferences } from '../../database/references.js';
import { TripRouteService } from './trip-route.service.js';
import { ExpenseAllocationService } from '../expenses/expense-allocation.service.js';
import { found, invariant } from '../../common/domain/domain-error.js';
import { decimal } from '../../common/domain/money.js';
import { tripMiles } from '../../common/domain/route.js';
import { paged, pageArgs, dateRange } from '../../common/dto/query.dto.js';
import type { Actor } from '../auth/actor.js';
import {
  CreateTripDto,
  UpdateTripDto,
  TripQuery,
  UpdateSegmentDto,
  CreateTripStopDto,
  UpdateTripStopDto,
} from './trips.dto.js';
export const activeTrips = ['PLANNED', 'DISPATCHED', 'IN_PROGRESS'] as const;
@Injectable()
export class TripsService {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(SequenceService) private readonly numbers: SequenceService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(TripRouteService) private readonly routes: TripRouteService,
    @Inject(ExpenseAllocationService)
    private readonly allocations: ExpenseAllocationService,
    @Inject(PerDiemSuggestionService) private readonly perDiems: PerDiemSuggestionService,
  ) {}
  async list(a: Actor, q: TripQuery) {
    const where = {
      companyId: a.companyId,
      status: q.status,
      truckId: q.truckId,
      driverId: q.driverId,
      startDate: dateRange(q),
      tripNumber: q.search
        ? { contains: q.search, mode: 'insensitive' as const }
        : undefined,
    };
    const [rows, total] = await Promise.all([
      this.db.trip.findMany({
        where,
        ...pageArgs(q),
        include: { truck: true, driver: true, trailer: true },
      }),
      this.db.trip.count({ where }),
    ]);
    return paged(rows, total, q);
  }
  async get(a: Actor, id: string) {
    const trip = found(
      await this.db.trip.findFirst({
        where: { companyId: a.companyId, id },
        include: {
          truck: true,
          driver: true,
          trailer: true,
          tripLoad_trip: {
            include: { load: true },
            orderBy: { sequence: 'asc' },
          },
          tripStop_trip: { orderBy: { plannedSequence: 'asc' } },
          tripSegment_trip: { include: { tripSegmentLoad_tripSegment: true } },
        },
      }),
      'Trip',
    );
    const { tripLoad_trip, tripStop_trip, tripSegment_trip, ...rest } = trip;
    const segments = tripSegment_trip.map((s) => {
      const { tripSegmentLoad_tripSegment, ...rest } = s;
      return {
        ...rest,
        loadIds: tripSegmentLoad_tripSegment.map((l) => l.loadId),
      };
    });
    return {
      ...rest,
      loads: tripLoad_trip,
      stops: tripStop_trip,
      segments,
      mileage: tripMiles(segments),
      missingMileageSegments: segments.filter(
        (s) => s.actualMiles === null && s.plannedMiles.eq(0),
      ).length,
    };
  }
  create(a: Actor, input: CreateTripDto) {
    return this.db.transaction((tx) => this.createInTransaction(tx, a, input));
  }
  async createInTransaction(tx: Transaction, a: Actor, input: CreateTripDto) {
    await this.validateAssets(tx, a.companyId, input);
    this.validateDates(input);
    const trip = await tx.trip.create({
      data: {
        ...input,
        companyId: a.companyId,
        tripNumber: await this.numbers.next(tx, a.companyId, 'trip'),
      },
    });
    await tx.tripStop.create({
      data: {
        companyId: a.companyId,
        tripId: trip.id,
        type: 'TRIP_START',
        location: input.startLocation,
        plannedSequence: 1,
      },
    });
    if (input.endLocation)
      await tx.tripStop.create({
        data: {
          companyId: a.companyId,
          tripId: trip.id,
          type: 'TRIP_END',
          location: input.endLocation,
          plannedSequence: 2,
        },
      });
    await this.routes.sync(tx, a.companyId, trip.id);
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
      truck.status === 'AVAILABLE' && driver.status === 'ACTIVE',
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
        trailer.status === 'AVAILABLE',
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
  updateActualDates(a: Actor, id: string, input: { actualStartDate: Date; actualEndDate: Date }) {
    return this.db.transaction(async (tx) => {
      const old = found(await tx.trip.findFirst({ where: { companyId: a.companyId, id } }), 'Trip');
      invariant(['IN_PROGRESS', 'COMPLETED'].includes(old.status), 'INVALID_STATE', 'Record actual dates for an in-progress or completed trip.');
      invariant(input.actualEndDate >= input.actualStartDate, 'INVALID_ACTUAL_DATES', 'Actual end must follow actual start.', 422);
      const row = await tx.trip.update({ where: { companyId_id: { companyId: a.companyId, id } }, data: input });
      await this.audit.write(tx, a, 'Trip', id, 'ACTUAL_DATES_CORRECTED', { oldValue: { actualStartDate: old.actualStartDate?.toISOString(), actualEndDate: old.actualEndDate?.toISOString() }, newValue: { actualStartDate: input.actualStartDate.toISOString(), actualEndDate: input.actualEndDate.toISOString() } });
      await this.perDiems.generateInTransaction(tx, a, id, { automatic: true, regenerate: true });
      return row;
    });
  }
  update(a: Actor, id: string, input: UpdateTripDto) {
    return this.db.transaction(async (tx) => {
      const old = found(
        await tx.trip.findFirst({ where: { companyId: a.companyId, id } }),
        'Trip',
      );
      invariant(
        activeTrips.includes(old.status as (typeof activeTrips)[number]),
        'INVALID_STATE',
        'Closed trips are immutable.',
      );
      const { status, ...details } = input;
      const actualStartDate = input.actualStartDate ?? old.actualStartDate ?? (status === "IN_PROGRESS" ? new Date() : null);
      const actualEndDate = input.actualEndDate ?? old.actualEndDate ?? (status === "COMPLETED" ? new Date() : null);
      invariant(!actualStartDate || !actualEndDate || actualEndDate >= actualStartDate, "INVALID_ACTUAL_DATES", "Actual end must follow actual start.", 422);
      this.validateDates({
        ...old,
        ...input,
        startDate: input.startDate ?? old.startDate ?? undefined,
        endDate: input.endDate ?? old.endDate ?? undefined,
        startOdometer: (input.startOdometer ?? old.startOdometer)?.toString(),
        endOdometer: (input.endOdometer ?? old.endOdometer)?.toString(),
      });
      const planningFields = [
        'truckId',
        'driverId',
        'trailerId',
        'startLocation',
        'endLocation',
        'startDate',
        'startOdometer',
      ] as const;
      if (planningFields.some((key) => input[key] !== undefined))
        invariant(
          old.status === 'PLANNED',
          'INVALID_STATE',
          'Assignments and route planning details can be edited while planned.',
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
      const links = await tx.tripLoad.findMany({
        where: {
          companyId: a.companyId,
          tripId: id,
          status: { not: 'REMOVED' },
        },
      });
      if (status && status !== old.status) {
        const allowed: Record<string, string[]> = {
          PLANNED: ['DISPATCHED', 'CANCELLED'],
          DISPATCHED: ['IN_PROGRESS', 'COMPLETED', 'CANCELLED'],
          IN_PROGRESS: ['COMPLETED'],
        };
        invariant(
          allowed[old.status]?.includes(status),
          'INVALID_STATE',
          `Cannot change trip from ${old.status} to ${status}.`,
        );
        if (status === 'CANCELLED')
          invariant(
            !links.length,
            'INVALID_STATE',
            'Remove assigned loads before cancelling a trip.',
          );
        if (status === 'COMPLETED') {
          await tx.tripLoad.updateMany({
            where: {
              companyId: a.companyId,
              tripId: id,
              status: { not: 'REMOVED' },
            },
            data: { status: 'COMPLETED' },
          });
          await tx.load.updateMany({
            where: {
              companyId: a.companyId,
              id: { in: links.map((l) => l.loadId) },
              status: { in: ['DISPATCHED', 'PICKED_UP', 'IN_TRANSIT'] },
            },
            data: { status: 'DELIVERED' },
          });
        } else if (status === 'IN_PROGRESS') {
          await tx.tripLoad.updateMany({
            where: {
              companyId: a.companyId,
              tripId: id,
              status: { not: 'REMOVED' },
            },
            data: { status: 'IN_PROGRESS' },
          });
          await tx.load.updateMany({
            where: {
              companyId: a.companyId,
              id: { in: links.map((l) => l.loadId) },
            },
            data: { status: 'IN_TRANSIT' },
          });
        }
      }
      const updated = await tx.trip.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: {
          ...details,
          status, actualStartDate, actualEndDate,
          endDate:
            status === 'COMPLETED'
              ? (input.endDate ?? new Date())
              : input.endDate,
        },
      });
      if (status === "COMPLETED") await this.perDiems.generateInTransaction(tx, a, id, { automatic: true });
      if (input.startLocation)
        await tx.tripStop.updateMany({
          where: { companyId: a.companyId, tripId: id, type: 'TRIP_START' },
          data: { location: input.startLocation },
        });
      if (input.endLocation) {
        const end = await tx.tripStop.findFirst({
          where: { companyId: a.companyId, tripId: id, type: 'TRIP_END' },
        });
        if (end)
          await tx.tripStop.update({
            where: { companyId_id: { companyId: a.companyId, id: end.id } },
            data: { location: input.endLocation },
          });
        else
          await tx.tripStop.create({
            data: {
              companyId: a.companyId,
              tripId: id,
              type: 'TRIP_END',
              location: input.endLocation,
              plannedSequence: 9999,
            },
          });
        await this.routes.sync(tx, a.companyId, id);
      }
      await this.audit.write(tx, a, 'Trip', id, 'UPDATE', {
        oldValue: { status: old.status },
        newValue: { status: updated.status },
      });
      return updated;
    });
  }
  reorder(a: Actor, id: string, stopIds: string[]) {
    return this.db.transaction(async (tx) => {
      const trip = found(
        await tx.trip.findFirst({ where: { companyId: a.companyId, id } }),
        'Trip',
      );
      invariant(
        ['PLANNED', 'DISPATCHED'].includes(trip.status),
        'INVALID_STATE',
        'Only unstarted trips can be reordered.',
      );
      await this.routes.reorder(tx, a.companyId, id, stopIds);
      await this.allocations.refreshTrip(tx, a.companyId, id);
      await this.audit.write(tx, a, 'Trip', id, 'REORDER_STOPS');
      return { id, stopIds };
    });
  }
  segment(a: Actor, tripId: string, id: string, input: UpdateSegmentDto) {
    return this.db.transaction(async (tx) => {
      const segment = found(
        await tx.tripSegment.findFirst({
          where: { companyId: a.companyId, tripId, id },
          include: { tripSegmentLoad_tripSegment: true },
        }),
        'Segment',
      );
      if (input.movementType)
        invariant(
          segment.tripSegmentLoad_tripSegment.length
            ? input.movementType === 'LOADED'
            : input.movementType !== 'LOADED',
          'INVALID_STATE',
          'Movement type must match freight on board.',
        );
      const row = await tx.tripSegment.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: {
          ...input,
          plannedMilesSource:
            input.plannedMiles !== undefined
              ? (input.plannedMilesSource ?? 'MANUAL')
              : input.plannedMilesSource,
          actualMilesSource:
            input.actualMiles !== undefined
              ? (input.actualMilesSource ?? 'MANUAL')
              : input.actualMilesSource,
        },
      });
      await this.allocations.refreshTrip(tx, a.companyId, tripId);
      await this.audit.write(tx, a, 'TripSegment', id, 'UPDATE_MILEAGE');
      return row;
    });
  }

  addStop(a: Actor, tripId: string, input: CreateTripStopDto) {
    return this.db.transaction(async (tx) => {
      const trip = found(
        await tx.trip.findFirst({
          where: { companyId: a.companyId, id: tripId },
        }),
        'Trip',
      );
      invariant(
        ['PLANNED', 'DISPATCHED'].includes(trip.status),
        'INVALID_STATE',
        'Plan additional stops before starting the trip.',
      );
      invariant(
        !input.plannedArrival ||
          !input.plannedDeparture ||
          input.plannedDeparture >= input.plannedArrival,
        'VALIDATION_ERROR',
        'Departure must follow arrival.',
        422,
      );
      const stop = await tx.tripStop.create({
        data: {
          ...input,
          companyId: a.companyId,
          tripId,
          plannedSequence: 9999,
        },
      });
      await this.routes.sync(tx, a.companyId, tripId);
      await this.allocations.refreshTrip(tx, a.companyId, tripId);
      await this.audit.write(tx, a, 'Trip', tripId, 'ADD_STOP', {
        newValue: { stopId: stop.id },
      });
      return found(
        await tx.tripStop.findFirst({
          where: { companyId: a.companyId, tripId, id: stop.id },
        }),
        'Trip stop',
      );
    });
  }
  updateStop(a: Actor, tripId: string, id: string, input: UpdateTripStopDto) {
    return this.db.transaction(async (tx) => {
      const stop = found(
        await tx.tripStop.findFirst({
          where: { companyId: a.companyId, tripId, id },
        }),
        'Trip stop',
      );
      const arrival = input.actualArrival ?? stop.actualArrival;
      const departure = input.actualDeparture ?? stop.actualDeparture;
      invariant(
        !arrival || !departure || departure >= arrival,
        'VALIDATION_ERROR',
        'Actual departure must follow arrival.',
        422,
      );
      const result = await tx.tripStop.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: input,
      });
      await this.audit.write(tx, a, 'TripStop', id, 'UPDATE_ACTUAL');
      return result;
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
            status: 'IN_PROGRESS',
          },
          include: { trip: true, load: { include: { loadStop_load: true } } },
        }),
        'In-progress trip load',
      );
      invariant(
        link.trip.status === 'IN_PROGRESS',
        'INVALID_STATE',
        'Start the trip before confirming delivery.',
      );
      const last = link.load.loadStop_load
        .filter((s) => s.type === 'DELIVERY')
        .sort((a, b) => b.sequence - a.sequence)[0];
      invariant(
        last,
        'INVALID_STOP_SEQUENCE',
        'The load has no delivery stop.',
      );
      await tx.tripStop.updateMany({
        where: { companyId: a.companyId, tripId, loadStopId: last.id },
        data: { status: 'COMPLETED', actualDeparture: new Date() },
      });
      await tx.tripLoad.update({
        where: { companyId_id: { companyId: a.companyId, id: link.id } },
        data: { status: 'COMPLETED' },
      });
      const load = await tx.load.update({
        where: { companyId_id: { companyId: a.companyId, id: loadId } },
        data: { status: 'DELIVERED' },
      });
      await this.audit.write(tx, a, 'Load', loadId, 'DELIVER', {
        newValue: { tripId },
      });
      return load;
    });
  }
  private validateDates(d: {
    startDate?: Date;
    endDate?: Date;
    startOdometer?: string;
    endOdometer?: string;
  }) {
    invariant(
      !d.startDate || !d.endDate || d.endDate >= d.startDate,
      'VALIDATION_ERROR',
      'Trip end must follow its start.',
      422,
    );
    invariant(
      !d.startOdometer ||
        !d.endOdometer ||
        decimal(d.endOdometer).gte(d.startOdometer),
      'VALIDATION_ERROR',
      'End odometer must not be less than start odometer.',
      422,
    );
  }
}
