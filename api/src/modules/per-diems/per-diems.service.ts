import { parseColumnFilters } from '../../common/query/column-filters.js';
import { ErrorCode } from '../../common/domain/error-code.js';
import { perDiemSettlementInclude } from './per-diems.includes.js';
import { Inject, Injectable } from '@nestjs/common';
import { found, invariant } from '../../common/domain/domain-error.js';
import { pageArgs, paged } from '../../common/dto/query.dto.js';
import { tableSort } from '../../common/query/table-sorting.js';
import { AuditService } from '../../database/audit.service.js';
import { PrismaService } from '../../database/prisma.service.js';
import {
  Prisma,
  SettlementLineType,
  SettlementStatus,
} from '../../generated/prisma/client.js';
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
  ...perDiemSettlementInclude,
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
      ...paged(rows, total, q),
      summary: Object.fromEntries(
        groups.map((group) => [
          group.status,
          { count: group._count, amount: group._sum.amount ?? '0' },
        ]),
      ),
    };
  }
  async get(a: Actor, id: string) {
    return found(
      await this.db.perDiemEntry.findFirst({
        where: { companyId: a.companyId, id },
        include,
      }),
      'Per diem',
    );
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
          where: { companyId: a.companyId, id },
        }),
        'Per diem',
      );

      invariant(
        old.status === PerDiemStatus.SUGGESTED && !old.settlementId,
        ErrorCode.PER_DIEM_LOCKED,
        'Only suggested per diems can be edited. Return an approved entry to review first.',
      );

      // 1. Validate the (potentially new) driver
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

      // 2. Validate the (potentially new) trip belongs to the (potentially new) driver
      if (input.tripId) {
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
      }

      // 3. Format the new date
      const date = new Date(
        input.date.toISOString().slice(0, 10) + 'T00:00:00Z',
      );

      // 4. Check for duplicates, excluding the current record we are editing
      const duplicate = await tx.perDiemEntry.findFirst({
        where: {
          companyId: a.companyId,
          driverId: input.driverId,
          tripId: input.tripId ?? null,
          date,
          id: { not: id }, // Prevent false-positive duplicate error on self
        },
      });

      invariant(
        !duplicate,
        ErrorCode.DUPLICATE_PER_DIEM,
        'A per diem already exists for this driver, trip, and date.',
        409,
      );

      // 5. Apply the update
      const { baseRate, percentage, ...rest } = input;
      
      const row = await tx.perDiemEntry.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: {
          ...rest,
          date,
          ...calculationSnapshot(baseRate, percentage ?? '100'),
          // Leave dayType, policySource, and status alone. 
          // They should retain how they were originally created.
        },
      });

      await this.audit.write(tx, a, 'PerDiemEntry', id, 'SUGGESTION_EDITED', {
        oldValue: JSON.parse(JSON.stringify(old)),
        newValue: JSON.parse(JSON.stringify(row)),
      });

      return row;
    });
  }

  delete(a: Actor, id: string) {
    requirePerDiemManager(a);

    return this.db.transaction(async (tx) => {
      const row = found(
        await tx.perDiemEntry.findFirst({
          where: {
            companyId: a.companyId,
            id,
          },
          include: perDiemSettlementInclude,
        }),
        'Per diem',
      );

      // A per diem belongs to at most one settlement line.
      const lineItem = row.settlementLineItem_perDiem[0] ?? null;

      if (lineItem) {
        invariant(
          lineItem.type === SettlementLineType.PER_DIEM,
          ErrorCode.INVALID_STATE,
          'Invalid settlement line type for this per diem.',
        );

        // if the settlement is paid, don't allow deletion
        invariant(
          lineItem.settlement.status === SettlementStatus.DRAFT,
          ErrorCode.INVALID_STATE,
          lineItem.settlement.status === SettlementStatus.PAID
            ? `This per diem is included in paid settlement '${lineItem.settlement.settlementNumber}' and cannot be deleted.`
            : `This per diem is included in approved settlement '${lineItem.settlement.settlementNumber}'. Return the settlement to draft before deleting it.`,
        );

        // if the per diem belongs to a different driver, don't allow deletion
        invariant(
          lineItem.settlement.driverId === row.driverId,
          ErrorCode.INVALID_STATE,
          'This per diem is associated with a settlement for another driver.',
        );

        // Remove the associated settlement line.
        await tx.settlementLineItem.delete({
          where: {
            companyId_id: {
              companyId: a.companyId,
              id: lineItem.id,
            },
          },
        });

        await tx.driverSettlement.update({
          where: {
            companyId_id: {
              companyId: a.companyId,
              id: lineItem.settlementId,
            },
          },
          data: {
            perDiem: {
              decrement: lineItem.amount,
            },
            netPay: {
              decrement: lineItem.amount,
            },
          },
        });
      }

      const result = await tx.perDiemEntry.delete({
        where: {
          companyId_id: {
            companyId: a.companyId,
            id,
          },
        },
      });

      await this.audit.write(tx, a, 'PerDiemEntry', id, 'PER_DIEM_DELETED', {});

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
            ((action === PerDiemAction.REVISE &&
              row.status === PerDiemStatus.APPROVED) ||
              (action === PerDiemAction.APPROVE &&
                row.status === PerDiemStatus.SUGGESTED)),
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
