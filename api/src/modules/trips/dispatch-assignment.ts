import { policyAt } from '../fleet/driver-pay.js';
import { removeGeneratedEarnings } from '../fleet/driver-earnings.lifecycle.js';
import {
  loadLifecycle,
  loadLifecycleInclude,
} from '../loads/loads.lifecycle.js';
import { assertEligible } from '../../common/domain/lifecycle.js';
import { ErrorCode } from '../../common/domain/error-code.js';
import { found, invariant } from '../../common/domain/domain-error.js';
import { isOneOf } from '../../common/domain/enum-values.js';
import type { AuditService } from '../../database/audit.service.js';
import { type Transaction } from '../../database/prisma.service.js';
import type { Actor } from '../auth/actor.js';
import { LoadStatus } from '../loads/loads.enums.js';
import {
  assignableTripStatuses,
  TripLoadStatus,
  TripStatus,
} from './trips.enums.js';
const openAssignments = [
  TripLoadStatus.ASSIGNED,
  TripLoadStatus.DISPATCHED,
  TripLoadStatus.IN_PROGRESS,
] as const;
const removableAssignments = [
  ...openAssignments,
  TripLoadStatus.COMPLETED,
] as const;
/** Assign freight within the caller’s serializable transaction. Only historical creation may attach already-delivered freight; no assignment changes the Trip status. */
export async function assignLoadInTransaction(
  tx: Transaction,
  a: Actor,
  audit: AuditService,
  loadId: string,
  tripId: string,
  reassign = false,
  historicalCreation = false,
) {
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
  // A retained assignment already identifies the hauling Trip; a second one would duplicate responsibility and pay.
  invariant(
    !previous ||
      (reassign &&
        assignments.length === 1 &&
        isOneOf(previous.status, openAssignments)),
    ErrorCode.LOAD_ALREADY_DISPATCHED,
    `Load ${load.loadNumber} already has a trip assignment. Remove its existing assignment before assigning it again.`,
  );
  if (reassign)
    // Operational actions must match retained history so they cannot silently reverse completed or financially protected work.
    invariant(
      previous,
      ErrorCode.INVALID_STATE,
      'The load has no active assignment to reassign.',
    );
  const trip = found(
    await tx.trip.findFirst({
      where: { companyId: a.companyId, id: tripId },
    }),
    'Trip',
  );
  // Operational actions must match retained history so they cannot silently reverse completed or financially protected work.
  invariant(
    !previous || previous.tripId !== trip.id,
    ErrorCode.INVALID_STATE,
    'Select a different trip for reassignment.',
  );
  // Operational actions must match retained history so they cannot silently reverse completed or financially protected work.
  invariant(
    isOneOf(trip.status, assignableTripStatuses),
    ErrorCode.INVALID_STATE,
    'Only planned and in-progress trips accept additional loads. Save a status correction before assigning freight.',
  );
  // Operational actions must match retained history so they cannot silently reverse completed or financially protected work.
  invariant(
    isOneOf(load.status, [
      LoadStatus.DRAFT,
      LoadStatus.AVAILABLE,
      LoadStatus.DISPATCHED,
      ...(historicalCreation ? [LoadStatus.DELIVERED] : []),
    ]),
    ErrorCode.INVALID_STATE,
    'Only open loads without retained assignments can be dispatched.',
  );
  assertEligible(loadLifecycle(load).changeAssignment);
  // Existing compensation must be explicitly resolved before its operational source can be reassigned.
  invariant(
    !load.earnings.length,
    ErrorCode.COMPENSATION_HISTORY,
    'This load already has earnings. Correct its existing compensation before changing its trip assignment.',
  );
  if (previous)
    await removeLoadInTransaction(tx, a, audit, loadId, previous.tripId);
  const last = await tx.tripLoad.aggregate({
    where: { companyId: a.companyId, tripId: trip.id },
    _max: { sequence: true },
  });
  const started = trip.status === TripStatus.IN_PROGRESS;
  const workStartedAt = new Date();
  const payPolicyId = started
    ? (await policyAt(tx, a.companyId, trip.driverId!, workStartedAt)).id
    : null;
  const loadStatus =
    load.status === LoadStatus.DELIVERED
      ? load.status
      : started
        ? LoadStatus.IN_TRANSIT
        : LoadStatus.DISPATCHED;
  const link = await tx.tripLoad.create({
    data: {
      companyId: a.companyId,
      tripId: trip.id,
      loadId,
      sequence: (last._max.sequence ?? 0) + 1,
      status: started ? TripLoadStatus.IN_PROGRESS : TripLoadStatus.DISPATCHED,
      ...(started ? { executionStartedAt: workStartedAt, payPolicyId } : {}),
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
      updatedAt: new Date(),
    },
  });

  await audit.write(tx, a, 'Load', loadId, reassign ? 'REASSIGN' : 'DISPATCH', {
    oldValue: { status: load.status, tripId: previous?.tripId ?? null },
    newValue: {
      tripId: trip.id,
      assignmentId: link.id,
      assignmentStatus: link.status,
      status: loadStatus,
      payPolicyId: link.payPolicyId,
    },
  });
  return link;
}
/** Remove an eligible assignment while retaining its audit evidence and rejecting protected compensation. The Trip’s status, dates, and readings remain independent. */
export async function removeLoadInTransaction(
  tx: Transaction,
  a: Actor,
  audit: AuditService,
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
  // A removed link retains execution/pay terms as evidence. Only its unsettled
  // generated pay may be removed; settlement guards above still require resolution.
  await removeGeneratedEarnings(
    tx,
    a,
    audit,
    { loadId, tripId: link.tripId },
    'Load removed from trip',
  );
  await tx.tripLoad.update({
    where: { companyId_id: { companyId: a.companyId, id: link.id } },
    data: { status: TripLoadStatus.REMOVED },
  });
  const otherAssignments = link.load.tripLoad_load.filter(
    (other) => other.id !== link.id && other.status !== TripLoadStatus.REMOVED,
  );
  const release =
    !otherAssignments.length &&
    !link.load.earnings.some((earning) => earning.tripId !== link.tripId) &&
    isOneOf(link.load.status, [
      LoadStatus.DISPATCHED,
      LoadStatus.IN_TRANSIT,
      LoadStatus.PICKED_UP,
      LoadStatus.DELIVERED,
    ]);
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
  await audit.write(tx, a, 'Load', loadId, 'REMOVE_DISPATCH', {
    oldValue: {
      tripId: link.tripId,
      tripNumber: link.trip.tripNumber,
      tripStatus: link.trip.status,
      assignmentStatus: link.status,
      assignmentId: link.id,
      loadStatus: link.load.status,
      executionStartedAt: link.executionStartedAt?.toISOString() ?? null,
      payPolicyId: link.payPolicyId,
    },
    newValue: { status: release ? LoadStatus.AVAILABLE : link.load.status },
  });

  return { loadId, tripId: link.tripId, removed: true };
}
