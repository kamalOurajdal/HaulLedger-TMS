import { earnLoadPay, policyAt } from '../fleet/driver-pay.js';
import { removeGeneratedEarnings } from '../fleet/driver-earnings.lifecycle.js';
import {
  loadLifecycle,
  loadLifecycleInclude,
} from '../loads/loads.lifecycle.js';
import { assertEligible } from '../../common/domain/lifecycle.js';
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
import {
  assignableTripStatuses,
  TripLoadStatus,
  TripStatus,
} from './trips.enums.js';
import { TripsService } from './trips.service.js';
import { AssetStatus } from '../fleet/fleet.enums.js';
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
          include: loadLifecycleInclude,
        }),
        'Load',
      );
      const assignments = load.tripLoad_load.filter((link) =>
        isOneOf(link.status, removableAssignments),
      );
      const previous = assignments[0];
      invariant(
        !previous ||
          (reassign &&
            assignments.length === 1 &&
            isOneOf(previous.status, openAssignments)),
        ErrorCode.LOAD_ALREADY_DISPATCHED,
        `Load ${load.loadNumber} already has a trip assignment. Remove its existing assignment before assigning it again.`,
      );
      if (reassign)
        invariant(
          previous,
          ErrorCode.INVALID_STATE,
          'The load has no active assignment to reassign.',
        );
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
        isOneOf(trip.status, assignableTripStatuses),
        ErrorCode.INVALID_STATE,
        'Loads cannot be added to a cancelled trip.',
      );
      const completed = trip.status === TripStatus.COMPLETED;
      invariant(
        isOneOf(load.status, [
          LoadStatus.DRAFT,
          LoadStatus.AVAILABLE,
          LoadStatus.DISPATCHED,
        ]) ||
          (completed && load.status === LoadStatus.DELIVERED),
        ErrorCode.INVALID_STATE,
        'Only open loads can be dispatched. Delivered loads can only be assigned to a completed trip.',
      );
      assertEligible(loadLifecycle(load).changeAssignment);
      invariant(
        !load.earnings.length,
        ErrorCode.COMPENSATION_HISTORY,
        'This load already has earnings. Correct its existing compensation before changing its trip assignment.',
      );
      if (previous)
        await this.removeInTransaction(tx, a, loadId, previous.tripId);
      const last = await tx.tripLoad.aggregate({
        where: { companyId: a.companyId, tripId: trip.id },
        _max: { sequence: true },
      });
      const started = trip.status === TripStatus.IN_PROGRESS;
      invariant(
        !completed || (trip.endDate && (trip.startedAt || trip.startDate)),
        ErrorCode.PAY_INPUT_REQUIRED,
        'Correct the completed trip’s actual start and end dates before adding loads.',
        422,
      );
      const workStartedAt = completed
        ? (trip.startedAt ?? trip.startDate)!
        : new Date();
      const payPolicyId =
        completed && trip.payPolicyId
          ? trip.payPolicyId
          : started || completed
            ? (await policyAt(tx, a.companyId, trip.driverId, workStartedAt)).id
            : null;
      const loadStatus = completed
        ? LoadStatus.DELIVERED
        : started
          ? LoadStatus.IN_TRANSIT
          : LoadStatus.DISPATCHED;
      const link = await tx.tripLoad.create({
        data: {
          companyId: a.companyId,
          tripId: trip.id,
          loadId,
          sequence: (last._max.sequence ?? 0) + 1,
          status: completed
            ? TripLoadStatus.COMPLETED
            : started
              ? TripLoadStatus.IN_PROGRESS
              : TripLoadStatus.DISPATCHED,
          deliveredByAssignment:
            completed && load.status !== LoadStatus.DELIVERED,
          ...(started || completed
            ? { executionStartedAt: workStartedAt, payPolicyId }
            : {}),
        },
      });
      await tx.load.update({
        where: { companyId_id: { companyId: a.companyId, id: loadId } },
        data: {
          status: loadStatus,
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

      if (completed) {
        // Assignment corrections never change trip/mileage pay or current asset availability.
        await earnLoadPay(tx, a, this.audit, trip.id, loadId, trip.endDate!);
      } else
        await tx.truck.update({
          where: { companyId_id: { companyId: a.companyId, id: trip.truckId } },
          data: { status: AssetStatus.ASSIGNED },
        });

      await this.audit.write(
        tx,
        a,
        'Load',
        loadId,
        reassign ? 'REASSIGN' : 'DISPATCH',
        {
          oldValue: { status: load.status, tripId: previous?.tripId ?? null },
          newValue: {
            tripId: trip.id,
            assignmentId: link.id,
            assignmentStatus: link.status,
            status: loadStatus,
            deliveredByAssignment: link.deliveredByAssignment,
            payPolicyId: link.payPolicyId,
          },
        },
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
        include: { trip: true, load: { include: loadLifecycleInclude } },
      }),
      'Active assignment',
    );
    assertEligible(loadLifecycle(link.load).changeAssignment);
    invariant(
      !link.executionStartedAt || link.trip.status === TripStatus.COMPLETED,
      ErrorCode.INVALID_STATE,
      'Started work must retain its original pay terms and assignment.',
    );
    await removeGeneratedEarnings(
      tx,
      a,
      this.audit,
      { loadId, tripId: link.tripId },
      'Load removed from trip',
    );
    await tx.tripLoad.delete({
      where: { companyId_id: { companyId: a.companyId, id: link.id } },
    });
    const otherAssignments = link.load.tripLoad_load.filter(
      (other) =>
        other.id !== link.id && other.status !== TripLoadStatus.REMOVED,
    );
    const release =
      !otherAssignments.length &&
      !link.load.earnings.some((earning) => earning.tripId !== link.tripId) &&
      (isOneOf(link.load.status, [
        LoadStatus.DISPATCHED,
        LoadStatus.IN_TRANSIT,
        LoadStatus.PICKED_UP,
      ]) ||
        (link.load.status === LoadStatus.DELIVERED &&
          link.deliveredByAssignment));
    if (release) {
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
        assignmentId: link.id,
        loadStatus: link.load.status,
        executionStartedAt: link.executionStartedAt?.toISOString() ?? null,
        payPolicyId: link.payPolicyId,
        deliveredByAssignment: link.deliveredByAssignment,
      },
      newValue: { status: release ? LoadStatus.AVAILABLE : link.load.status },
    });

    return { loadId, tripId: link.tripId, removed: true };
  }
}
