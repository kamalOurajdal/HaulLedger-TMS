import {
  assignLoadInTransaction,
  removeLoadInTransaction,
} from './dispatch-assignment.js';
import { minimumTruckOdometer } from '../fleet/truck-mileage.js';
import {
  loadLifecycle,
  loadLifecycleInclude,
} from '../loads/loads.lifecycle.js';
import { removeGeneratedEarnings } from '../fleet/driver-earnings.lifecycle.js';
import { detachParentDocuments } from '../documents/document-parent-deletion.js';
import {
  PerDiemStatus,
  PerDiemPolicySource,
  PayMethod,
  FlatRateUnit,
  type Prisma,
} from '../../generated/prisma/client.js';
import { policyAt, earnTripPay, earnLoadPay } from '../fleet/driver-pay.js';
import { ErrorCode } from '../../common/domain/error-code.js';
import { assertEligible } from '../../common/domain/lifecycle.js';
import { tripLifecycle, tripLifecycleInclude } from './trips.lifecycle.js';
import {
  CancelTripDto,
  CompleteTripDto,
  CreateTripDto,
  StartTripDto,
  TripOdometersDto,
  TripActualDatesDto,
  UpdateTripDto,
} from './trips.dto.js';
import { Inject, Injectable } from '@nestjs/common';
import { found, invariant } from '../../common/domain/domain-error.js';
import { isOneOf } from '../../common/domain/enum-values.js';
import { decimal, sum } from '../../common/domain/money.js';
import { tripMileageSummary } from '../../common/domain/trip-mileage.js';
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
  activeTripStatuses as activeTrips,
  TripLoadStatus,
  TripLoadOutcome,
  TripStatus,
} from './trips.enums.js';
import { tripReadOptions, tripWhere } from './trips.read-model.js';

type TripWithPayPolicy = Prisma.TripGetPayload<{
  include: { payPolicy: true };
}>;

type PreviousEarning = Awaited<
  ReturnType<typeof removeGeneratedEarnings>
>[number];

