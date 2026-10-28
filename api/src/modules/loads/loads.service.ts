import { Inject, Injectable } from '@nestjs/common';
import { found, invariant } from '../../common/domain/domain-error.js';
import { isOneOf } from '../../common/domain/enum-values.js';
import { decimal, positive } from '../../common/domain/money.js';
import { validateCommercialStops } from '../../common/domain/route.js';
import { ListQuery } from '../../common/query/list-query.dto.js';
import {
  aggregateMetrics,
  readDetail,
  readPage,
  type RecordRow,
} from '../../common/query/read-model.js';
import { AuditService } from '../../database/audit.service.js';
import { PrismaService } from '../../database/prisma.service.js';
import { validateReferences } from '../../database/references.js';
import { SequenceService } from '../../database/sequence.service.js';
import type { Actor } from '../auth/actor.js';
import { ProfitabilityService } from '../profitability/profitability.service.js';
import { CreateLoadDto, LoadStopDto, UpdateLoadDto } from './loads.dto.js';
import { LoadStatus } from './loads.enums.js';
import { loadReadOptions, loadWhere } from './loads.read-model.js';
@Injectable()
export class LoadsService {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(SequenceService) private readonly numbers: SequenceService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(ProfitabilityService)
    private readonly profits: ProfitabilityService,
  ) {}
  list(a: Actor, q: ListQuery) {
    return readPage(this.db.load, loadWhere(a, q), q, {
      ...loadReadOptions,
      financials: (rows: RecordRow[]) => this.financials(a, rows),
    });
  }

  async get(a: Actor, id: string) {
    return this.map(
      found(
        await this.db.load.findFirst({
          where: { companyId: a.companyId, id, deletedAt: null },
          include: {
            customer: true,
            loadStop_load: { orderBy: { sequence: 'asc' } },
            tripLoad_load: { include: { trip: true } },
          },
        }),
        'Load',
      ),
    );
  }

  private map<T extends { loadStop_load: unknown }>(row: T) {
    const { loadStop_load, ...rest } = row;
    return { ...rest, stops: loadStop_load };
  }

  create(a: Actor, input: CreateLoadDto) {
    return this.db.transaction(async (tx) => {
      this.validate(input);
      await validateReferences(tx, a.companyId, input);
      const { stops, ...values } = input;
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
        'INVALID_STATE',
        'Only undispatched draft or available loads can be edited.',
      );
      invariant(
        !(await tx.tripLoad.findFirst({
          where: { companyId: a.companyId, loadId: id },
        })),
        'INVALID_STATE',
        'Load requirements cannot be edited after dispatch history exists.',
      );
      if (input.rate) positive(input.rate, 'Rate');
      if (input.stops) validateCommercialStops(input.stops);
      invariant(
        !input.status ||
          isOneOf(input.status, [
            LoadStatus.DRAFT,
            LoadStatus.AVAILABLE,
            LoadStatus.CANCELLED,
          ]),
        'INVALID_STATE',
        'Use dispatch and billing workflows to advance load status.',
      );
      await validateReferences(tx, a.companyId, input);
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
        }),
        'Load',
      );
      invariant(
        isOneOf(load.status, [
          LoadStatus.DRAFT,
          LoadStatus.AVAILABLE,
          LoadStatus.CANCELLED,
        ]),
        'INVALID_STATE',
        'Only unused loads can be archived.',
      );
      invariant(
        !(await tx.tripLoad.findFirst({
          where: { companyId: a.companyId, loadId: id },
        })),
        'INVALID_STATE',
        'Dispatched load history must be retained.',
      );
      const archived = await tx.load.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: { deletedAt: new Date(), deletedBy: a.id },
      });
      await this.audit.write(tx, a, 'Load', id, 'ARCHIVE');
      return archived;
    });
  }

  private validate(input: CreateLoadDto) {
    positive(input.rate, 'Rate');
    validateCommercialStops(input.stops);
    invariant(
      !input.status ||
        isOneOf(input.status, [LoadStatus.DRAFT, LoadStatus.AVAILABLE]),
      'INVALID_STATE',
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

  private async financials(a: Actor, rows: RecordRow[]) {
    const result: Record<string, unknown> = {};

    const tripIds: string[] = rows.flatMap((r) =>
      (r.tripLoad_load ?? []).map((link: RecordRow) => link.tripId),
    );
    for (const summary of await this.profits.trips(a, [...new Set(tripIds)])) {
      result['trip:' + summary.tripId] = summary;
      for (const load of summary.loadProfits)
        result['load:' + load.loadId] = load;
    }

    const unassigned = rows.filter((r) => !result['load:' + r.id]);
    const expenses = await this.db.expense.groupBy({
      by: ['loadId'],
      where: {
        companyId: a.companyId,
        deletedAt: null,
        loadId: { in: unassigned.map((r) => r.id) },
      },
      _sum: { amount: true },
    });
    for (const row of unassigned) {
      const costs =
          expenses.find((e) => e.loadId === row.id)?._sum.amount ?? decimal(0),
        revenue =
          row.status === LoadStatus.CANCELLED ? decimal(0) : decimal(row.rate);
      result['load:' + row.id] = {
        revenue,
        expenses: costs,
        costs,
        profit: revenue.minus(costs),
      };
    }

    return result;
  }

  detail(a: Actor, id: string) {
    return readDetail(
      this.db.load,
      { ...loadWhere(a, new ListQuery()), id },
      {
        ...loadReadOptions,
        financials: (rows: RecordRow[]) => this.financials(a, rows),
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
