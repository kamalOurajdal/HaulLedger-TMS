import { policyAt } from '../fleet/driver-pay.js';
import { ErrorCode } from '../../common/domain/error-code.js';
import { Inject, Injectable } from '@nestjs/common';
import { found, invariant } from '../../common/domain/domain-error.js';
import { isOneOf } from '../../common/domain/enum-values.js';
import { AuditService } from '../../database/audit.service.js';
import {
  PrismaService,
  type Transaction,
} from '../../database/prisma.service.js';
import type { Actor } from '../auth/actor.js';
import { LoadStatus } from '../loads/loads.enums.js';
import { DispatchDto } from './trips.dto.js';
import { TripLoadStatus, TripStatus } from './trips.enums.js';
import { TripsService } from './trips.service.js';
const openAssignments = [
  TripLoadStatus.ASSIGNED,
  TripLoadStatus.DISPATCHED,
  TripLoadStatus.IN_PROGRESS,
] as const;
const removableAssignments = [
  ...openAssignments,
  TripLoadStatus.COMPLETED,
] as const;
@Injectable()
export class DispatchService {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(TripsService) private readonly trips: TripsService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  dispatch(a: Actor, loadId: string, input: DispatchDto, reassign = false) {
    return this.db.transaction(async (tx) => {
      invariant(
        Boolean(input.tripId) !== Boolean(input.newTrip),
        ErrorCode.VALIDATION_ERROR,
        'Choose an existing trip or provide a new trip, but not both.',
        422,
      );
      const load = found(
        await tx.load.findFirst({
          where: { companyId: a.companyId, id: loadId },
        }),
        'Load',
      );
      invariant(
        isOneOf(load.status, [
          LoadStatus.DRAFT,
          LoadStatus.AVAILABLE,
          LoadStatus.DISPATCHED,
        ]),
        ErrorCode.INVALID_STATE,
        'This load cannot be dispatched in its current state.',
      );
      const previous = await tx.tripLoad.findFirst({
        where: {
          companyId: a.companyId,
          loadId,
          status: { in: [...openAssignments] },
        },
      });
      invariant(
        !previous || reassign,
        ErrorCode.LOAD_ALREADY_DISPATCHED,
        `Load ${load.loadNumber} already has an active trip assignment.`,
      );
      if (reassign)
        invariant(
          previous,
          ErrorCode.INVALID_STATE,
          'The load has no active assignment to reassign.',
        );
      if (previous) await this.removeInTransaction(tx, a, loadId);
      const trip = input.newTrip
        ? await this.trips.createInTransaction(tx, a, input.newTrip)
        : found(
            await tx.trip.findFirst({
              where: {
                companyId: a.companyId,
                id: input.tripId,
              },
            }),
            'Trip',
          );
      invariant(
        !previous || previous.tripId !== trip.id,
        ErrorCode.INVALID_STATE,
        'Select a different trip for reassignment.',
      );
      invariant(
        isOneOf(trip.status, [
          TripStatus.PLANNED,
          TripStatus.DISPATCHED,
          TripStatus.IN_PROGRESS,
        ]),
        ErrorCode.INVALID_STATE,
        'Loads cannot be added to a completed or cancelled trip.',
      );
      const last = await tx.tripLoad.aggregate({
        where: { companyId: a.companyId, tripId: trip.id },
        _max: { sequence: true },
      });
      const started = trip.status === TripStatus.IN_PROGRESS;
      const workStartedAt = new Date();
      const policy = started
        ? await policyAt(tx, a.companyId, trip.driverId, workStartedAt)
        : null;
      const link = await tx.tripLoad.create({
        data: {
          companyId: a.companyId,
          tripId: trip.id,
          loadId,
          sequence: (last._max.sequence ?? 0) + 1,
          status: started
            ? TripLoadStatus.IN_PROGRESS
            : TripLoadStatus.DISPATCHED,
          ...(started
            ? { executionStartedAt: workStartedAt, payPolicyId: policy!.id }
            : {}),
        },
      });
      await tx.load.update({
        where: { companyId_id: { companyId: a.companyId, id: loadId } },
        data: {
          status: started ? LoadStatus.IN_TRANSIT : LoadStatus.DISPATCHED,
        },
      });
      await tx.trip.update({
        where: { companyId_id: { companyId: a.companyId, id: trip.id } },
        data: {
          ...(trip.status === TripStatus.PLANNED
            ? { status: TripStatus.DISPATCHED }
            : {}),
          updatedAt: new Date(),
        },
      });

      // await tx.truck.update({
      //   where: { companyId_id: { companyId: a.companyId, id: trip.truckId } },
      //   data: { status: AssetStatus.ASSIGNED },
      // });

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
          status: { in: [...removableAssignments] },
        },
        include: { trip: true, load: true },
      }),
      'Active assignment',
    );
    invariant(
      link.load.status !== LoadStatus.INVOICED,
      ErrorCode.INVOICE_HISTORY,
      'This load has been invoiced. Remove it from invoices before removing it from the trip.',
    );

    invariant(
      link.load.status !== LoadStatus.PAID,
      ErrorCode.SETTLEMENT_HISTORY,
      'This load has been paid. Remove it from settlements before removing it from the trip.',
    );
    const [invoiceLines, settlementLines] = await Promise.all([
      tx.invoiceLineItem.count({
        where: { companyId: a.companyId, loadId },
      }),
      tx.settlementLineItem.count({
        where: { companyId: a.companyId, loadId },
      }),
    ]);
    invariant(
      invoiceLines === 0,
      ErrorCode.INVOICE_HISTORY,
      'This load is linked to an invoice. Remove it from invoices before removing it from the trip.',
    );
    invariant(
      settlementLines === 0,
      ErrorCode.SETTLEMENT_HISTORY,
      'This load is included in a settlement. Remove it from the settlement before removing it from the trip.',
    );

    invariant(
      !(await tx.driverEarning.count({
        where: { companyId: a.companyId, loadId },
      })),
      ErrorCode.SETTLEMENT_HISTORY,
      'A load with earned compensation must retain its assignment.',
    );
    invariant(
      !link.executionStartedAt,
      ErrorCode.INVALID_STATE,
      'Started work must retain its original pay terms and assignment.',
    );
    await tx.tripLoad.delete({
      where: { companyId_id: { companyId: a.companyId, id: link.id } },
    });
    // Only undo the dispatch status automatically.
    if (
      isOneOf(link.load.status, [
        LoadStatus.DISPATCHED,
        LoadStatus.IN_TRANSIT,
        LoadStatus.PICKED_UP,
        LoadStatus.DELIVERED,
      ])
    ) {
      await tx.load.update({
        where: {
          companyId_id: {
            companyId: a.companyId,
            id: loadId,
          },
        },
        data: {
          status: LoadStatus.AVAILABLE,
        },
      });
    }

    await tx.trip.updateMany({
      where: { companyId: a.companyId, id: link.tripId },
      data: { updatedAt: new Date() },
    });
    await this.audit.write(tx, a, 'Load', loadId, 'REMOVE_DISPATCH', {
      oldValue: {
        tripId: link.tripId,
        tripNumber: link.trip.tripNumber,
        tripStatus: link.trip.status,
        assignmentStatus: link.status,
        loadStatus: link.load.status,
        executionStartedAt: null,
      },
    });

    return { loadId, tripId: link.tripId, removed: true };
  }
}
