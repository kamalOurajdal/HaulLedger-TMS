import { parseColumnFilters } from '../../common/query/column-filters.js';
import { ErrorCode } from '../../common/domain/error-code.js';
import { assertEligible } from '../../common/domain/lifecycle.js';
import {
  perDiemLifecycle,
  perDiemLifecycleInclude,
} from './per-diems.lifecycle.js';
import { Inject, Injectable } from '@nestjs/common';
import { found, invariant } from '../../common/domain/domain-error.js';
import { isOneOf } from '../../common/domain/enum-values.js';
import { pageArgs, paged } from '../../common/dto/query.dto.js';
import { tableSort } from '../../common/query/table-sorting.js';
import { AuditService } from '../../database/audit.service.js';
import { PrismaService } from '../../database/prisma.service.js';
import { Prisma } from '../../generated/prisma/client.js';
import type { Actor } from '../auth/actor.js';
import { calculationSnapshot } from './per-diem-calculator.js';
import { requirePerDiemManager } from './per-diem-policy.service.js';
import {
  BulkPerDiemDto,
  CreatePerDiemDto,
  PerDiemQuery,
  UpdatePerDiemDto,
} from './per-diem.dto.js';
import {
  PerDiemAction,
  PerDiemDayType,
  PerDiemPolicySource,
  PerDiemStatus,
} from './per-diems.enums.js';
import { perDiemReadOptions, perDiemWhere } from './per-diems.read-model.js';
const include = {
  driver: { select: { id: true, firstName: true, lastName: true } },
  trip: { select: { id: true, tripNumber: true } },
  ...perDiemLifecycleInclude,
} satisfies Prisma.PerDiemEntryInclude;
@Injectable()
export class PerDiemsService {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}
  async list(a: Actor, q: PerDiemQuery) {
    const where: Prisma.PerDiemEntryWhereInput = perDiemWhere(a, q);
    if (q.search)
      where.OR = [
        { driver: { firstName: { contains: q.search, mode: 'insensitive' } } },
        { driver: { lastName: { contains: q.search, mode: 'insensitive' } } },
        { trip: { tripNumber: { contains: q.search, mode: 'insensitive' } } },
      ];
    const [rows, total, groups] = await Promise.all([
      this.db.perDiemEntry.findMany({
        where,
        ...pageArgs(q),
        orderBy: tableSort(perDiemReadOptions.sorts, {}, q.sortBy, q.sortOrder)
          .orderBy as Prisma.PerDiemEntryOrderByWithRelationInput[],
        include,
      }),
      this.db.perDiemEntry.count({ where }),
      this.db.perDiemEntry.groupBy({
        by: ['status'],
        where: {
          ...perDiemWhere(a, {
            ...q,
            status: undefined,
            filters: JSON.stringify(
              parseColumnFilters(q.filters ?? q.columnFilters).filter(
                (f) => f.field !== 'status',
              ),
            ),
          }),
          ...(where.OR ? { OR: where.OR } : {}),
        },
        _sum: { amount: true },
        _count: true,
      }),
    ]);
    return {
      ...paged(
        rows.map((row) => ({ ...row, lifecycle: perDiemLifecycle(row) })),
        total,
        q,
      ),
      summary: Object.fromEntries(
        groups.map((group) => [
          group.status,
          { count: group._count, amount: group._sum.amount ?? '0' },
        ]),
      ),
    };
  }
  async get(a: Actor, id: string) {
    const row = found(
      await this.db.perDiemEntry.findFirst({
        where: { companyId: a.companyId, id, deletedAt: null },
        include,
      }),
      'Per diem',
    );
    return { ...row, lifecycle: perDiemLifecycle(row) };
  }
  create(a: Actor, input: CreatePerDiemDto) {
    requirePerDiemManager(a);
    return this.db.transaction(async (tx) => {
      found(
        await tx.driver.findFirst({
          where: {
            companyId: a.companyId,
            id: input.driverId,
            deletedAt: null,
          },
        }),
        'Driver',
      );
      if (input.tripId)
        found(
          await tx.trip.findFirst({
            where: {
              companyId: a.companyId,
              id: input.tripId,
              deletedAt: null,
              driverId: input.driverId,
            },
          }),
          'Driver trip',
        );
      const { baseRate, percentage, ...rest } = input;
      const date = new Date(
        input.date.toISOString().slice(0, 10) + 'T00:00:00Z',
      );
      const duplicate = await tx.perDiemEntry.findFirst({
        where: {
          companyId: a.companyId,
          driverId: input.driverId,
          tripId: input.tripId ?? null,
          date,
        },
      });
      invariant(
        !duplicate,
        ErrorCode.DUPLICATE_PER_DIEM,
        'A per diem already exists for this driver, trip, and date.',
        409,
      );
      const row = await tx.perDiemEntry.create({
        data: {
          ...rest,
          date,
          ...calculationSnapshot(baseRate, percentage ?? '100'),
          companyId: a.companyId,
          dayType: PerDiemDayType.MANUAL,
          policySource: PerDiemPolicySource.MANUAL,
          status: PerDiemStatus.SUGGESTED,
        },
      });
      await this.audit.write(
        tx,
        a,
        'PerDiemEntry',
        row.id,
        'MANUALLY_CREATED',
        { newValue: JSON.parse(JSON.stringify(row)) },
      );
      return row;
    });
  }
  update(a: Actor, id: string, input: UpdatePerDiemDto) {
    requirePerDiemManager(a);
    return this.db.transaction(async (tx) => {
      const old = found(
        await tx.perDiemEntry.findFirst({
          where: { companyId: a.companyId, id, deletedAt: null },
        }),
        'Per diem',
      );
      invariant(
        old.status === PerDiemStatus.SUGGESTED && !old.settlementId,
        ErrorCode.PER_DIEM_LOCKED,
        'Only suggested per diems can be edited. Return an approved entry to review first.',
      );
      const row = await tx.perDiemEntry.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: {
          ...calculationSnapshot(input.baseRate, input.percentage),
          notes: input.notes,
          dayType: PerDiemDayType.MANUAL,
          policySource: PerDiemPolicySource.MANUAL,
        },
      });
      await this.audit.write(tx, a, 'PerDiemEntry', id, 'SUGGESTION_EDITED', {
        oldValue: JSON.parse(JSON.stringify(old)),
        newValue: JSON.parse(JSON.stringify(row)),
      });
      return row;
    });
  }
  remove(a: Actor, id: string) {
    requirePerDiemManager(a);
    return this.db.transaction(async (tx) => {
      const row = found(
        await tx.perDiemEntry.findFirst({
          where: { companyId: a.companyId, id, deletedAt: null },
          include: perDiemLifecycleInclude,
        }),
        'Per diem',
      );
      assertEligible(perDiemLifecycle(row).delete);
      const result = await tx.perDiemEntry.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: { deletedAt: new Date(), deletedByUserId: a.id },
      });
      await this.audit.write(tx, a, 'PerDiemEntry', id, 'PER_DIEM_DELETED', {
        oldValue: { status: row.status, amount: row.amount.toString() },
      });
      return result;
    });
  }
  transition(a: Actor, input: BulkPerDiemDto, action: `${PerDiemAction}`) {
    requirePerDiemManager(a);
    return this.db.transaction(async (tx) => {
      const rows = await tx.perDiemEntry.findMany({
        where: {
          companyId: a.companyId,
          id: { in: input.ids },
          deletedAt: null,
        },
      });
      invariant(
        rows.length === input.ids.length &&
          new Set(input.ids).size === input.ids.length,
        ErrorCode.NOT_FOUND,
        'One or more entries were not found.',
        404,
      );
      invariant(
        rows.every(
          (row) =>
            !row.settlementId &&
            (action === PerDiemAction.REVISE
              ? row.status === PerDiemStatus.APPROVED
              : action === PerDiemAction.REJECT
                ? isOneOf(row.status, [
                    PerDiemStatus.SUGGESTED,
                    PerDiemStatus.APPROVED,
                  ])
                : row.status === PerDiemStatus.SUGGESTED),
        ),
        ErrorCode.INVALID_STATE,
        'Selected entries are reserved, settled, or no longer in the required state. Refresh and review them again.',
      );
      const data =
        action === PerDiemAction.APPROVE
          ? {
              status: PerDiemStatus.APPROVED,
              approvedAt: new Date(),
              approvedByUserId: a.id,
              rejectedAt: null,
              rejectedByUserId: null,
              rejectionReason: null,
            }
          : action === PerDiemAction.REJECT
            ? {
                status: PerDiemStatus.REJECTED,
                rejectedAt: new Date(),
                rejectedByUserId: a.id,
                rejectionReason: input.reason ?? null,
              }
            : {
                status: PerDiemStatus.SUGGESTED,
                approvedAt: null,
                approvedByUserId: null,
              };
      await tx.perDiemEntry.updateMany({
        where: {
          companyId: a.companyId,
          id: { in: input.ids },
          deletedAt: null,
        },
        data,
      });
      for (const row of rows)
        await this.audit.write(
          tx,
          a,
          'PerDiemEntry',
          row.id,
          action.toUpperCase(),
          {
            oldValue: JSON.parse(JSON.stringify(row)),
            newValue: JSON.parse(JSON.stringify(data)),
          },
        );
      return { count: rows.length };
    });
  }
}
