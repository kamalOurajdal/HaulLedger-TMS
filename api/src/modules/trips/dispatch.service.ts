import { Inject, Injectable } from '@nestjs/common';
import { found, invariant } from '../../common/domain/domain-error.js';
import { isOneOf } from '../../common/domain/enum-values.js';
import { AuditService } from '../../database/audit.service.js';
import {
  PrismaService,
  type Transaction,
} from '../../database/prisma.service.js';
import type { Actor } from '../auth/actor.js';
import { ExpenseAllocationService } from '../expenses/expense-allocation.service.js';
import { LoadStatus } from '../loads/loads.enums.js';
import { TripRouteService } from './trip-route.service.js';
import { DispatchDto } from './trips.dto.js';
import { TripLoadStatus, TripStatus } from './trips.enums.js';
import { TripsService } from './trips.service.js';
const activeAssignments = [
  TripLoadStatus.ASSIGNED,
  TripLoadStatus.DISPATCHED,
  TripLoadStatus.IN_PROGRESS,
] as const;
@Injectable()
export class DispatchService {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(TripsService) private readonly trips: TripsService,
    @Inject(TripRouteService) private readonly routes: TripRouteService,
    @Inject(ExpenseAllocationService)
    private readonly allocations: ExpenseAllocationService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}
  dispatch(a: Actor, loadId: string, input: DispatchDto, reassign = false) {
    return this.db.transaction(async (tx) => {
      invariant(
        Boolean(input.tripId) !== Boolean(input.newTrip),
        'VALIDATION_ERROR',
        'Choose an existing trip or provide a new trip, but not both.',
        422,
      );
      const load = found(
        await tx.load.findFirst({
          where: { companyId: a.companyId, id: loadId, deletedAt: null },
        }),
        'Load',
      );
      invariant(
        isOneOf(load.status, [
          LoadStatus.DRAFT,
          LoadStatus.AVAILABLE,
          LoadStatus.DISPATCHED,
        ]),
        'INVALID_STATE',
        'This load cannot be dispatched in its current state.',
      );
      const previous = await tx.tripLoad.findFirst({
        where: {
          companyId: a.companyId,
          loadId,
          status: { in: [...activeAssignments] },
        },
      });
      invariant(
        !previous || reassign,
        'LOAD_ALREADY_DISPATCHED',
        `Load ${load.loadNumber} already has an active trip assignment.`,
      );
      if (reassign)
        invariant(
          previous,
          'INVALID_STATE',
          'The load has no active assignment to reassign.',
        );
      if (previous) await this.removeInTransaction(tx, a, loadId);
      const trip = input.newTrip
        ? await this.trips.createInTransaction(tx, a, input.newTrip)
        : found(
            await tx.trip.findFirst({
              where: { companyId: a.companyId, id: input.tripId },
            }),
            'Trip',
          );
      invariant(
        !previous || previous.tripId !== trip.id,
        'INVALID_STATE',
        'Select a different trip for reassignment.',
      );
      invariant(
        isOneOf(trip.status, [TripStatus.PLANNED, TripStatus.DISPATCHED]),
        'INVALID_STATE',
        'Loads can be added only before a trip starts.',
      );
      const last = await tx.tripLoad.aggregate({
        where: { companyId: a.companyId, tripId: trip.id },
        _max: { sequence: true },
      });
      const link = await tx.tripLoad.create({
        data: {
          companyId: a.companyId,
          tripId: trip.id,
          loadId,
          sequence: (last._max.sequence ?? 0) + 1,
          status: TripLoadStatus.DISPATCHED,
        },
      });
      await tx.load.update({
        where: { companyId_id: { companyId: a.companyId, id: loadId } },
        data: { status: LoadStatus.DISPATCHED },
      });
      await tx.trip.update({
        where: { companyId_id: { companyId: a.companyId, id: trip.id } },
        data: { status: TripStatus.DISPATCHED },
      });
      await this.routes.sync(tx, a.companyId, trip.id);
      await this.allocations.refreshTrip(tx, a.companyId, trip.id);
      await this.audit.write(
        tx,
        a,
        'Load',
        loadId,
        reassign ? 'REASSIGN' : 'DISPATCH',
        { newValue: { tripId: trip.id } },
      );
      return link;
    });
  }
  remove(a: Actor, loadId: string, expectedTripId?: string) {
    return this.db.transaction((tx) =>
      this.removeInTransaction(tx, a, loadId, expectedTripId),
    );
  }
  private async removeInTransaction(
    tx: Transaction,
    a: Actor,
    loadId: string,
    expectedTripId?: string,
  ) {
    const link = found(
      await tx.tripLoad.findFirst({
        where: {
          companyId: a.companyId,
          loadId,
          tripId: expectedTripId,
          status: { in: [...activeAssignments] },
        },
        include: { trip: true },
      }),
      'Active assignment',
    );
    invariant(
      isOneOf(link.trip.status, [TripStatus.PLANNED, TripStatus.DISPATCHED]),
      'INVALID_STATE',
      'An in-progress load cannot be removed or reassigned.',
    );
    invariant(
      !(await tx.expense.findFirst({
        where: {
          companyId: a.companyId,
          tripId: link.tripId,
          loadId,
          deletedAt: null,
        },
      })),
      'INVALID_STATE',
      'Resolve direct load expenses before removing its trip assignment.',
    );
    await tx.tripLoad.update({
      where: { companyId_id: { companyId: a.companyId, id: link.id } },
      data: { status: TripLoadStatus.REMOVED },
    });
    await tx.load.update({
      where: { companyId_id: { companyId: a.companyId, id: loadId } },
      data: { status: LoadStatus.AVAILABLE },
    });
    await this.routes.sync(tx, a.companyId, link.tripId);
    await this.allocations.refreshTrip(tx, a.companyId, link.tripId);
    await this.audit.write(tx, a, 'Load', loadId, 'REMOVE_DISPATCH', {
      oldValue: { tripId: link.tripId },
    });
    return { loadId, tripId: link.tripId, status: TripLoadStatus.REMOVED };
  }
}
