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
import { AuditService } from '../../database/audit.service.js';
import { PrismaService } from '../../database/prisma.service.js';
import { validateReferences } from '../../database/references.js';
import { SequenceService } from '../../database/sequence.service.js';
import type { Actor } from '../auth/actor.js';
import { CreateLoadDto, LoadStopDto, UpdateLoadDto } from './loads.dto.js';
import { LoadStatus } from './loads.enums.js';
import { loadReadOptions, loadWhere } from './loads.read-model.js';
import { TripLoadStatus } from '../trips/trips.enums.js';
@Injectable()
export class LoadsService {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(SequenceService) private readonly numbers: SequenceService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}
  list(a: Actor, q: ListQuery) {
    return readPage(this.db.load, loadWhere(a, q), q, {
      ...loadReadOptions,
    });
  }

  create(a: Actor, input: CreateLoadDto) {
    return this.db.transaction(async (tx) => {
      this.validate(input);
      await validateReferences(tx, a.companyId, input);
      const { stops, sourceInboxId, ...values } = input;
      const load = await tx.load.create({
        data: {
          ...values,
          status: input.status ?? LoadStatus.DRAFT,
          companyId: a.companyId,
          loadNumber: await this.numbers.next(tx, a.companyId, 'load'),
        },
      });
      await tx.loadStop.createMany({
        data: this.stopRows(a.companyId, load.id, stops),
      });
      await consumeInbox(tx, a, sourceInboxId, { loadId: load.id });
      await this.audit.write(tx, a, 'Load', load.id, 'CREATE', {
        newValue: { loadNumber: load.loadNumber, rate: load.rate.toString() },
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

  update(a: Actor, id: string, input: UpdateLoadDto) {
    return this.db.transaction(async (tx) => {
      const old = found(
        await tx.load.findFirst({
          where: { companyId: a.companyId, id, deletedAt: null },
        }),
        'Load',
      );
      invariant(
        isOneOf(old.status, [LoadStatus.DRAFT, LoadStatus.AVAILABLE]),
        ErrorCode.INVALID_STATE,
        'Only undispatched draft or available loads can be edited.',
      );
      invariant(
        !(await tx.tripLoad.findFirst({
          where: {
            companyId: a.companyId,
            loadId: id,
            OR: [
              { status: { not: TripLoadStatus.REMOVED } },
              { executionStartedAt: { not: null } },
            ],
          },
        })),
        ErrorCode.INVALID_STATE,
        'Load requirements cannot be edited while assigned or after execution.',
      );
      if (input.rate) positive(input.rate, 'Rate');
      if (input.stops) validateCommercialStops(input.stops);
      invariant(
        !input.status ||
          isOneOf(input.status, [LoadStatus.DRAFT, LoadStatus.AVAILABLE]),
        ErrorCode.INVALID_STATE,
        'Use dispatch and billing workflows to advance load status.',
      );
      await validateReferences(tx, a.companyId, input, {
        existing: { customerId: old.customerId },
      });
      const { stops, ...values } = input;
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
        data: values,
      });
      await this.audit.write(tx, a, 'Load', id, 'UPDATE', {
        oldValue: { rate: old.rate.toString(), status: old.status },
        newValue: { rate: load.rate.toString(), status: load.status },
      });
      return load;
    });
  }

  remove(a: Actor, id: string) {
    return this.db.transaction(async (tx) => {
      const load = found(
        await tx.load.findFirst({
          where: { companyId: a.companyId, id, deletedAt: null },
          include: loadLifecycleInclude,
        }),
        'Load',
      );
      
      assertEligible(loadLifecycle(load).delete);
  
      await tx.loadStop.deleteMany({
        where: { companyId: a.companyId, loadId: id },
      });
      await tx.tripLoad.deleteMany({
        where: { companyId: a.companyId, loadId: id },
      });
  
      const documents = await tx.document.findMany({
        where: { companyId: a.companyId, loadId: id },
        select: { id: true, tripId: true, expenseId: true },
      });

      const onlyThisLoad = documents
        .filter((document) => !document.tripId && !document.expenseId)
        .map((document) => document.id);

      const shared = documents
        .filter((document) => document.tripId || document.expenseId)
        .map((document) => document.id);
  
      if (shared.length)
        await tx.document.updateMany({
          where: { companyId: a.companyId, id: { in: shared } },
          data: { loadId: null },
        });

      if (onlyThisLoad.length) {
        await tx.inboxItem.updateMany({
          where: { companyId: a.companyId, documentId: { in: onlyThisLoad } },
          data: { documentId: null },
        });
        await tx.document.deleteMany({
          where: { companyId: a.companyId, id: { in: onlyThisLoad } },
        });
      }
  
      const archived = await tx.load.delete({
        where: { companyId_id: { companyId: a.companyId, id } },
      });

      await this.audit.write(tx, a, 'Load', id, 'LOAD_DELETED');
      return archived;
    });
  }

  cancel(a: Actor, id: string) {
    return this.db.transaction(async (tx) => {
      const load = found(
        await tx.load.findFirst({
          where: { companyId: a.companyId, id, deletedAt: null },
          include: loadLifecycleInclude,
        }),
        'Load',
      );
      invariant(
        loadLifecycle(load).cancel,
        ErrorCode.INVALID_STATE,
        'Delivered, billed, paid, or already cancelled loads cannot be cancelled.',
      );
      assertEligible(loadLifecycle(load).cancel!);
      const result = await tx.load.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: {
          status: LoadStatus.CANCELLED,
          cancelledAt: new Date(),
          cancelledByUserId: a.id,
        },
      });
      await this.audit.write(tx, a, 'Load', id, 'LOAD_CANCELLED', {
        oldValue: { status: load.status },
        newValue: { status: result.status },
      });
      return result;
    });
  }

  private validate(input: CreateLoadDto) {
    positive(input.rate, 'Rate');
    validateCommercialStops(input.stops);
    invariant(
      !input.status ||
        isOneOf(input.status, [LoadStatus.DRAFT, LoadStatus.AVAILABLE]),
      ErrorCode.INVALID_STATE,
      'New loads must be draft or available.',
    );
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

  detail(a: Actor, id: string) {
    return readDetail(
      this.db.load,
      { ...loadWhere(a, new ListQuery()), id },
      {
        ...loadReadOptions,
      },
    );
  }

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
