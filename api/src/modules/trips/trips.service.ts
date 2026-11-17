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
import {
  captureTripPay,
  policyAt,
  earnTripPay,
  earnLoadPay,
} from '../fleet/driver-pay.js';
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
  truckId: string;
  driverId: string;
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
  plannedChanged: boolean;
  perDiemsAffected: boolean;
  loadPayAffected: boolean;
  tripPayAffected: boolean;
  reason: string;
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

  list(a: Actor, q: ListQuery) {
    return readPage(this.db.trip, tripWhere(a, q), q, {
      ...tripReadOptions,
      financialKey: 'trip',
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
        plannedStartDate: input.startDate,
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
    allowAssignedAssets = false,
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
    const availableStatuses: AssetStatus[] = allowAssignedAssets
      ? [AssetStatus.AVAILABLE, AssetStatus.ASSIGNED, AssetStatus.IN_TRANSIT]
      : [AssetStatus.AVAILABLE];
    invariant(
      availableStatuses.includes(truck.status) &&
        driver.status === DriverStatus.ACTIVE,
      ErrorCode.ASSET_UNAVAILABLE,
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
        availableStatuses.includes(trailer.status),
        ErrorCode.ASSET_UNAVAILABLE,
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
      ErrorCode.ASSET_UNAVAILABLE,
      `The ${busy?.truckId === input.truckId ? 'truck' : busy?.driverId === input.driverId ? 'driver' : 'trailer'} is already assigned to active trip ${busy?.tripNumber}. Resolve that assignment before continuing.`,
    );
  }

  startTrip(a: Actor, id: string, input: StartTripDto) {
    return this.db.transaction(async (tx) => {
      const trip = found(
        await tx.trip.findFirst({
          where: { companyId: a.companyId, id },
        }),
        'Trip',
      );
      invariant(
        isOneOf(trip.status, [TripStatus.PLANNED, TripStatus.DISPATCHED]),
        ErrorCode.INVALID_STATE,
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
        ErrorCode.INVALID_START_ODOMETER,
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
          status: { in: [TripStatus.COMPLETED, TripStatus.CANCELLED] },
          startedAt: { not: null },
          endDate: { gt: startDate },
        },
      });
      invariant(
        !previous,
        ErrorCode.TRIP_OVERLAP,
        'Start date overlaps a later completed trip for this truck.',
        422,
      );
      await captureTripPay(tx, a, id, startDate);
      const updated = await tx.trip.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: {
          startDate,
          startedAt: startDate,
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
        data: {
          status: TripLoadStatus.IN_PROGRESS,
          executionStartedAt: startDate,
        },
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
        await tx.trip.findFirst({
          where: { companyId: a.companyId, id },
        }),
        'Trip',
      );
      invariant(
        trip.status === TripStatus.IN_PROGRESS,
        ErrorCode.INVALID_STATE,
        'Start the trip before completing it.',
      );
      this.assertVersion(trip.updatedAt, input.expectedUpdatedAt);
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
        invariant(
          Object.values(TripLoadOutcome).includes(outcome),
          ErrorCode.VALIDATION_ERROR,
          'Invalid load outcome.',
          422,
        );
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
        invariant(
          outcome === TripLoadOutcome.DELIVERED ||
            (!alreadyDelivered && link.status !== TripLoadStatus.COMPLETED),
          ErrorCode.INVALID_STATE,
          `Load ${link.load.loadNumber} already has a recorded delivery. Correct that load separately before changing its delivery outcome.`,
        );
        // Completing a reopened trip must not rewrite delivery dates or regenerate load pay.
        if (alreadyDelivered && link.status === TripLoadStatus.COMPLETED)
          continue;
        if (outcome === TripLoadOutcome.NOT_PICKED_UP) {
          assertEligible(loadLifecycle(link.load).delete);
          await removeGeneratedEarnings(
            tx,
            a,
            this.audit,
            { loadId: link.loadId },
            'Trip completion: not picked up',
          );
          await tx.tripLoad.delete({
            where: { companyId_id: { companyId: a.companyId, id: link.id } },
          });
          await tx.load.update({
            where: {
              companyId_id: { companyId: a.companyId, id: link.loadId },
            },
            data: { status: LoadStatus.AVAILABLE },
          });
        } else {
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
          if (
            !isOneOf(link.load.status, [LoadStatus.INVOICED, LoadStatus.PAID])
          )
            await tx.load.update({
              where: {
                companyId_id: { companyId: a.companyId, id: link.loadId },
              },
              data: { status: LoadStatus.DELIVERED },
            });
          await earnLoadPay(tx, a, this.audit, id, link.loadId, input.endDate);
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
      await earnTripPay(tx, a, this.audit, id);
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
    return this.db.transaction(
      async (tx) => (await this.correctInTransaction(tx, a, id, input)).trip,
    );
  }

  reopen(a: Actor, id: string) {
    return this.db.transaction(async (tx) => {
      const trip = found(
        await tx.trip.findFirst({ where: { companyId: a.companyId, id } }),
        'Trip',
      );
      invariant(
        trip.status === TripStatus.COMPLETED,
        ErrorCode.INVALID_STATE,
        'Only completed trips can be reopened.',
      );
      this.validateDate(trip.startDate, 'Actual start');
      this.validateOdometer(trip.startOdometer, 'Start');
      await this.validateAssets(tx, a.companyId, trip, id, true);
      // Reopening creates an open-ended interval from the original actual start.
      // Later completed work cannot share that truck, driver, or trailer either.
      const overlap = await tx.trip.findFirst({
        where: {
          companyId: a.companyId,
          id: { not: id },
          OR: [
            { truckId: trip.truckId },
            { driverId: trip.driverId },
            ...(trip.trailerId ? [{ trailerId: trip.trailerId }] : []),
          ],
          AND: [
            {
              OR: [
                { startedAt: { not: null } },
                { startOdometer: { not: null } },
              ],
            },
            { OR: [{ endDate: null }, { endDate: { gt: trip.startDate! } }] },
          ],
        },
        select: { tripNumber: true },
      });
      invariant(
        !overlap,
        ErrorCode.TRIP_OVERLAP,
        `Reopening would overlap trip ${overlap?.tripNumber}. Correct the truck, driver, or trailer history before reopening.`,
      );
      await this.assertPerDiemsCanRegenerate(tx, a, id, 'reopen');
      const earnings = await removeGeneratedEarnings(
        tx,
        a,
        this.audit,
        {
          tripId: id,
          OR: [
            { sourceKey: `trip:${id}` },
            // Legacy mileage pay may have a load source; its policy still depends on completion.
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
        },
        'Trip reopened: completion-dependent pay invalidated',
      );
      await this.perDiems.clearSuggestions(tx, a, id);
      const updated = await tx.trip.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: {
          status: TripStatus.IN_PROGRESS,
          endDate: null,
          endOdometer: null,
        },
      });
      await this.audit.write(tx, a, 'Trip', id, 'TRIP_REOPENED', {
        oldValue: {
          status: trip.status,
          startDate: trip.startDate!.toISOString(),
          startOdometer: trip.startOdometer!.toString(),
          endDate: trip.endDate?.toISOString() ?? null,
          endOdometer: trip.endOdometer?.toString() ?? null,
          actualMiles: calculateTripMiles(trip)?.toString() ?? null,
        },
        newValue: {
          status: updated.status,
          endDate: null,
          endOdometer: null,
          actualMiles: null,
          removedEarningIds: earnings.map((earning) => earning.id),
        },
      });
      return { ...updated, actualMiles: calculateTripMiles(updated) };
    });
  }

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

  /**
   * Replace correctInTransaction() with this method and add the private helpers
   * INSIDE your existing TripsService class.
   *
   * Add the two type aliases below OUTSIDE the class (near your imports).
   * Keep your existing imports and methods: validateAssets, validateOverlap,
   * validateOdometer, validateEnd, advanceOdometer, assertVersion, etc.
   *
   * Existing dependencies required:
   *   Prisma, PayMethod, PerDiemStatus, PerDiemPolicySource,
   *   Transaction, Actor, UpdateTripDto, ErrorCode, TripStatus,
   *   TripLoadStatus, activeTrips, found, invariant, isOneOf,
   *   validateReferences, removeGeneratedEarnings, policyAt,
   *   earnTripPay, earnLoadPay.
   */

  // ---------- Methods to place inside TripsService ----------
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
    await this.validateTripCorrection(tx, a, id, old, input, change);
    if (change.perDiemsAffected) {
      await this.assertPerDiemsCanRegenerate(tx, a, id);
    }
    if (change.loadPayAffected) {
      await this.assertNoLegacyLoadSettlement(tx, a, id);
    }

    // Generated earnings must be removed before new ones are calculated.
    const affected: Prisma.DriverEarningWhereInput = {
      tripId: id,
      ...(change.loadPayAffected ? {} : { loadId: null }),
    };
    const previousEarnings = change.tripPayAffected
      ? await removeGeneratedEarnings(
          tx,
          a,
          this.audit,
          affected,
          change.reason || 'Trip correction',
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
        status: input.status,
        ...(change.plannedChanged
          ? {
              plannedStartDate: input.startDate,
              ...(!change.actualStart ? { startDate: input.startDate } : {}),
            }
          : {}),
        ...(change.startChanged
          ? { startedAt: change.actualStart, startDate: change.actualStart }
          : {}),
        ...(change.endChanged ? { endDate: change.actualEnd } : {}),
        ...(change.mileageChanged
          ? { startOdometer: change.start, endOdometer: change.end }
          : {}),
      },
    });

    // Keep pay and per-diem generation in the same transaction.
    if (change.tripPayAffected) {
      await this.rebuildCorrectionEarnings(tx, a, id, change, previousEarnings);
    }
    if (change.perDiemsAffected) {
      await this.perDiems.generateInTransaction(tx, a, id, {
        automatic: true,
        regenerate: true,
      });
    }
    if (
      (change.mileageChanged || change.truckChanged) &&
      (change.end ?? change.start)
    ) {
      await this.advanceOdometer(
        tx,
        a,
        change.truckId,
        (change.end ?? change.start)!,
      );
    }

    const effects = this.tripCorrectionEffects(change);
    await this.audit.write(tx, a, 'Trip', id, 'UPDATE', {
      oldValue: JSON.parse(JSON.stringify(old)),
      newValue: {
        ...JSON.parse(JSON.stringify(trip)),
        reason: change.reason,
        effects,
      },
    });

    return {
      trip,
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
    invariant(
      !input.status ||
        input.status === old.status ||
        (old.status === TripStatus.PLANNED &&
          input.status === TripStatus.DISPATCHED),
      ErrorCode.TRIP_WORKFLOW_REQUIRED,
      'Use the dedicated execution workflow to change trip status.',
      422,
    );

    const truckId = input.truckId ?? old.truckId;
    const driverId = input.driverId ?? old.driverId;
    const trailerId = input.removeTrailer
      ? null
      : (input.trailerId ?? old.trailerId);
    const previousStart =
      old.startedAt ??
      (old.startOdometer !== null || old.status === TripStatus.COMPLETED
        ? old.startDate
        : null);
    const actualStart = input.actualStartDate ?? previousStart;
    const actualEnd = input.actualEndDate ?? old.endDate;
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
    const startChanged = actualStart?.getTime() !== previousStart?.getTime();
    const endChanged = actualEnd?.getTime() !== old.endDate?.getTime();
    const datesChanged = startChanged || endChanged;
    const mileageChanged =
      start?.toString() !== old.startOdometer?.toString() ||
      end?.toString() !== old.endOdometer?.toString();
    const plannedChanged =
      input.startDate !== undefined &&
      input.startDate.getTime() !== old.plannedStartDate?.getTime();
    const consequential =
      driverChanged ||
      truckChanged ||
      trailerChanged ||
      datesChanged ||
      mileageChanged ||
      plannedChanged;
    const reason = input.correctionReason?.trim() ?? '';

    invariant(
      old.status !== TripStatus.COMPLETED ||
        !consequential ||
        reason.length > 0,
      ErrorCode.VALIDATION_ERROR,
      'Provide a correction reason for changes to a completed trip.',
      422,
    );
    invariant(
      (!datesChanged && !mileageChanged) ||
        !!old.startedAt ||
        old.startOdometer !== null ||
        old.status === TripStatus.COMPLETED,
      ErrorCode.TRIP_WORKFLOW_REQUIRED,
      'Start the trip before recording actual dates or odometers.',
      422,
    );
    invariant(
      old.status !== TripStatus.IN_PROGRESS ||
        (input.actualEndDate === undefined && input.endOdometer === undefined),
      ErrorCode.TRIP_WORKFLOW_REQUIRED,
      'Record the end date and odometer through Complete Trip.',
      422,
    );

    const perDiemsAffected = driverChanged || datesChanged;
    const loadPayAffected = driverChanged || startChanged;
    const tripPayAffected =
      driverChanged ||
      datesChanged ||
      (mileageChanged &&
        (!old.payPolicy || old.payPolicy.method === PayMethod.PER_MILE));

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
      plannedChanged,
      perDiemsAffected,
      loadPayAffected,
      tripPayAffected,
      reason,
    };
  }

  /** Validate asset assignments and overlapping work before any writes. */
  private async validateTripCorrection(
    tx: Transaction,
    a: Actor,
    id: string,
    old: TripWithPayPolicy,
    input: UpdateTripDto,
    c: TripCorrection,
  ) {
    if (
      c.driverChanged ||
      c.truckChanged ||
      c.trailerChanged ||
      c.plannedChanged
    ) {
      if (activeTrips.includes(old.status)) {
        await this.validateAssets(
          tx,
          a.companyId,
          { truckId: c.truckId, driverId: c.driverId, trailerId: c.trailerId },
          id,
        );
      } else {
        await validateReferences(
          tx,
          a.companyId,
          {
            truckId: c.truckId,
            driverId: c.driverId,
            trailerId: c.trailerId ?? undefined,
          },
          {
            existing: {
              truckId: old.truckId,
              driverId: old.driverId,
              trailerId: old.trailerId ?? undefined,
            },
          },
        );
      }
    }

    if (input.startDate) this.validateDate(input.startDate, 'Planned start');
    if (
      !c.actualStart ||
      !(
        c.datesChanged ||
        c.mileageChanged ||
        c.truckChanged ||
        c.driverChanged ||
        c.trailerChanged
      )
    )
      return;

    if (c.actualEnd) {
      this.validateEnd(
        this.validateOdometer(c.start, 'Start'),
        this.validateOdometer(c.end, 'End'),
        c.actualStart,
        c.actualEnd,
      );
    }

    const through = c.actualEnd ?? new Date();
    await this.validateOverlap(
      tx,
      a,
      c.truckId,
      id,
      c.actualStart,
      through,
      c.start ?? undefined,
      c.end ?? c.start ?? undefined,
    );

    const conflict = await tx.trip.findFirst({
      where: {
        companyId: a.companyId,
        id: { not: id },
        OR: [
          { driverId: c.driverId },
          ...(c.trailerId ? [{ trailerId: c.trailerId }] : []),
        ],
        startedAt: { lt: through },
        AND: [{ OR: [{ endDate: null }, { endDate: { gt: c.actualStart } }] }],
      },
      select: { tripNumber: true },
    });
    invariant(
      !conflict,
      ErrorCode.TRIP_OVERLAP,
      `Driver or trailer history overlaps ${conflict?.tripNumber}. Correct the assignment or actual dates first.`,
      422,
    );
  }

  /** Approved, manual, or settled per diems must not be regenerated. */
  private async assertPerDiemsCanRegenerate(
    tx: Transaction,
    a: Actor,
    tripId: string,
    operation: 'update' | 'reopen' = 'update',
  ) {
    const locked = await tx.perDiemEntry.findFirst({
      where: {
        companyId: a.companyId,
        tripId,
        // Manual daily entries do not depend on a trip's completion boundary.
        ...(operation === 'reopen'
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
    if (
      !c.actualStart ||
      !(
        c.driverChanged ||
        c.startChanged ||
        (!old.payPolicyId && c.tripPayAffected)
      )
    )
      return old.payPolicyId;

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
      invariant(
        workDate >= c.actualStart! && (!c.actualEnd || workDate <= c.actualEnd),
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
            reason: c.reason,
          },
        },
      );
      await tx.tripLoad.update({
        where: { companyId_id: { companyId: a.companyId, id: link.id } },
        data: {
          payPolicyId: policyId,
          ...(c.startChanged && sharedStart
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
    if (!c.loadPayAffected) return;

    const completedLinks = await tx.tripLoad.findMany({
      where: {
        companyId: a.companyId,
        tripId,
        status: TripLoadStatus.COMPLETED,
      },
      select: { loadId: true, updatedAt: true },
    });

    // Preserve the old .find() behavior if multiple old entries share a load.
    const previousByLoad = new Map<string, PreviousEarning>();
    for (const earning of previousEarnings) {
      if (earning.loadId && !previousByLoad.has(earning.loadId)) {
        previousByLoad.set(earning.loadId, earning);
      }
    }

    for (const link of completedLinks) {
      const previous = previousByLoad.get(link.loadId);
      const deliveredAt = previous?.earnedAt ?? c.actualEnd ?? link.updatedAt;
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
      ...(c.perDiemsAffected
        ? ['Automatic per diem suggestions are regenerated.']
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

  updateActualDates(a: Actor, id: string, input: TripActualDatesDto) {
    return this.update(a, id, input);
  }

  correctOdometers(a: Actor, id: string, input: TripOdometersDto) {
    return this.update(a, id, input);
  }

  private assertVersion(updatedAt: Date, expected?: Date) {
    invariant(
      !expected || expected.getTime() === updatedAt.getTime(),
      ErrorCode.CONCURRENT_CHANGE,
      'This trip changed while you were editing. Reload it and review your correction again.',
      409,
    );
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
          include: { trip: true, load: true },
        }),
        'In-progress trip load',
      );
      invariant(
        isOneOf(link.trip.status, [
          TripStatus.IN_PROGRESS,
          TripStatus.COMPLETED,
        ]),
        ErrorCode.INVALID_STATE,
        'Start the trip before confirming delivery.',
      );
      invariant(
        link.load.status === LoadStatus.IN_TRANSIT ||
          link.load.status === LoadStatus.PICKED_UP,
        ErrorCode.INVALID_STATE,
        'Only active hauled loads can be delivered.',
      );
      await tx.tripLoad.update({
        where: { companyId_id: { companyId: a.companyId, id: link.id } },
        data: { status: TripLoadStatus.COMPLETED },
      });
      const load = await tx.load.update({
        where: { companyId_id: { companyId: a.companyId, id: loadId } },
        data: { status: LoadStatus.DELIVERED },
      });
      await earnLoadPay(tx, a, this.audit, tripId, loadId, new Date());
      await tx.trip.updateMany({
        where: { companyId: a.companyId, id: tripId },
        data: { updatedAt: new Date() },
      });
      await this.audit.write(tx, a, 'Load', loadId, 'DELIVER', {
        newValue: { tripId },
      });
      return load;
    });
  }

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
      if (trip.startOdometer !== null || trip.endOdometer !== null) {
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

  cancel(a: Actor, id: string, input: CancelTripDto) {
    return this.db.transaction(async (tx) => {
      const trip = found(
        await tx.trip.findFirst({
          where: { companyId: a.companyId, id },
          include: tripLifecycleInclude,
        }),
        'Trip',
      );
      invariant(
        activeTrips.includes(trip.status),
        ErrorCode.INVALID_STATE,
        'Only planned, dispatched, or in-progress trips can be cancelled.',
      );
      assertEligible(tripLifecycle(trip).cancel);
      const started =
        trip.startedAt !== null ||
        trip.startOdometer !== null ||
        trip.status === TripStatus.IN_PROGRESS;
      let end: ReturnType<typeof decimal> | undefined;
      if (started) {
        const start = this.validateOdometer(trip.startOdometer, 'Start');
        end = this.validateOdometer(input.endOdometer, 'End');
        this.validateEnd(start, end, trip.startDate, input.endDate ?? null);
        await this.validateOverlap(
          tx,
          a,
          trip.truckId,
          id,
          trip.startDate!,
          input.endDate!,
          start,
          end,
        );
        await this.advanceOdometer(tx, a, trip.truckId, end);
      } else
        invariant(
          input.endDate === undefined && input.endOdometer === undefined,
          ErrorCode.TRIP_NOT_STARTED,
          'An unstarted trip has no actual end date or odometer.',
          422,
        );
      // Completed deliveries remain completed and retain revenue and pay eligibility.
      const activeAssignments = trip.tripLoad_trip.filter((link) =>
        isOneOf(link.status, [
          TripLoadStatus.ASSIGNED,
          TripLoadStatus.DISPATCHED,
          TripLoadStatus.IN_PROGRESS,
        ]),
      );

      await tx.tripLoad.deleteMany({
        where: {
          companyId: a.companyId,
          tripId: id,
          id: { in: activeAssignments.map((link) => link.id) },
        },
      });

      for (const assignment of activeAssignments) {
        const result = await tx.load.updateMany({
          where: {
            companyId: a.companyId,
            id: assignment.loadId,
            status: {
              in: [
                LoadStatus.DISPATCHED,
                LoadStatus.PICKED_UP,
                LoadStatus.IN_TRANSIT,
              ],
            },
          },
          data: { status: LoadStatus.AVAILABLE },
        });
        await this.audit.write(
          tx,
          a,
          'Load',
          assignment.loadId,
          'TRIP_ASSIGNMENT_CLOSED',
          {
            oldValue: { tripId: id, status: assignment.status },
            newValue: {
              assignmentStatus: TripLoadStatus.REMOVED,
              released: result.count > 0,
            },
          },
        );
      }
      const result = await tx.trip.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: {
          status: TripStatus.CANCELLED,
          cancelledAt: new Date(),
          cancelledByUserId: a.id,
          ...(started ? { endDate: input.endDate, endOdometer: end } : {}),
        },
      });
      await this.audit.write(tx, a, 'Trip', id, 'TRIP_CANCELLED', {
        oldValue: { status: trip.status },
        newValue: {
          status: result.status,
          releasedLoads: activeAssignments.length,
          endDate: result.endDate?.toISOString() ?? null,
          endOdometer: result.endOdometer?.toString() ?? null,
        },
      });
      return { ...result, actualMiles: calculateTripMiles(result) };
    });
  }

  private validateDate(date: Date | null | undefined, label: string) {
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
  ) {
    const overlap = await tx.trip.findFirst({
      where: {
        companyId: a.companyId,
        truckId,
        id: { not: id },
        startedAt: { not: null },
        OR: [
          {
            startedAt: { lt: endDate },
            OR: [{ endDate: null }, { endDate: { gt: startDate } }],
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

class CorrectionPreview extends Error {
  constructor(readonly result: unknown) {
    super('Correction preview rollback');
  }
}
