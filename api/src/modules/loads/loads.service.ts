import { Injectable, Inject } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service.js';
import { SequenceService } from '../../database/sequence.service.js';
import { AuditService } from '../../database/audit.service.js';
import { validateReferences } from '../../database/references.js';
import { found, invariant } from '../../common/domain/domain-error.js';
import { positive } from '../../common/domain/money.js';
import { validateCommercialStops } from '../../common/domain/route.js';
import { pageArgs, paged, dateRange } from '../../common/dto/query.dto.js';
import type { Actor } from '../auth/actor.js';
import {
  CreateLoadDto,
  UpdateLoadDto,
  LoadQuery,
  LoadStopDto,
} from './loads.dto.js';
@Injectable()
export class LoadsService {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(SequenceService) private readonly numbers: SequenceService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}
  async list(a: Actor, q: LoadQuery) {
    const where = {
      companyId: a.companyId,
      deletedAt: null,
      status: q.status,
      customerId: q.customerId,
      createdAt: dateRange(q),
      loadNumber: q.search
        ? { contains: q.search, mode: 'insensitive' as const }
        : undefined,
    };
    const [rows, total] = await Promise.all([
      this.db.load.findMany({
        where,
        ...pageArgs(q),
        include: {
          customer: true,
          loadStop_load: { orderBy: { sequence: 'asc' } },
        },
      }),
      this.db.load.count({ where }),
    ]);
    return paged(
      rows.map((row) => this.map(row)),
      total,
      q,
    );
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
          status: input.status ?? 'DRAFT',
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
        ['DRAFT', 'AVAILABLE'].includes(old.status),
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
          ['DRAFT', 'AVAILABLE', 'CANCELLED'].includes(input.status),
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
        ['DRAFT', 'AVAILABLE', 'CANCELLED'].includes(load.status),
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
      !input.status || ['DRAFT', 'AVAILABLE'].includes(input.status),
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
}
