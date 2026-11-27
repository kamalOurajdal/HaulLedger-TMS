import { isDeepStrictEqual } from 'node:util';
import { earnLoadPay } from '../fleet/driver-pay.js';
import { removeGeneratedEarnings } from '../fleet/driver-earnings.lifecycle.js';
import { detachParentDocuments } from '../documents/document-parent-deletion.js';
import { ErrorCode } from '../../common/domain/error-code.js';
import { consumeInbox } from '../inbox/consume-inbox.js';
import { assertEligible } from '../../common/domain/lifecycle.js';
import { loadLifecycle, loadLifecycleInclude } from './loads.lifecycle.js';
import { Inject, Injectable } from '@nestjs/common';
import { found, invariant } from '../../common/domain/domain-error.js';
import { isOneOf } from '../../common/domain/enum-values.js';
import { positive } from '../../common/domain/money.js';
import { validateCommercialStops } from '../../common/domain/route.js';
import { ListQuery } from '../../common/query/list-query.dto.js';
import {
  aggregateMetrics,
  readDetail,
  readPage,
} from '../../common/query/read-model.js';
import { settlementTotals } from '../../common/domain/finance.js';
import { AuditService } from '../../database/audit.service.js';
import {
  PrismaService,
  type Transaction,
} from '../../database/prisma.service.js';
import { validateReferences } from '../../database/references.js';
import { SequenceService } from '../../database/sequence.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { Actor } from '../auth/actor.js';
import { SettlementStatus } from '../settlements/settlements.enums.js';
import { TripLoadStatus, TripStatus } from '../trips/trips.enums.js';
import { CreateLoadDto, LoadStopDto, UpdateLoadDto } from './loads.dto.js';
import { LoadStatus } from './loads.enums.js';
import { loadReadOptions, loadWhere } from './loads.read-model.js';
@Injectable()
export class LoadsService {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(SequenceService) private readonly numbers: SequenceService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}
  /**
   * List company-scoped loads with operational status, delivery date, and current assignment information.
   */
  list(a: Actor, q: ListQuery) {
    return readPage(this.db.load, loadWhere(a, q), q, {
      ...loadReadOptions,
    });
  }

  /**
   * Create freight with an editable operational status and audited delivery date. A standalone delivery needs no Trip and produces no trip-based driver earnings.
   */
  create(a: Actor, input: CreateLoadDto) {
    return this.db.transaction(async (tx) => {
      this.validate(input);
      await validateReferences(tx, a.companyId, input);
      const { stops, sourceInboxId, ...values } = input;
      const load = await tx.load.create({
        data: {
          ...values,
          status: input.status ?? LoadStatus.AVAILABLE,
          deliveredAt:
            input.status === LoadStatus.DELIVERED
              ? (input.deliveredAt ?? new Date())
              : input.deliveredAt,
          ...(input.status === LoadStatus.CANCELLED
            ? { cancelledAt: new Date(), cancelledByUserId: a.id }
            : {}),
          companyId: a.companyId,
          loadNumber: await this.numbers.next(tx, a.companyId, 'load'),
        },
      });
      await tx.loadStop.createMany({
        data: this.stopRows(a.companyId, load.id, stops),
      });
      await consumeInbox(tx, a, sourceInboxId, { loadId: load.id });
      await this.audit.write(tx, a, 'Load', load.id, 'CREATE', {
        newValue: {
          loadNumber: load.loadNumber,
          rate: load.rate.toString(),
          status: load.status,
          deliveredAt: load.deliveredAt?.toISOString() ?? null,
        },
      });
      return {
        ...load,
        stops: await tx.loadStop.findMany({
          where: { companyId: a.companyId, loadId: load.id },
          orderBy: { sequence: 'asc' },
        }),
      };
    });
  }

  /**
   * Update operational status and commercial fields in a serializable transaction. Reject stale edits and protected invoice/settlement changes; replace only affected unsettled earnings without changing Trip status.
   */
  update(a: Actor, id: string, input: UpdateLoadDto) {
    return this.db.transaction(async (tx) => {
      const old = found(
        await tx.load.findFirst({
          where: { companyId: a.companyId, id },
          include: {
            ...loadLifecycleInclude,
            loadStop_load: { orderBy: { sequence: 'asc' } },
          },
        }),
        'Load',
      );
      // Reject stale form submissions so an operator cannot overwrite a concurrent delivery or rate correction.
      invariant(
        !input.expectedUpdatedAt ||
          input.expectedUpdatedAt.getTime() === old.updatedAt.getTime(),
        ErrorCode.CONCURRENT_CHANGE,
        'This load changed while you were editing. Reload it before saving.',
        409,
      );
      const status = input.status ?? old.status;
      const statusChanged = status !== old.status;
      // Reverting delivery rewrites payroll history, so it cannot share the ordinary edit path.
      if (
        old.status === LoadStatus.DELIVERED &&
        status === LoadStatus.AVAILABLE
      )
        return this.revertDeliveredToAvailable(tx, a, id, old, input);
      if (statusChanged) this.validateOperationalStatus(status);
      if (input.rate !== undefined) positive(input.rate, 'Rate');
      if (input.stops) validateCommercialStops(input.stops);
      const rateChanged = input.rate !== undefined && !old.rate.eq(input.rate);
      const deliveredAt =
        input.deliveredAt ??
        (status === LoadStatus.DELIVERED
          ? (old.deliveredAt ?? new Date())
          : old.deliveredAt);
      const deliveryChanged =
        deliveredAt?.getTime() !== old.deliveredAt?.getTime();
      // Compare only editable stop values, so resaving the same form does not
      // falsely invalidate protected invoices because IDs/timestamps are absent.
      const stopsChanged =
        !!input.stops &&
        !isDeepStrictEqual(
          input.stops,
          old.loadStop_load.map((stop, index) =>
            Object.fromEntries(
              Object.keys(input.stops![index] ?? {}).map((key) => [
                key,
                stop[key as keyof typeof stop] ?? undefined,
              ]),
            ),
          ),
        );
      const commercialChanged =
        rateChanged ||
        stopsChanged ||
        (
          [
            'customerId',
            'customerLoadNumber',
            'poNumber',
            'commodity',
            'equipmentRequired',
          ] as const
        ).some(
          (key) =>
            input[key] !== undefined &&
            (input[key] || null) !== (old[key] || null),
        ) ||
        (['weightLb', 'estimatedRouteMiles'] as const).some(
          (key) =>
            input[key] !== undefined && Number(input[key]) !== Number(old[key]),
        );
      // Financial records own billing/payment status and freeze their underlying commercial evidence.
      if (statusChanged || deliveryChanged || commercialChanged)
        assertEligible(loadLifecycle(old).changeAssignment);
      await validateReferences(tx, a.companyId, input, {
        existing: { customerId: old.customerId },
      });
      const payAffected = statusChanged || deliveryChanged || rateChanged;
      if (payAffected)
        await removeGeneratedEarnings(
          tx,
          a,
          this.audit,
          {
            loadId: id,
            // A rate edit changes percentage pay, while fixed per-load compensation stays intact.
            ...(!statusChanged && !deliveryChanged
              ? { policy: { method: 'PERCENTAGE' } }
              : {}),
          },
          'Load status, delivery date, or rate corrected',
        );
      const { stops, expectedUpdatedAt: _, ...values } = input;
      if (stopsChanged) {
        await tx.loadStop.deleteMany({
          where: { companyId: a.companyId, loadId: id },
        });
        await tx.loadStop.createMany({
          data: this.stopRows(a.companyId, id, stops!),
        });
      }
      const load = await tx.load.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: {
          ...values,
          deliveredAt,
          ...(statusChanged && status === LoadStatus.CANCELLED
            ? { cancelledAt: new Date(), cancelledByUserId: a.id }
            : {}),
        },
      });
      const links = old.tripLoad_load.filter(
        (link) => link.status !== TripLoadStatus.REMOVED,
      );
      // A load has one current assignment; ambiguous legacy assignments require explicit repair.
      invariant(
        !payAffected || links.length <= 1,
        ErrorCode.ACTIVE_LOAD_ASSIGNMENTS,
        'This load has multiple retained trip assignments. Resolve them before changing delivery or compensation.',
        409,
      );
      for (const link of payAffected ? links : []) {
        if (status === LoadStatus.DELIVERED) {
          await tx.tripLoad.update({
            where: { companyId_id: { companyId: a.companyId, id: link.id } },
            data: { status: TripLoadStatus.COMPLETED },
          });
          // Standalone deliveries and unexecuted plans have no captured driver pay.
          if (link.payPolicyId && link.trip.driverId)
            await earnLoadPay(tx, a, this.audit, link.tripId, id, deliveredAt!);
        } else if (link.status === TripLoadStatus.COMPLETED) {
          await tx.tripLoad.update({
            where: { companyId_id: { companyId: a.companyId, id: link.id } },
            data: {
              status: link.executionStartedAt
                ? TripLoadStatus.IN_PROGRESS
                : TripLoadStatus.DISPATCHED,
            },
          });
        }
      }
      // Touch the parent version without changing its independently managed status.
      if (payAffected || commercialChanged)
        await tx.trip.updateMany({
          where: {
            companyId: a.companyId,
            id: { in: links.map((link) => link.tripId) },
          },
          data: { updatedAt: new Date() },
        });
      await this.audit.write(tx, a, 'Load', id, 'UPDATE', {
        oldValue: JSON.parse(JSON.stringify(old)),
        newValue: JSON.parse(JSON.stringify(load)),
      });
      return load;
    });
  }

  /**
   * Delete a company-scoped load only after linked expenses and protected financial dependencies are explicitly resolved. Preserve audit evidence and never cascade-delete its costs.
   */
  remove(a: Actor, id: string) {
    return this.db.transaction(async (tx) => {
      const load = found(
        await tx.load.findFirst({
          where: { companyId: a.companyId, id },
          include: loadLifecycleInclude,
        }),
        'Load',
      );

      assertEligible(loadLifecycle(load).delete);
      await removeGeneratedEarnings(
        tx,
        a,
        this.audit,
        { loadId: id },
        'Load deleted',
      );
      await detachParentDocuments(tx, a, this.audit, 'loadId', id);
      await tx.loadStop.deleteMany({
        where: { companyId: a.companyId, loadId: id },
      });
      await tx.tripLoad.deleteMany({
        where: { companyId: a.companyId, loadId: id },
      });

      await tx.trip.updateMany({
        where: {
          companyId: a.companyId,
          id: { in: load.tripLoad_load.map((link) => link.tripId) },
        },
        data: { updatedAt: new Date() },
      });
      const archived = await tx.load.delete({
        where: { companyId_id: { companyId: a.companyId, id } },
      });

      await this.audit.write(tx, a, 'Load', id, 'LOAD_DELETED', {
        oldValue: JSON.parse(JSON.stringify(load)),
        newValue: {
          affectedTripIds: load.tripLoad_load.map((link) => link.tripId),
        },
      });
      return archived;
    });
  }

  /**
   * Revert a delivered load to available inside the caller's transaction.
   * An invoice or an approved/paid settlement would leave ghost revenue or pay the driver twice if delivery were erased underneath it. A completed trip still owns this delivery, so the trip has to return to in progress before the load can.
   */
  private async revertDeliveredToAvailable(
    tx: Transaction,
    a: Actor,
    id: string,
    old: Prisma.LoadGetPayload<{
      include: typeof loadLifecycleInclude & {
        loadStop_load: { orderBy: { sequence: 'asc' } };
      };
    }>,
    input: UpdateLoadDto,
  ) {
    // Invoice lines are the receivable. There is no invoice id on the load.
    invariant(
      old._count.invoiceLineItem_load === 0,
      ErrorCode.INVOICE_HISTORY,
      'Cannot revert status. This load is currently on an Invoice. Void the invoice first.',
      409,
    );
    // Approved or paid settlement lines, whether they point at the load or its earning, mean the driver was already paid.
    const paidSettlement = await tx.settlementLineItem.findFirst({
      where: {
        companyId: a.companyId,
        settlement: {
          status: { in: [SettlementStatus.APPROVED, SettlementStatus.PAID] },
        },
        OR: [{ loadId: id }, { earning: { loadId: id } }],
      },
      select: { id: true },
    });
    invariant(
      !paidSettlement,
      ErrorCode.SETTLEMENT_HISTORY,
      'Cannot revert status. The driver has already been paid for this load. Revert the settlement first.',
      409,
    );
    const activeLinks = old.tripLoad_load.filter(
      (link) => link.status !== TripLoadStatus.REMOVED,
    );
    // One current assignment keeps the reversal unambiguous. The trip was loaded with that assignment.
    invariant(
      activeLinks.length <= 1,
      ErrorCode.ACTIVE_LOAD_ASSIGNMENTS,
      'This load has multiple retained trip assignments. Resolve them before changing delivery or compensation.',
      409,
    );
    const tripId = activeLinks[0]?.tripId ?? null;
    invariant(
      activeLinks.every((link) => link.trip.status !== TripStatus.COMPLETED),
      ErrorCode.INVALID_STATE,
      'This load is attached to a COMPLETED trip. You must revert the Trip to IN_PROGRESS before you can revert this load.',
      409,
    );

    if (input.rate !== undefined) positive(input.rate, 'Rate');
    if (input.stops) validateCommercialStops(input.stops);
    await validateReferences(tx, a.companyId, input, {
      existing: { customerId: old.customerId },
    });

    // Draft settlement rows are not payment. Remove them before the earning, or the database will keep the earning.
    const draftLines = await tx.settlementLineItem.findMany({
      where: {
        companyId: a.companyId,
        settlement: { status: SettlementStatus.DRAFT },
        OR: [{ loadId: id }, { earning: { loadId: id } }],
      },
      select: { id: true, settlementId: true },
    });
    const draftSettlementIds = [
      ...new Set(draftLines.map((line) => line.settlementId)),
    ];
    if (draftLines.length) {
      await tx.settlementLineItem.deleteMany({
        where: {
          companyId: a.companyId,
          id: { in: draftLines.map((line) => line.id) },
        },
      });
      const remaining = await tx.settlementLineItem.findMany({
        where: {
          companyId: a.companyId,
          settlementId: { in: draftSettlementIds },
        },
        select: { settlementId: true, type: true, amount: true },
      });
      for (const settlementId of draftSettlementIds) {
        const totals = settlementTotals(
          remaining.filter((line) => line.settlementId === settlementId),
        );
        invariant(
          totals.netPay.gte(0),
          ErrorCode.INVALID_SETTLEMENT,
          'Deductions exceed this settlement earnings.',
          422,
        );
        await tx.driverSettlement.update({
          where: { companyId_id: { companyId: a.companyId, id: settlementId } },
          data: totals,
        });
      }
    }

    const { stops, expectedUpdatedAt: _, ...values } = input;
    if (stops) {
      await tx.loadStop.deleteMany({
        where: { companyId: a.companyId, loadId: id },
      });
      await tx.loadStop.createMany({
        data: this.stopRows(a.companyId, id, stops),
      });
    }
    const load = await tx.load.update({
      where: { companyId_id: { companyId: a.companyId, id } },
      data: {
        ...values,
        status: LoadStatus.AVAILABLE,
        deliveredAt: null,
      },
    });
    if (activeLinks.length) {
      await tx.tripLoad.deleteMany({
        where: {
          companyId: a.companyId,
          id: { in: activeLinks.map((link) => link.id) },
        },
      });
      await tx.trip.updateMany({
        where: { companyId: a.companyId, id: tripId! },
        data: { updatedAt: new Date() },
      });
    }
    await removeGeneratedEarnings(
      tx,
      a,
      this.audit,
      { loadId: id },
      'Delivered load reverted to available',
    );
    await this.audit.write(tx, a, 'Load', id, 'LOAD_STATUS_REVERTED', {
      oldValue: { status: 'DELIVERED', tripId },
      newValue: { status: 'AVAILABLE', tripId: null },
    });
    return load;
  }

  /**
   * Apply cancellation through the same operational edit workflow, including financial guards and affected earning reversal.
   */
  cancel(a: Actor, id: string) {
    // The form and action share the same financial guards and audited recalculation.
    return this.update(a, id, { status: LoadStatus.CANCELLED });
  }

  private validateOperationalStatus(status?: LoadStatus) {
    // INVOICED and PAID are derived from actual receivables, never operator assertions.
    invariant(
      !status || !isOneOf(status, [LoadStatus.INVOICED, LoadStatus.PAID]),
      ErrorCode.INVALID_STATE,
      'Use invoices and payments to set INVOICED or PAID. Choose an operational status here.',
      422,
    );
  }

  private validate(input: CreateLoadDto) {
    positive(input.rate, 'Rate');
    validateCommercialStops(input.stops);
    this.validateOperationalStatus(input.status);
  }

  private stopRows(companyId: string, loadId: string, stops: LoadStopDto[]) {
    return stops.map((stop, index) => ({
      ...stop,
      companyId,
      loadId,
      sequence: index + 1,
      state: stop.state.toUpperCase(),
    }));
  }

  /**
   * Read load detail within the actor’s company. Associated expenses are retrieved through the permission-protected expense endpoint using loadId.
   */
  detail(a: Actor, id: string) {
    return readDetail(
      this.db.load,
      { ...loadWhere(a, new ListQuery()), id },
      {
        ...loadReadOptions,
      },
    );
  }

  /**
   * Aggregate filtered company freight totals and operational counts independently of Trip execution status.
   */
  async stats(a: Actor, q: ListQuery) {
    const where = loadWhere(a, q),
      delegate = this.db.load;
    const { count, totals } = aggregateMetrics(delegate, where);

    const [values, active, delivered] = await Promise.all([
      totals(['rate', 'estimatedRouteMiles']),
      count({
        status: {
          in: [
            LoadStatus.DISPATCHED,
            LoadStatus.PICKED_UP,
            LoadStatus.IN_TRANSIT,
          ],
        },
      }),
      count({ status: LoadStatus.DELIVERED }),
    ]);
    return {
      active,
      delivered,
      revenue: values.rate,
      rpm: values.rate / (values.estimatedRouteMiles || 1),
    };
  }
}