type TripCorrection = {
  truckId: string | null;
  driverId: string | null;
  trailerId: string | null;
  actualStart: Date | null;
  actualEnd: Date | null;
  start: TripWithPayPolicy['startOdometer'];
  end: TripWithPayPolicy['endOdometer'];
  driverChanged: boolean;
  truckChanged: boolean;
  trailerChanged: boolean;
  startChanged: boolean;
  endChanged: boolean;
  datesChanged: boolean;
  mileageChanged: boolean;
  deadheadMiles: TripWithPayPolicy['deadheadMiles'];
  perDiemsAffected: boolean;
  loadPayAffected: boolean;
  tripPayAffected: boolean;
  status: TripStatus;
  statusChanged: boolean;
};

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

  /**
   * List trips in the actor’s company with status-aware mileage and financial summaries. Unassigned plans remain visible.
   */
  list(a: Actor, q: ListQuery) {
    return readPage(this.db.trip, tripWhere(a, q), q, {
      ...tripReadOptions,
      financialKey: 'trip',
      financials: (rows: RecordRow[]) => this.financials(a, rows),
    });
  }

  /**
   * Return a company-scoped trip detail, including optional assets. Reject records outside the actor’s company.
   */
  async get(a: Actor, id: string) {
    return (await this.detail(a, id)).data;
  }

  /**
   * Create a planned, in-progress, or completed trip atomically with selected loads. Validate status requirements and protect existing compensation.
   */
  create(a: Actor, input: CreateTripDto) {
    return this.db.transaction((tx) => this.createInTransaction(tx, a, input));
  }

  /**
   * Create a trip inside the caller’s serializable transaction. Reuse correction, explicit historical delivery, earnings, and per-diem logic so partial creation cannot commit.
   */
  async createInTransaction(tx: Transaction, a: Actor, input: CreateTripDto) {
    const status = input.status ?? TripStatus.PLANNED;
    // Creating historical work uses the same correction calculators without
    // temporarily claiming busy resources as an in-progress trip.
    invariant(
      status !== TripStatus.CANCELLED,
      ErrorCode.INVALID_STATE,
      'Create a planned, in-progress, or completed trip. Use Cancel Trip for aborted work.',
      422,
    );
    const loadIds = input.loadIds ?? [];
    // Reject incomplete or inconsistent operator input before it can become operational or accounting evidence.
    invariant(
      new Set(loadIds).size === loadIds.length && loadIds.length <= 100,
      ErrorCode.VALIDATION_ERROR,
      'Choose each load once, up to 100 loads.',
      422,
    );
    // Reject incomplete or inconsistent operator input before it can become operational or accounting evidence.
    invariant(
      status !== TripStatus.COMPLETED ||
        !loadIds.length ||
        input.confirmDelivered === true,
      ErrorCode.VALIDATION_ERROR,
      'Confirm delivery of the loads selected for this completed trip.',
      422,
    );
    await this.validateAssets(tx, a.companyId, input);
    const trip = await tx.trip.create({
      data: {
        companyId: a.companyId,
        tripNumber: await this.numbers.next(tx, a.companyId, 'trip'),
        truckId: input.truckId,
        driverId: input.driverId,
        trailerId: input.trailerId,
        notes: input.notes,
        status: TripStatus.PLANNED,
      },
    });
    await this.audit.write(tx, a, 'Trip', trip.id, 'CREATE', {
      newValue: { initialStatus: status },
    });
    for (const loadId of loadIds)
      await assignLoadInTransaction(
        tx,
        a,
        this.audit,
        loadId,
        trip.id,
        false,
        status === TripStatus.COMPLETED,
      );
    const result = await this.correctInTransaction(tx, a, trip.id, {
      status,
      startDate: input.startDate,
      endDate: input.endDate,
      startOdometer: input.startOdometer,
      endOdometer: input.endOdometer,
      deadheadMiles: input.deadheadMiles,
    });
    // Delivery is explicitly confirmed at historical creation; ordinary status
    // edits never imply delivery of the linked freight.
    if (status === TripStatus.COMPLETED && loadIds.length)
      return this.completeInTransaction(
        tx,
        a,
        trip.id,
        {
          endDate: input.endDate!,
          endOdometer: input.endOdometer!,
          loadOutcomes: loadIds.map((loadId) => ({
            loadId,
            outcome: TripLoadOutcome.DELIVERED,
          })),
        },
        true,
      );
    return result.trip;
  }

  private async validateAssets(
    tx: Transaction,
    companyId: string,
    input: {
      truckId?: string | null;
      driverId?: string | null;
      trailerId?: string | null;
    },
    exceptId?: string,
    executing = false,
  ) {
    await validateReferences(tx, companyId, {
      ...input,
      trailerId: input.trailerId ?? undefined,
    });
    const truck = input.truckId
      ? found(
          await tx.truck.findFirst({
            where: { id: input.truckId, companyId, deletedAt: null },
          }),
          'Truck',
        )
      : null;
    const driver = input.driverId
      ? found(
          await tx.driver.findFirst({
            where: { id: input.driverId, companyId, deletedAt: null },
          }),
          'Driver',
        )
      : null;
    const availableStatuses: AssetStatus[] = [
      AssetStatus.AVAILABLE,
      AssetStatus.ASSIGNED,
      AssetStatus.IN_TRANSIT,
    ];
    // Busy resources may be planned, but unavailable equipment or simultaneous execution cannot be accepted.
    invariant(
      (!truck || availableStatuses.includes(truck.status)) &&
        (!driver || driver.status === DriverStatus.ACTIVE),
      ErrorCode.ASSET_UNAVAILABLE,
      'Select a truck in service and an active driver. Busy equipment can be planned for future trips.',
    );
    if (input.trailerId) {
      const trailer = found(
        await tx.trailer.findFirst({
          where: { id: input.trailerId, companyId },
        }),
        'Trailer',
      );
      // Busy resources may be planned, but unavailable equipment or simultaneous execution cannot be accepted.
      invariant(
        availableStatuses.includes(trailer.status),
        ErrorCode.ASSET_UNAVAILABLE,
        'Select a trailer in service. Maintenance and out-of-service trailers cannot be assigned.',
      );
    }
    if (!executing) return;
    const busy = await tx.trip.findFirst({
      where: {
        companyId,
        id: exceptId ? { not: exceptId } : undefined,
        status: TripStatus.IN_PROGRESS,
        OR: [
          ...(input.truckId ? [{ truckId: input.truckId }] : []),
          ...(input.driverId ? [{ driverId: input.driverId }] : []),
          ...(input.trailerId ? [{ trailerId: input.trailerId }] : []),
        ],
      },
    });
    // Busy resources may be planned, but unavailable equipment or simultaneous execution cannot be accepted.
    invariant(
      !busy,
      ErrorCode.ASSET_UNAVAILABLE,
      `The ${busy?.truckId === input.truckId ? 'truck' : busy?.driverId === input.driverId ? 'driver' : 'trailer'} is already assigned to active trip ${busy?.tripNumber}. Resolve that assignment before continuing.`,
    );
  }

  /**
   * Start a planned trip through the common status correction workflow. Require execution resources and readings without changing linked Load statuses.
   */
  startTrip(a: Actor, id: string, input: StartTripDto) {
    return this.db.transaction((tx) =>
      this.startInTransaction(tx, a, id, input),
    );
  }

  private async startInTransaction(
    tx: Transaction,
    a: Actor,
    id: string,
    input: StartTripDto,
  ) {
    const trip = found(
      await tx.trip.findFirst({ where: { companyId: a.companyId, id } }),
      'Trip',
    );
    // Starting is a trip-only transition. Freight status is independently managed.
    invariant(
      trip.status === TripStatus.PLANNED,
      ErrorCode.INVALID_STATE,
      'Only planned trips can be started. Edit the status for other corrections.',
      422,
    );
    return (
      await this.correctInTransaction(tx, a, id, {
        ...input,
        status: TripStatus.IN_PROGRESS,
      })
    ).trip;
  }

  /**
   * Complete execution with explicitly selected load outcomes. Preserve protected financial evidence and commit delivery, eligible earnings, and per diem together.
   */
  completeTrip(a: Actor, id: string, input: CompleteTripDto) {
    return this.db.transaction((tx) =>
      this.completeInTransaction(tx, a, id, input),
    );
  }

  private async completeInTransaction(
    tx: Transaction,
    a: Actor,
    id: string,
    input: CompleteTripDto,
    creating = false,
  ) {
    const trip = found(
      await tx.trip.findFirst({
        where: { companyId: a.companyId, id },
      }),
      'Trip',
    );
    // Operational actions must match retained history so they cannot silently reverse completed or financially protected work.
    invariant(
      trip.status === TripStatus.IN_PROGRESS ||
        (creating && trip.status === TripStatus.COMPLETED),
      ErrorCode.INVALID_STATE,
      'Start the trip before completing it.',
    );
    this.assertVersion(trip.updatedAt, input.expectedUpdatedAt);
    const start = this.validateOdometer(trip.startOdometer, 'Start');
    const end = this.validateOdometer(input.endOdometer, 'End');
    this.validateEnd(start, end, trip.startDate, input.endDate);
    const deadheadMiles = this.validateDeadhead(
      input.deadheadMiles === undefined
        ? trip.deadheadMiles
        : input.deadheadMiles,
      start,
      end,
    );
    await this.validateExecutionHistory(
      tx,
      a,
      trip,
      id,
      trip.startDate!,
      input.endDate,
      start,
      end,
    );

    const links = await tx.tripLoad.findMany({
      where: {
        companyId: a.companyId,
        tripId: id,
        status: { not: TripLoadStatus.REMOVED },
      },
      include: { load: { include: loadLifecycleInclude } },
    });
    const selected = new Map(
      input.loadOutcomes.map((item) => [item.loadId, item.outcome]),
    );
    // A stale record or changed assignment set must be reloaded to avoid overwriting another operator’s work.
    invariant(
      selected.size === input.loadOutcomes.length &&
        selected.size === links.length &&
        links.every((link) => selected.has(link.loadId)),
      ErrorCode.CONCURRENT_CHANGE,
      'Select an outcome for every currently assigned load. Reload the trip if its assignments changed.',
      409,
    );
    const otherAssignments = await tx.tripLoad.findMany({
      where: {
        companyId: a.companyId,
        loadId: { in: links.map((link) => link.loadId) },
        tripId: { not: id },
        status: { not: TripLoadStatus.REMOVED },
      },
      select: { loadId: true },
    });
    const otherLoadIds = new Set(otherAssignments.map((link) => link.loadId));
    for (const link of links) {
      const outcome = selected.get(link.loadId)!;
      // Work dates define historical pay eligibility and must remain consistent with the recorded execution interval.
      invariant(
        !link.executionStartedAt ||
          (link.executionStartedAt >= trip.startDate! &&
            link.executionStartedAt <= input.endDate),
        ErrorCode.INVALID_TRIP_DATE,
        `Load ${link.load.loadNumber} started outside the trip dates. Correct the trip dates before completing it.`,
        422,
      );
      // Reject incomplete or inconsistent operator input before it can become operational or accounting evidence.
      invariant(
        Object.values(TripLoadOutcome).includes(outcome),
        ErrorCode.VALIDATION_ERROR,
        'Invalid load outcome.',
        422,
      );
      // Ambiguous retained assignments could attribute the same delivery to multiple Trips or drivers.
      invariant(
        !otherLoadIds.has(link.loadId),
        ErrorCode.ACTIVE_LOAD_ASSIGNMENTS,
        `Load ${link.load.loadNumber} has another retained trip assignment. Correct that assignment first.`,
        409,
      );
      const alreadyDelivered = isOneOf(link.load.status, [
        LoadStatus.DELIVERED,
        LoadStatus.INVOICED,
        LoadStatus.PAID,
      ]);
      // Operational actions must match retained history so they cannot silently reverse completed or financially protected work.
      invariant(
        outcome === TripLoadOutcome.DELIVERED ||
          (!alreadyDelivered && link.status !== TripLoadStatus.COMPLETED),
        ErrorCode.INVALID_STATE,
        `Load ${link.load.loadNumber} already has a recorded delivery. Correct that load separately before changing its delivery outcome.`,
      );
      // Existing delivery evidence and its pay survive a later trip completion.
      if (alreadyDelivered && link.status === TripLoadStatus.COMPLETED)
        continue;
      if (outcome === TripLoadOutcome.NOT_PICKED_UP) {
        assertEligible(loadLifecycle(link.load).changeAssignment);
        await removeGeneratedEarnings(
          tx,
          a,
          this.audit,
          { loadId: link.loadId },
          'Trip completion: not picked up',
        );
        await tx.tripLoad.update({
          where: { companyId_id: { companyId: a.companyId, id: link.id } },
          data: { status: TripLoadStatus.REMOVED },
        });
        await tx.load.update({
          where: {
            companyId_id: { companyId: a.companyId, id: link.loadId },
          },
          data: { status: LoadStatus.AVAILABLE },
        });
      } else {
        // Operational actions must match retained history so they cannot silently reverse completed or financially protected work.
        invariant(
          isOneOf(link.load.status, [
            LoadStatus.DISPATCHED,
            LoadStatus.PICKED_UP,
            LoadStatus.IN_TRANSIT,
            LoadStatus.DELIVERED,
            LoadStatus.INVOICED,
            LoadStatus.PAID,
          ]),
          ErrorCode.INVALID_STATE,
          `Load ${link.load.loadNumber} cannot be delivered from its current state. Correct it before completing the trip.`,
          409,
        );
        await tx.tripLoad.update({
          where: { companyId_id: { companyId: a.companyId, id: link.id } },
          data: { status: TripLoadStatus.COMPLETED },
        });
        if (!isOneOf(link.load.status, [LoadStatus.INVOICED, LoadStatus.PAID]))
          await tx.load.update({
            where: {
              companyId_id: { companyId: a.companyId, id: link.loadId },
            },
            data: {
              status: LoadStatus.DELIVERED,
              deliveredAt: link.load.deliveredAt ?? input.endDate,
            },
          });
        await earnLoadPay(
          tx,
          a,
          this.audit,
          id,
          link.loadId,
          link.load.deliveredAt ?? input.endDate,
        );
      }
      await this.audit.write(
        tx,
        a,
        'Load',
        link.loadId,
        'TRIP_COMPLETION_OUTCOME',
        {
          oldValue: {
            tripId: id,
            status: link.load.status,
            assignmentStatus: link.status,
          },
          newValue: { tripId: id, outcome },
        },
      );
    }
    if (creating) return { ...trip, ...tripMileageSummary(trip) };
    return (
      await this.correctInTransaction(tx, a, id, {
        status: TripStatus.COMPLETED,
        endDate: input.endDate,
        endOdometer: end.toString(),
        deadheadMiles: deadheadMiles?.toString() ?? null,
      })
    ).trip;
  }

  /**
   * Apply form status and field corrections atomically. Preserve omitted values and Load statuses; reject stale edits and protected affected earnings or per diem.
   */
  update(a: Actor, id: string, input: UpdateTripDto) {
    return this.db.transaction(
      async (tx) => (await this.correctInTransaction(tx, a, id, input)).trip,
    );
  }

  /**
   * Run the exact correction workflow and roll it back, returning affected earnings and consequences. Saving must revalidate because financial dependencies may change after preview.
   */
  async previewCorrection(a: Actor, id: string, input: UpdateTripDto) {
    // Exercise exactly the same validation and calculators; rollback every simulated write.
    try {
      await this.db.transaction(async (tx) => {
        const result = await this.correctInTransaction(tx, a, id, input);
        throw new CorrectionPreview(result);
      });
    } catch (error) {
      if (error instanceof CorrectionPreview) return error.result;
      throw error;
    }
  }

  private async correctInTransaction(
    tx: Transaction,
    a: Actor,
    id: string,
    input: UpdateTripDto,
  ) {
    const old = found(
      await tx.trip.findFirst({
        where: { companyId: a.companyId, id },
        include: { payPolicy: true },
      }),
      'Trip',
    );

    this.assertVersion(old.updatedAt, input.expectedUpdatedAt);
    const change = this.prepareTripCorrection(old, input);

    // Check everything we can before making database changes.
    await this.validateTripCorrection(tx, a, id, change);
    if (change.perDiemsAffected) {
      await this.assertPerDiemsCanRegenerate(
        tx,
        a,
        id,
        change.statusChanged && !change.driverChanged && !change.datesChanged
          ? 'status'
          : 'update',
      );
    }
    if (change.loadPayAffected) {
      await this.assertNoLegacyLoadSettlement(tx, a, id);
    }

    // Generated earnings must be removed before new ones are calculated.
    const affected: Prisma.DriverEarningWhereInput = {
      tripId: id,
      ...(change.loadPayAffected
        ? {}
        : {
            OR: [
              { sourceKey: `trip:${id}` },
              // Older mileage/per-trip earnings can have load sources; they still depend on completion.
              {
                policy: {
                  OR: [
                    { method: PayMethod.PER_MILE },
                    {
                      method: PayMethod.FLAT_RATE,
                      flatRateUnit: FlatRateUnit.PER_TRIP,
                    },
                  ],
                },
              },
            ],
          }),
    };
    const previousEarnings = change.tripPayAffected
      ? await removeGeneratedEarnings(
          tx,
          a,
          this.audit,
          affected,
          'Trip correction',
        )
      : [];

    // Reassign historical pay policies only when the driver/start changes.
    const payPolicyId = await this.updateCorrectionPayPolicies(
      tx,
      a,
      id,
      old,
      change,
    );

    const trip = await tx.trip.update({
      where: { companyId_id: { companyId: a.companyId, id } },
      data: {
        truckId: change.truckId,
        driverId: change.driverId,
        trailerId: change.trailerId,
        payPolicyId,
        notes: input.notes,
        deadheadMiles: change.deadheadMiles,
        status: change.status,
        ...(change.statusChanged && change.status === TripStatus.CANCELLED
          ? { cancelledAt: new Date(), cancelledByUserId: a.id }
          : {}),
        ...(change.startChanged ? { startDate: change.actualStart } : {}),
        // Preserve the historical execution marker when moving back to planning.
        ...((change.status === TripStatus.IN_PROGRESS ||
          change.status === TripStatus.COMPLETED) &&
        (change.startChanged || !old.startedAt)
          ? { startedAt: change.actualStart }
          : {}),
        ...(change.endChanged ? { endDate: change.actualEnd } : {}),
        ...(change.mileageChanged
          ? { startOdometer: change.start, endOdometer: change.end }
          : {}),
      },
    });

    // Keep pay and per-diem generation in the same transaction.
    if (change.tripPayAffected || change.loadPayAffected) {
      await this.rebuildCorrectionEarnings(tx, a, id, change, previousEarnings);
    }
    if (change.perDiemsAffected) {
      await this.perDiems.generateInTransaction(tx, a, id, {
        automatic: true,
        regenerate: true,
      });
    }
    if (
      (change.mileageChanged || change.truckChanged || change.statusChanged) &&
      change.truckId &&
      (change.status === TripStatus.IN_PROGRESS ||
        change.status === TripStatus.COMPLETED) &&
      (change.status === TripStatus.COMPLETED ? change.end : change.start)
    ) {
      await this.advanceOdometer(
        tx,
        a,
        change.truckId,
        (change.status === TripStatus.COMPLETED ? change.end : change.start)!,
      );
    }

    if (input.loadIds !== undefined) {
      const links = await tx.tripLoad.findMany({
        where: {
          companyId: a.companyId,
          tripId: id,
          status: { not: TripLoadStatus.REMOVED },
        },
      });
      const selected = new Set(input.loadIds);
      // Reject incomplete or inconsistent operator input before it can become operational or accounting evidence.
      invariant(
        selected.size === input.loadIds.length && selected.size <= 100,
        ErrorCode.VALIDATION_ERROR,
        'Choose each load once, up to 100 loads.',
        422,
      );
      const existing = new Set(links.map((link) => link.loadId));
      // An existing completed record cannot accept freight during the same edit
      // that changes its status; save that correction first, then assign freight.
      invariant(
        old.status !== TripStatus.COMPLETED ||
          [...selected].every((loadId) => existing.has(loadId)),
        ErrorCode.INVALID_STATE,
        'Save the trip as planned or in progress before assigning additional loads.',
        422,
      );
      for (const link of links)
        if (!selected.has(link.loadId))
          await removeLoadInTransaction(tx, a, this.audit, link.loadId, id);
      for (const loadId of selected)
        if (!existing.has(loadId))
          await assignLoadInTransaction(tx, a, this.audit, loadId, id);
    }
    if (change.statusChanged || change.truckChanged || change.trailerChanged) {
      await this.syncAssetAvailability(tx, a, old.truckId, old.trailerId);
      await this.syncAssetAvailability(tx, a, change.truckId, change.trailerId);
    }
    const effects = this.tripCorrectionEffects(change);
    await this.audit.write(tx, a, 'Trip', id, 'UPDATE', {
      oldValue: JSON.parse(JSON.stringify(old)),
      newValue: {
        ...JSON.parse(JSON.stringify(trip)),
        effects,
      },
    });

    return {
      trip: {
        ...found(
          await tx.trip.findFirst({ where: { companyId: a.companyId, id } }),
          'Trip',
        ),
        ...tripMileageSummary(trip),
      },
      effects,
      previousEarnings,
      earnings: change.tripPayAffected
        ? await tx.driverEarning.findMany({
            where: { companyId: a.companyId, tripId: id },
          })
        : [],
    };
  }

  /** Compute changes once; no database queries here. */
  private prepareTripCorrection(
    old: TripWithPayPolicy,
    input: UpdateTripDto,
  ): TripCorrection {
    const status = input.status ?? old.status;
    const statusChanged = status !== old.status;
    const truckId = input.truckId === undefined ? old.truckId : input.truckId;
    const driverId =
      input.driverId === undefined ? old.driverId : input.driverId;
    const trailerId = input.removeTrailer
      ? null
      : (input.trailerId ?? old.trailerId);
    const actualStart =
      input.startDate === undefined ? old.startDate : input.startDate;
    const actualEnd = input.endDate === undefined ? old.endDate : input.endDate;
    const start =
      input.startOdometer === undefined
        ? old.startOdometer
        : this.validateOdometer(input.startOdometer, 'Start');
    const end =
      input.endOdometer === undefined
        ? old.endOdometer
        : this.validateOdometer(input.endOdometer, 'End');
    const driverChanged = driverId !== old.driverId;
    const truckChanged = truckId !== old.truckId;
    const trailerChanged = trailerId !== old.trailerId;
    const startChanged = actualStart?.getTime() !== old.startDate?.getTime();
    const endChanged = actualEnd?.getTime() !== old.endDate?.getTime();
    const datesChanged = startChanged || endChanged;
    const mileageChanged =
      start?.toString() !== old.startOdometer?.toString() ||
      end?.toString() !== old.endOdometer?.toString();
    const deadheadMiles = this.validateDeadhead(
      input.deadheadMiles === undefined
        ? old.deadheadMiles
        : input.deadheadMiles,
      start,
      end,
    );
    const completionChanged =
      statusChanged &&
      (status === TripStatus.COMPLETED || old.status === TripStatus.COMPLETED);
    const loadPayAffected =
      driverChanged ||
      startChanged ||
      (!old.payPolicyId &&
        (status === TripStatus.IN_PROGRESS || status === TripStatus.COMPLETED));
    const tripPayAffected =
      loadPayAffected ||
      completionChanged ||
      ((old.status === TripStatus.COMPLETED ||
        status === TripStatus.COMPLETED) &&
        (endChanged ||
          (mileageChanged &&
            (!old.payPolicy || old.payPolicy.method === PayMethod.PER_MILE))));
    return {
      truckId,
      driverId,
      trailerId,
      actualStart,
      actualEnd,
      start,
      end,
      driverChanged,
      truckChanged,
      trailerChanged,
      startChanged,
      endChanged,
      datesChanged,
      mileageChanged,
      deadheadMiles,
      perDiemsAffected: completionChanged || driverChanged || datesChanged,
      loadPayAffected,
      tripPayAffected,
      status,
      statusChanged,
    };
  }

  /** Validate the resulting status; retained completion fields are only provisional outside COMPLETED. */
  private async validateTripCorrection(
    tx: Transaction,
    a: Actor,
    id: string,
    c: TripCorrection,
  ) {
    const executing =
      c.status === TripStatus.IN_PROGRESS || c.status === TripStatus.COMPLETED;
    // Unassigned plans are valid, but execution cannot produce unattributed driver pay.
    invariant(
      !executing || (c.truckId && c.driverId),
      ErrorCode.VALIDATION_ERROR,
      'Truck and driver are required for in-progress and completed trips.',
      422,
    );
    if (executing) {
      this.validateDate(c.actualStart, 'Start');
      this.validateOdometer(c.start, 'Start');
    }
    if (c.actualStart) this.validateDate(c.actualStart, 'Start');
    if (c.actualEnd) this.validateDate(c.actualEnd, 'End');
    if (c.status === TripStatus.COMPLETED)
      this.validateEnd(
        this.validateOdometer(c.start, 'Start'),
        this.validateOdometer(c.end, 'End'),
        c.actualStart,
        c.actualEnd,
      );
    // Even provisional values must be internally consistent; status changes never clear them.
    invariant(
      !c.actualStart || !c.actualEnd || c.actualEnd >= c.actualStart,
      ErrorCode.INVALID_TRIP_DATE,
      'End date cannot be before start date.',
      422,
    );
    // Nonnegative, chronological readings protect mileage-based compensation and the truck’s retained history.
    invariant(
      !c.start || !c.end || c.end.gte(c.start),
      ErrorCode.INVALID_ODOMETER,
      'End odometer cannot be lower than start odometer.',
      422,
    );
    if (
      c.driverChanged ||
      c.truckChanged ||
      c.trailerChanged ||
      c.statusChanged
    )
      await this.validateAssets(
        tx,
        a.companyId,
        c,
        id,
        c.status === TripStatus.IN_PROGRESS,
      );
    // Planning values and retained end readings do not reserve execution intervals.
    if (
      executing &&
      (c.statusChanged ||
        c.datesChanged ||
        c.mileageChanged ||
        c.truckChanged ||
        c.driverChanged ||
        c.trailerChanged)
    )
      await this.validateExecutionHistory(
        tx,
        a,
        c,
        id,
        c.actualStart!,
        c.status === TripStatus.COMPLETED ? c.actualEnd : null,
        c.start ?? undefined,
        c.status === TripStatus.COMPLETED ? (c.end ?? undefined) : undefined,
        c.status === TripStatus.IN_PROGRESS,
      );
  }

  /** Approved, manual, or settled per diems must not be regenerated. */
  private async assertPerDiemsCanRegenerate(
    tx: Transaction,
    a: Actor,
    tripId: string,
    operation: 'update' | 'status' = 'update',
  ) {
    const locked = await tx.perDiemEntry.findFirst({
      where: {
        companyId: a.companyId,
        tripId,
        // Manual daily entries do not depend on a trip's completion boundary.
        ...(operation === 'status'
          ? { policySource: { not: PerDiemPolicySource.MANUAL } }
          : {}),
        OR: [
          { status: { not: PerDiemStatus.SUGGESTED } },
          { policySource: PerDiemPolicySource.MANUAL },
          { approvedAt: { not: null } },
          { approvedByUserId: { not: null } },
          { settlementId: { not: null } },
          { settlementLineItem_perDiem: { some: {} } },
        ],
      },
      select: {
        id: true,
        date: true,
        status: true,
        policySource: true,
        approvedAt: true,
        settlementId: true,
        settlementLineItem_perDiem: { select: { id: true }, take: 1 },
      },
    });
    if (!locked) return;

    let message: string;
    if (locked.settlementId || locked.settlementLineItem_perDiem.length) {
      message =
        'Some per diem entries are linked to a driver settlement. ' +
        'Remove them from the settlement before changing this trip.';
    } else if (locked.approvedAt || locked.status === PerDiemStatus.APPROVED) {
      message =
        'This trip has approved per diem entries affected by your changes. ' +
        'Remove the approved per diem entries before continuing.';
    } else if (locked.policySource === PerDiemPolicySource.MANUAL) {
      message =
        'This trip has manually created per diem entries affected by your changes. ' +
        'Remove the manually created per diem entries before updating the trip.';
    } else {
      message =
        `Some per diem entries have status "${locked.status}" ` +
        'and cannot be recalculated automatically.';
    }
    // Manual, approved, and settlement-linked allowances cannot be regenerated as automatic suggestions.
    invariant(
      false,
      ErrorCode.PER_DIEM_LOCKED,
      `Cannot ${operation} this trip. Per diem ${locked.id} (${locked.date.toISOString().slice(0, 10)}): ${message}`,
      409,
    );
  }

  /** Legacy settlements must be corrected before changing load pay history. */
  private async assertNoLegacyLoadSettlement(
    tx: Transaction,
    a: Actor,
    tripId: string,
  ) {
    const settlementLine = await tx.settlementLineItem.findFirst({
      where: {
        companyId: a.companyId,
        load: {
          tripLoad_load: {
            some: {
              tripId,
              OR: [
                { status: { not: TripLoadStatus.REMOVED } },
                { executionStartedAt: { not: null } },
              ],
            },
          },
        },
      },
      select: { settlement: { select: { settlementNumber: true } } },
    });
    // Retained settlement lines are accounting evidence and must be explicitly corrected before changing their source work.
    invariant(
      !settlementLine,
      ErrorCode.SETTLEMENT_HISTORY,
      `Correct settlement ${settlementLine?.settlement.settlementNumber} before changing the driver or work dates.`,
      409,
    );
  }

  /** Reuse a policy for each distinct work date; validate all dates first. */
  private async updateCorrectionPayPolicies(
    tx: Transaction,
    a: Actor,
    tripId: string,
    old: TripWithPayPolicy,
    c: TripCorrection,
  ): Promise<string | null> {
    if (!c.driverId || !c.actualStart) {
      // Clearing a planning assignment invalidates its uncaptured pay terms, not its dates.
      if (c.loadPayAffected)
        await tx.tripLoad.updateMany({
          where: {
            companyId: a.companyId,
            tripId,
            status: { not: TripLoadStatus.REMOVED },
          },
          data: { payPolicyId: null },
        });
      return null;
    }
    if (
      !c.actualStart ||
      !(
        c.driverChanged ||
        c.startChanged ||
        (!old.payPolicyId &&
          (c.status === TripStatus.IN_PROGRESS ||
            c.status === TripStatus.COMPLETED))
      )
    )
      return old.payPolicyId;

    if (c.status === TripStatus.PLANNED && !old.payPolicyId) return null;
    const payPolicyId = (
      await policyAt(tx, a.companyId, c.driverId, c.actualStart)
    ).id;
    const links = await tx.tripLoad.findMany({
      where: {
        companyId: a.companyId,
        tripId,
        status: { not: TripLoadStatus.REMOVED },
      },
    });

    // Validate every link before auditing/updating the first one.
    const assignments = links.map((link) => {
      const sharedStart =
        !link.executionStartedAt ||
        link.executionStartedAt.getTime() ===
          (old.startedAt ?? old.startDate)?.getTime();
      const workDate =
        c.startChanged && sharedStart
          ? c.actualStart!
          : (link.executionStartedAt ?? c.actualStart!);
      // Work dates define historical pay eligibility and must remain consistent with the recorded execution interval.
      invariant(
        workDate >= c.actualStart! &&
          (c.status !== TripStatus.COMPLETED ||
            !c.actualEnd ||
            workDate <= c.actualEnd),
        ErrorCode.INVALID_TRIP_DATE,
        'A load execution time falls outside the corrected trip dates. Review the load assignment before changing these dates.',
        422,
      );
      return { link, sharedStart, workDate };
    });

    const policies = new Map<number, string>([
      [c.actualStart.getTime(), payPolicyId],
    ]);
    for (const { link, sharedStart, workDate } of assignments) {
      let policyId = policies.get(workDate.getTime());
      if (!policyId) {
        policyId = (await policyAt(tx, a.companyId, c.driverId, workDate)).id;
        policies.set(workDate.getTime(), policyId);
      }

      await this.audit.write(
        tx,
        a,
        'TripLoad',
        link.id,
        'PAY_TERMS_CORRECTED',
        {
          oldValue: JSON.parse(JSON.stringify(link)),
          newValue: {
            payPolicyId: policyId,
            workDate: workDate.toISOString(),
            driverId: c.driverId,
          },
        },
      );
      await tx.tripLoad.update({
        where: { companyId_id: { companyId: a.companyId, id: link.id } },
        data: {
          payPolicyId: policyId,
          ...((c.startChanged && sharedStart) || !link.executionStartedAt
            ? { executionStartedAt: c.actualStart }
            : {}),
        },
      });
    }
    return payPolicyId;
  }

  /** Recalculate generated earnings; use a Map instead of repeated .find(). */
  private async rebuildCorrectionEarnings(
    tx: Transaction,
    a: Actor,
    tripId: string,
    c: TripCorrection,
    previousEarnings: PreviousEarning[],
  ) {
    await earnTripPay(tx, a, this.audit, tripId);
    if (!c.loadPayAffected || !c.driverId || !c.actualStart) return;

    const completedLinks = await tx.tripLoad.findMany({
      where: {
        companyId: a.companyId,
        tripId,
        status: TripLoadStatus.COMPLETED,
      },
      select: {
        loadId: true,
        updatedAt: true,
        payPolicyId: true,
        load: { select: { deliveredAt: true } },
      },
    });

    // Preserve the old .find() behavior if multiple old entries share a load.
    const previousByLoad = new Map<string, PreviousEarning>();
    for (const earning of previousEarnings) {
      if (earning.loadId && !previousByLoad.has(earning.loadId)) {
        previousByLoad.set(earning.loadId, earning);
      }
    }

    for (const link of completedLinks) {
      if (!link.payPolicyId) continue;
      const previous = previousByLoad.get(link.loadId);
      const deliveredAt =
        previous?.earnedAt ??
        link.load.deliveredAt ??
        c.actualEnd ??
        link.updatedAt;
      const outOfBounds =
        (c.actualStart && deliveredAt < c.actualStart) ||
        (c.actualEnd && deliveredAt > c.actualEnd);
      const earningDate = outOfBounds
        ? (c.actualEnd ?? c.actualStart!)
        : deliveredAt;

      await earnLoadPay(tx, a, this.audit, tripId, link.loadId, earningDate);
    }
  }

  /** Human-readable warnings returned to the caller and written to the audit. */
  private tripCorrectionEffects(c: TripCorrection): string[] {
    return [
      ...(c.tripPayAffected
        ? [
            'Eligible earnings are recalculated using historical pay policies. Hourly approvals and salary periods remain independent.',
          ]
        : []),
      ...(c.statusChanged
        ? [
            'Trip dates, readings, deadhead miles, and linked Load statuses are retained. Completion values are provisional unless the trip is completed.',
          ]
        : []),
      ...(c.perDiemsAffected
        ? [
            'Automatic per diem suggestions are recalculated only for completed trips.',
          ]
        : []),
      ...(c.truckChanged || c.trailerChanged
        ? [
            'Existing fuel, expense, and maintenance records keep their original assets; review them separately.',
          ]
        : []),
      ...(c.mileageChanged || c.truckChanged
        ? [
            'Later verified odometers and the current truck reading are preserved. Correct the truck reading separately if the old reading was mistaken.',
          ]
        : []),
    ];
  }

  /**
   * Map the legacy date request to the unified trip correction workflow, preserving the same version checks and financial protections.
   */
  updateActualDates(a: Actor, id: string, input: TripActualDatesDto) {
    const { actualStartDate, actualEndDate, ...rest } = input;
    return this.update(a, id, {
      ...rest,
      startDate: actualStartDate,
      endDate: actualEndDate,
    });
  }

  /**
   * Correct readings through the shared audited workflow. Recalculate affected mileage pay while preserving protected settlements and later verified truck readings.
   */
  correctOdometers(a: Actor, id: string, input: TripOdometersDto) {
    return this.update(a, id, input);
  }

  private assertVersion(updatedAt: Date, expected?: Date) {
    // A stale record or changed assignment set must be reloaded to avoid overwriting another operator’s work.
    invariant(
      !expected || expected.getTime() === updatedAt.getTime(),
      ErrorCode.CONCURRENT_CHANGE,
      'This trip changed while you were editing. Reload it and review your correction again.',
      409,
    );
  }

  /**
   * Record an explicit delivery for a company-scoped trip assignment. Leave the Trip status unchanged and generate load pay only when historical driver terms were captured.
   */
  deliverLoad(a: Actor, tripId: string, loadId: string) {
    return this.db.transaction(async (tx) => {
      const link = found(
        await tx.tripLoad.findFirst({
          where: {
            companyId: a.companyId,
            tripId,
            loadId,
            status: { not: TripLoadStatus.REMOVED },
          },
          include: { trip: true, load: { include: loadLifecycleInclude } },
        }),
        'Trip load',
      );
      if (link.load.status === LoadStatus.DELIVERED) return link.load;
      // Receivable and settlement evidence cannot be replaced by a manual delivery assertion.
      assertEligible(loadLifecycle(link.load).changeAssignment);
      await tx.tripLoad.update({
        where: { companyId_id: { companyId: a.companyId, id: link.id } },
        data: { status: TripLoadStatus.COMPLETED },
      });
      const load = await tx.load.update({
        where: { companyId_id: { companyId: a.companyId, id: loadId } },
        data: { status: LoadStatus.DELIVERED, deliveredAt: new Date() },
      });
      // Planning and standalone delivery never invent historical driver pay terms.
      if (link.payPolicyId && link.trip.driverId)
        await earnLoadPay(tx, a, this.audit, tripId, loadId, load.deliveredAt!);
      await tx.trip.updateMany({
        where: { companyId: a.companyId, id: tripId },
        data: { updatedAt: new Date() },
      });
      await this.audit.write(tx, a, 'Load', loadId, 'DELIVER', {
        oldValue: {
          status: link.load.status,
          deliveredAt: link.load.deliveredAt?.toISOString() ?? null,
        },
        newValue: {
          tripId,
          status: load.status,
          deliveredAt: load.deliveredAt?.toISOString(),
        },
      });
      return load;
    });
  }

  /**
   * Delete a trip only after existing expense, fuel, per-diem, invoice, settlement, and earnings dependencies permit it. Preserve audit evidence and truck readings in the same transaction.
   */
  remove(a: Actor, id: string) {
    return this.db.transaction(async (tx) => {
      const trip = found(
        await tx.trip.findFirst({
          where: { companyId: a.companyId, id },
          include: tripLifecycleInclude,
        }),
        'Trip',
      );
      assertEligible(tripLifecycle(trip).delete);
      await removeGeneratedEarnings(
        tx,
        a,
        this.audit,
        { tripId: id },
        'Trip deleted',
      );
      await detachParentDocuments(tx, a, this.audit, 'tripId', id);
      // Only inactive, unprotected fuel references can be detached; accounting rows stay intact.
      await tx.fuelTransaction.updateMany({
        where: { companyId: a.companyId, tripId: id, deletedAt: { not: null } },
        data: { tripId: null },
      });
      if (
        trip.truckId &&
        (trip.startOdometer !== null || trip.endOdometer !== null)
      ) {
        const truck = found(
          await tx.truck.findFirst({
            where: { companyId: a.companyId, id: trip.truckId },
          }),
          'Truck',
        );
        const minimum = await minimumTruckOdometer(
          tx,
          a.companyId,
          trip.truckId,
          id,
        );
        assertEligible({
          allowed: !minimum || !!truck.currentOdometer?.gte(minimum),
          reasons:
            minimum &&
            (!truck.currentOdometer || truck.currentOdometer.lt(minimum))
              ? [
                  {
                    code: ErrorCode.INVALID_ODOMETER,
                    message: `Truck ${truck.unitNumber} has later retained readings of ${minimum.toString()} miles. Correct its current odometer or the conflicting source record before deleting this trip.`,
                    href: `/trucks/${truck.id}`,
                  },
                ]
              : [],
        });
        await this.audit.write(
          tx,
          a,
          'Truck',
          truck.id,
          'TRIP_DELETION_ODOMETER_RETAINED',
          {
            oldValue: {
              tripId: id,
              startOdometer: trip.startOdometer?.toString() ?? null,
              endOdometer: trip.endOdometer?.toString() ?? null,
            },
            newValue: {
              currentOdometer: truck.currentOdometer?.toString() ?? null,
              remainingMinimum: minimum?.toString() ?? null,
            },
          },
        );
      }
      const links = trip.tripLoad_trip;
      const releaseIds: string[] = [];
      for (const link of links) {
        if (
          link.status === TripLoadStatus.REMOVED ||
          !isOneOf(link.load.status, [
            LoadStatus.DISPATCHED,
            LoadStatus.PICKED_UP,
            LoadStatus.IN_TRANSIT,
          ])
        )
          continue;
        const other = await tx.tripLoad.count({
          where: {
            companyId: a.companyId,
            loadId: link.loadId,
            tripId: { not: id },
            status: { not: TripLoadStatus.REMOVED },
          },
        });
        if (!other) releaseIds.push(link.loadId);
      }

      await tx.tripLoad.deleteMany({
        where: { companyId: a.companyId, tripId: id },
      });
      if (releaseIds.length)
        await tx.load.updateMany({
          where: { companyId: a.companyId, id: { in: releaseIds } },
          data: { status: LoadStatus.AVAILABLE },
        });
      for (const link of links)
        await this.audit.write(tx, a, 'Load', link.loadId, 'REMOVE_DISPATCH', {
          oldValue: { tripId: id, status: link.load.status },
          newValue: {
            status: releaseIds.includes(link.loadId)
              ? LoadStatus.AVAILABLE
              : link.load.status,
          },
        });

      const result = await tx.trip.delete({
        where: { companyId_id: { companyId: a.companyId, id } },
      });

      if (trip.status === TripStatus.IN_PROGRESS)
        await this.syncAssetAvailability(tx, a, trip.truckId, trip.trailerId);
      await this.audit.write(tx, a, 'Trip', id, 'TRIP_DELETED', {
        oldValue: JSON.parse(JSON.stringify(trip)),
        newValue: {
          releasedLoads: releaseIds.length,
          odometerPreserved: true,
          deliveredLoadStatusesPreserved: true,
        },
      });
      return result;
    });
  }

  /**
   * Record aborted work through the shared status workflow. Preserve assignments, Load statuses, dates, and readings unless replacement values were explicitly provided.
   */
  cancel(a: Actor, id: string, input: CancelTripDto) {
    return this.db.transaction(async (tx) => {
      const trip = found(
        await tx.trip.findFirst({ where: { companyId: a.companyId, id } }),
        'Trip',
      );
      // Cancellation records aborted work without erasing delivery, expense, or assignment history.
      invariant(
        activeTrips.includes(trip.status),
        ErrorCode.INVALID_STATE,
        'Only planned or in-progress trips can be cancelled. Correct completed work through Edit Trip.',
        422,
      );
      return (
        await this.correctInTransaction(tx, a, id, {
          ...input,
          status: TripStatus.CANCELLED,
        })
      ).trip;
    });
  }

  private validateDeadhead(
    value: string | ReturnType<typeof decimal> | null | undefined,
    start?: string | ReturnType<typeof decimal> | null,
    end?: string | ReturnType<typeof decimal> | null,
  ) {
    if (value == null) return null;
    // Reject incomplete or inconsistent operator input before it can become operational or accounting evidence.
    invariant(
      /^(0|[1-9][0-9]{0,9})(\.[0-9]{1,2})?$/.test(value.toString()),
      ErrorCode.VALIDATION_ERROR,
      'Deadhead miles must be nonnegative with at most two decimal places.',
      422,
    );
    const miles = decimal(value);
    // Reject incomplete or inconsistent operator input before it can become operational or accounting evidence.
    invariant(
      start == null ||
        end == null ||
        miles.lte(decimal(end).minus(decimal(start))),
      ErrorCode.VALIDATION_ERROR,
      'Deadhead miles cannot exceed actual trip miles.',
      422,
    );
    return miles;
  }

  private async syncAssetAvailability(
    tx: Transaction,
    a: Actor,
    truckId: string | null,
    trailerId?: string | null,
  ) {
    for (const [kind, id] of [
      ['truck', truckId],
      ['trailer', trailerId],
    ] as const) {
      if (!id) continue;
      const active = await tx.trip.findFirst({
        where: {
          companyId: a.companyId,
          [kind === 'truck' ? 'truckId' : 'trailerId']: id,
          status: TripStatus.IN_PROGRESS,
        },
        select: { id: true },
      });
      const update = {
        where: {
          companyId: a.companyId,
          id,
          status: {
            in: [
              AssetStatus.AVAILABLE,
              AssetStatus.ASSIGNED,
              AssetStatus.IN_TRANSIT,
            ],
          },
        },
        data: {
          status: active ? AssetStatus.IN_TRANSIT : AssetStatus.AVAILABLE,
        },
      };
      if (kind === 'truck') await tx.truck.updateMany(update);
      else await tx.trailer.updateMany(update);
    }
  }

  private async validateExecutionHistory(
    tx: Transaction,
    a: Actor,
    assets: {
      truckId: string | null;
      driverId: string | null;
      trailerId?: string | null;
    },
    id: string,
    startDate: Date,
    endDate: Date | null,
    start?: ReturnType<typeof decimal>,
    end?: ReturnType<typeof decimal>,
    openEnded = !endDate,
  ) {
    await this.validateOverlap(
      tx,
      a,
      assets.truckId!,
      id,
      startDate,
      endDate ?? startDate,
      start,
      end ?? start,
      openEnded,
    );
    const conflict = await tx.trip.findFirst({
      where: {
        companyId: a.companyId,
        id: { not: id },
        OR: [
          { driverId: assets.driverId },
          ...(assets.trailerId ? [{ trailerId: assets.trailerId }] : []),
        ],
        status: { in: [TripStatus.IN_PROGRESS, TripStatus.COMPLETED] },
        startedAt: !openEnded && endDate ? { lt: endDate } : { not: null },
        AND: [
          {
            OR: [
              { status: TripStatus.IN_PROGRESS },
              { endDate: null },
              { endDate: { gt: startDate } },
            ],
          },
        ],
      },
      select: { tripNumber: true },
    });
    // One resource cannot perform overlapping executions; provisional planning values do not reserve execution time.
    invariant(
      !conflict,
      ErrorCode.TRIP_OVERLAP,
      `Driver or trailer history overlaps ${conflict?.tripNumber}. Correct the assignment or dates first.`,
      422,
    );
  }

  private validateDate(date: Date | null | undefined, label: string) {
    // Work dates define historical pay eligibility and must remain consistent with the recorded execution interval.
    invariant(
      date instanceof Date && Number.isFinite(date.getTime()),
      ErrorCode.INVALID_TRIP_DATE,
      `${label} date is required and must be valid.`,
      422,
    );
  }

  private validateOdometer(
    value: string | ReturnType<typeof decimal> | null | undefined,
    label: 'Start' | 'End',
  ) {
    invariant(
      value != null &&
        /^(0|[1-9][0-9]{0,11})(\.[0-9]{1,2})?$/.test(value.toString()),
      label === 'Start'
        ? ErrorCode.INVALID_START_ODOMETER
        : ErrorCode.INVALID_END_ODOMETER,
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
      ErrorCode.INVALID_END_ODOMETER,
      'End odometer cannot be lower than the trip start odometer.',
      422,
    );
    this.validateDate(startDate, 'Start');
    this.validateDate(endDate, 'End');
    invariant(
      endDate! >= startDate!,
      ErrorCode.INVALID_END_DATE,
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
    openEnded = false,
  ) {
    const overlap = await tx.trip.findFirst({
      where: {
        companyId: a.companyId,
        truckId,
        id: { not: id },
        status: { in: [TripStatus.IN_PROGRESS, TripStatus.COMPLETED] },
        startedAt: { not: null },
        OR: [
          {
            startedAt: openEnded ? { not: null } : { lt: endDate },
            OR: [
              { status: TripStatus.IN_PROGRESS },
              { endDate: null },
              { endDate: { gt: startDate } },
            ],
          },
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
    // One resource cannot perform overlapping executions; provisional planning values do not reserve execution time.
    invariant(
      !overlap,
      ErrorCode.TRIP_OVERLAP,
      `Trip dates or odometers conflict with ${overlap?.tripNumber}. Correct that trip or these readings before saving.`,
      422,
    );
    if (start && end) {
      // Fuel and maintenance are independent observations, including later verified readings.
      // Date-only records on the boundary day cannot establish within-day ordering.
      const firstDay = new Date(startDate.toISOString().slice(0, 10));
      const afterLastDay = new Date(endDate.toISOString().slice(0, 10));
      afterLastDay.setUTCDate(afterLastDay.getUTCDate() + 1);
      const fuel = await tx.fuelTransaction.findFirst({
        where: {
          companyId: a.companyId,
          truckId,
          deletedAt: null,
          OR: [
            { date: { lt: firstDay }, odometer: { gt: start } },
            { date: { gte: afterLastDay }, odometer: { lt: end } },
          ],
        },
      });
      const maintenance = await tx.maintenanceRecord.findFirst({
        where: {
          companyId: a.companyId,
          truckId,
          deletedAt: null,
          OR: [
            { serviceDate: { lt: firstDay }, odometer: { gt: start } },
            { serviceDate: { gte: afterLastDay }, odometer: { lt: end } },
          ],
        },
      });
      // Nonnegative, chronological readings protect mileage-based compensation and the truck’s retained history.
      invariant(
        !fuel && !maintenance,
        ErrorCode.INVALID_ODOMETER,
        `These readings conflict with ${fuel ? 'fuel purchase ' + fuel.id : 'maintenance record ' + maintenance?.id}. Review that observation or correct these trip readings first.`,
        409,
      );
    }
  }

  private async financials(a: Actor, rows: RecordRow[]) {
    const result: Record<string, unknown> = {};

    const tripIds: string[] = rows.map((r) => r.id);
    for (const summary of await this.profits.trips(a, [...new Set(tripIds)])) {
      result['trip:' + summary.tripId] = summary;
    }

    return result;
  }

  /**
   * Read one company-scoped trip with current assignments and financial summaries. Nullable resources are valid for planning records.
   */
  detail(a: Actor, id: string) {
    return readDetail(
      this.db.trip,
      { ...tripWhere(a, new ListQuery()), id },
      {
        ...tripReadOptions,
        include: {
          ...tripReadOptions.include,
          tripLoad_trip: {
            where: { status: { not: TripLoadStatus.REMOVED } },
            include: { load: true },
            orderBy: { sequence: 'asc' },
          },
        },
        financialKey: 'trip',
        financials: (rows: RecordRow[]) => this.financials(a, rows),
      },
    );
  }

  /**
   * Aggregate matching company trips. Count only IN_PROGRESS execution as active and exclude provisional completion readings from mileage totals.
   */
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
      active: rows.filter((r) => r.status === TripStatus.IN_PROGRESS).length,
      miles: Number(sum(summaries.map((r) => r.totalMiles ?? 0))),
      margin: Number(sum(summaries.map((r) => r.margin))),
    };
  }
}

class CorrectionPreview extends Error {
  constructor(readonly result: unknown) {
    super('Correction preview rollback');
  }
}
