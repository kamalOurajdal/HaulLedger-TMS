import { ErrorCode } from '../../common/domain/error-code.js';
import { MaintenanceScheduleStatus } from './maintenance.enums.js';
import { assertEligible } from '../../common/domain/lifecycle.js';
import { maintenanceLifecycle } from './maintenance.lifecycle.js';
import { syncMaintenanceSchedule } from './maintenance-scheduling.js';
import { validateInterval } from './maintenance-interval.js';
import { columns } from './maintenance.read-model.js';
import {
  columnFilterWhere,
  parseColumnFilters,
} from '../../common/query/column-filters.js';
import { Prisma } from '../../generated/prisma/client.js';
import {
  expenseLifecycleInclude,
  expenseDeletionEligibility,
} from '../expenses/expenses.lifecycle.js';
import { consumeInbox } from '../inbox/consume-inbox.js';

import { Inject, Injectable } from '@nestjs/common';
import { found, invariant } from '../../common/domain/domain-error.js';

import { decimal, sum } from '../../common/domain/money.js';
import { ListQuery } from '../../common/query/list-query.dto.js';
import { readDetail, readPage } from '../../common/query/read-model.js';
import { AuditService } from '../../database/audit.service.js';
import {
  PrismaService,
  type Transaction,
} from '../../database/prisma.service.js';
import { validateReferences } from '../../database/references.js';
import type { Actor } from '../auth/actor.js';
import { ExpensesService } from '../expenses/expenses.service.js';
import {
  maintenanceScheduleReadOptions,
  maintenanceScheduleWhere,
} from './maintenance-schedules.read-model.js';
import {
  CreateMaintenanceDto,
  CreateScheduleDto,
  UpdateMaintenanceDto,
  UpdateScheduleDto,
  MaintenanceExpenseChangeDto,
} from './maintenance.dto.js';
import {
  maintenanceReadOptions,
  maintenanceWhere,
} from './maintenance.read-model.js';
@Injectable()
export class MaintenanceService {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(ExpensesService) private readonly expenses: ExpensesService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}
  async list(a: Actor, q: ListQuery) {
    return readPage(
      this.db.maintenanceRecord,
      await this.queryWhere(a, q),
      q,
      maintenanceReadOptions,
    );
  }
  private async read(tx: Transaction, a: Actor, id: string) {
    return (
      await readDetail(
        tx.maintenanceRecord,
        { companyId: a.companyId, id, deletedAt: null },
        maintenanceReadOptions,
      )
    ).data;
  }
  get(a: Actor, id: string) {
    return this.read(this.db, a, id);
  }
  create(a: Actor, d: CreateMaintenanceDto) {
    return this.db.transaction(async (tx) => {
      this.oneAsset(d);
      await validateReferences(tx, a.companyId, d);
      const { expenses = [], sourceInboxId, scheduleEnabled, ...values } = d;
      invariant(
        !sourceInboxId || expenses.length > 0,
        ErrorCode.VALIDATION_ERROR,
        'Add an expense to link the source receipt.',
        422,
      );
      const row = await tx.maintenanceRecord.create({
        data: {
          ...values,
          ...(await syncMaintenanceSchedule(tx, this.audit, a, {
            ...values,
            scheduleEnabled,
          })),
          companyId: a.companyId,
        },
      });
      for (const [index, expense] of expenses.entries()) {
        const created = await this.expenses.createInTransaction(tx, a, {
          ...expense,
          maintenanceRecordId: row.id,
          truckId: row.truckId ?? undefined,
          trailerId: row.trailerId ?? undefined,
        });
        if (index === 0)
          await consumeInbox(tx, a, sourceInboxId, { expenseId: created.id });
      }
      await this.audit.write(tx, a, 'MaintenanceRecord', row.id, 'CREATE', {
        newValue: {
          serviceType: row.serviceType,
          expenseCount: expenses.length,
        },
      });
      return this.read(tx, a, row.id);
    });
  }
  update(a: Actor, id: string, d: UpdateMaintenanceDto) {
    return this.db.transaction(async (tx) => {
      const old = found(
        await tx.maintenanceRecord.findFirst({
          where: { companyId: a.companyId, id, deletedAt: null },
          include: {
            expenses: {
              where: { deletedAt: null },
              include: expenseLifecycleInclude,
            },
          },
        }),
        'Maintenance',
      );
      const { expenses, scheduleEnabled, ...values } = d;
      const next = { ...old, ...values };
      this.oneAsset(next);
      await validateReferences(
        tx,
        a.companyId,
        {
          truckId: next.truckId ?? undefined,
          trailerId: next.trailerId ?? undefined,
          vendorId: next.vendorId ?? undefined,
        },
        { existing: { vendorId: old.vendorId ?? undefined } },
      );
      const assetChanged =
        old.truckId !== next.truckId || old.trailerId !== next.trailerId;
      const ids = expenses?.flatMap((expense) =>
        expense.id ? [expense.id] : [],
      );
      invariant(
        !ids || new Set(ids).size === ids.length,
        ErrorCode.VALIDATION_ERROR,
        'Each expense can appear only once.',
        422,
      );
      for (const expenseId of ids ?? [])
        found(
          old.expenses.find((expense) => expense.id === expenseId),
          'Linked expense',
        );
      const removed = expenses
        ? old.expenses.filter((expense) => !ids!.includes(expense.id))
        : [];
      for (const expense of removed)
        assertEligible(expenseDeletionEligibility(expense));
      await tx.maintenanceRecord.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: {
          ...values,
          ...(await syncMaintenanceSchedule(
            tx,
            this.audit,
            a,
            { ...next, scheduleEnabled },
            old,
          )),
        },
      });
      for (const expense of removed)
        await this.expenses.archiveInTransaction(tx, a, expense.id);
      const changes: MaintenanceExpenseChangeDto[] =
        expenses ?? old.expenses.map((expense) => ({ id: expense.id }));
      for (const change of changes) {
        const { id: expenseId, ...input } = change;
        if (expenseId) {
          if (assetChanged || Object.keys(input).length)
            await this.expenses.updateInTransaction(tx, a, expenseId, {
              ...input,
              ...(assetChanged
                ? { truckId: next.truckId, trailerId: next.trailerId }
                : {}),
            } as Parameters<ExpensesService['updateInTransaction']>[3]);
        } else {
          invariant(
            input.categoryId && input.date && input.amount,
            ErrorCode.VALIDATION_ERROR,
            'New expenses need a category, date, and amount.',
            422,
          );
          await this.expenses.createInTransaction(tx, a, {
            ...input,
            categoryId: input.categoryId,
            date: input.date,
            amount: input.amount,
            maintenanceRecordId: id,
            truckId: next.truckId ?? undefined,
            trailerId: next.trailerId ?? undefined,
          });
        }
      }
      await this.audit.write(tx, a, 'MaintenanceRecord', id, 'UPDATE', {
        oldValue: { serviceType: old.serviceType },
        newValue: {
          serviceType: next.serviceType,
          removedExpenseIds: removed.map((e) => e.id),
        },
      });
      return this.read(tx, a, id);
    });
  }
  remove(a: Actor, id: string) {
    return this.db.transaction(async (tx) => {
      const old = found(
        await tx.maintenanceRecord.findFirst({
          where: { companyId: a.companyId, id, deletedAt: null },
          include: {
            expenses: {
              where: { deletedAt: null },
              include: expenseLifecycleInclude,
            },
          },
        }),
        'Maintenance',
      );
      assertEligible(maintenanceLifecycle(old).delete!);
      for (const expense of old.expenses)
        await this.expenses.archiveInTransaction(tx, a, expense.id);
      const result = await tx.maintenanceRecord.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: { deletedAt: new Date(), deletedByUserId: a.id },
      });
      await this.audit.write(
        tx,
        a,
        'MaintenanceRecord',
        id,
        'MAINTENANCE_DELETED',
        {
          oldValue: {
            expenseIds: old.expenses.map((e) => e.id),
            cost: sum(old.expenses.map((e) => e.amount)).toFixed(2),
          },
        },
      );
      return result;
    });
  }
  schedules(a: Actor, q: ListQuery) {
    return readPage(
      this.db.maintenanceSchedule,
      maintenanceScheduleWhere(a, q),
      q,
      maintenanceScheduleReadOptions,
    );
  }
  createSchedule(a: Actor, d: CreateScheduleDto) {
    return this.db.transaction(async (tx) => {
      this.oneAsset(d);
      invariant(
        d.nextDueMileage != null || d.nextDueDate,
        ErrorCode.VALIDATION_ERROR,
        'A schedule requires a next due mileage or next due date.',
        422,
      );
      await validateReferences(tx, a.companyId, d);
      validateInterval(d.intervalValue, d.intervalUnit);
      const schedule = await tx.maintenanceSchedule.create({
        data: { ...d, companyId: a.companyId },
      });
      await this.audit.write(
        tx,
        a,
        'MaintenanceSchedule',
        schedule.id,
        'CREATE',
      );
      return schedule;
    });
  }
  updateSchedule(a: Actor, id: string, d: UpdateScheduleDto) {
    return this.db.transaction(async (tx) => {
      const old = found(
        await tx.maintenanceSchedule.findFirst({
          where: { companyId: a.companyId, id, deletedAt: null },
        }),
        'Schedule',
      );
      const next = { ...old, ...d };
      this.oneAsset(next);
      validateInterval(next.intervalValue, next.intervalUnit);
      invariant(
        next.status !== MaintenanceScheduleStatus.ACTIVE ||
          next.nextDueMileage != null ||
          next.nextDueDate,
        ErrorCode.VALIDATION_ERROR,
        'An active schedule requires a next due mileage or date.',
        422,
      );
      await validateReferences(tx, a.companyId, d);
      const schedule = await tx.maintenanceSchedule.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: d,
      });
      await this.audit.write(tx, a, 'MaintenanceSchedule', id, 'UPDATE');
      return schedule;
    });
  }
  removeSchedule(a: Actor, id: string) {
    return this.db.transaction(async (tx) => {
      found(
        await tx.maintenanceSchedule.findFirst({
          where: { companyId: a.companyId, id, deletedAt: null },
        }),
        'Maintenance schedule',
      );
      const result = await tx.maintenanceSchedule.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: {
          deletedAt: new Date(),
          deletedByUserId: a.id,
          status: MaintenanceScheduleStatus.INACTIVE,
        },
      });
      await this.audit.write(
        tx,
        a,
        'MaintenanceSchedule',
        id,
        'SCHEDULE_DELETED',
      );
      return result;
    });
  }
  private oneAsset(d: { truckId?: string | null; trailerId?: string | null }) {
    invariant(
      Boolean(d.truckId) !== Boolean(d.trailerId),
      ErrorCode.VALIDATION_ERROR,
      'Maintenance service requires exactly one truck or trailer.',
      422,
    );
  }

  detail(a: Actor, id: string) {
    return readDetail(
      this.db.maintenanceRecord,
      { ...maintenanceWhere(a, new ListQuery()), id },
      { ...maintenanceReadOptions },
    );
  }

  async stats(a: Actor, q: ListQuery) {
    const filters = await this.queryWhere(a, q),
      where = filters,
      delegate = this.db.maintenanceRecord;

    const filtered = Object.keys(filters).some(
      (key) => !['companyId', 'deletedAt'].includes(key),
    );
    const [values, total, schedules] = await Promise.all([
      this.db.expense.aggregate({
        where: {
          companyId: a.companyId,
          deletedAt: null,
          maintenanceRecord: where,
        },
        _sum: { amount: true },
      }),
      delegate.count({ where }),
      this.db.maintenanceSchedule.findMany({
        where: {
          companyId: a.companyId,
          status: MaintenanceScheduleStatus.ACTIVE,
          deletedAt: null,
          ...(filtered
            ? {
                OR: [
                  { truck: { maintenanceRecord_truck: { some: where } } },
                  { trailer: { maintenanceRecord_trailer: { some: where } } },
                ],
              }
            : {}),
        },
        select: {
          nextDueDate: true,
          nextDueMileage: true,
          truck: { select: { currentOdometer: true } },
        },
      }),
    ]);
    return {
      cost: values._sum.amount ?? decimal(0),
      total,
      due: schedules.filter(
        (s) =>
          (s.nextDueDate && s.nextDueDate.getTime() <= Date.now()) ||
          (s.nextDueMileage &&
            Number(s.truck?.currentOdometer ?? 0) >= Number(s.nextDueMileage)),
      ).length,
    };
  }
  private async queryWhere(a: Actor, q: ListQuery) {
    const raw = q.filters ?? q.columnFilters;
    columnFilterWhere(columns, raw);
    const filters = parseColumnFilters(raw);
    const where = maintenanceWhere(a, {
      ...q,
      filters: JSON.stringify(filters.filter((f) => f.field !== 'cost')),
      columnFilters: undefined,
    });
    for (const filter of filters.filter((f) => f.field === 'cost')) {
      const predicate = columnFilterWhere(
        { cost: columns.cost },
        JSON.stringify([filter]),
      )[0].cost;
      const numeric =
        typeof predicate === 'object' ? predicate : { equals: predicate };
      const matches = await this.db.expense.groupBy({
        by: ['maintenanceRecordId'],
        where: {
          companyId: a.companyId,
          deletedAt: null,
          maintenanceRecordId: { not: null },
        },
        having: { amount: { _sum: numeric as Prisma.NestedDecimalFilter } },
      });
      const values = (
        Array.isArray(filter.value) ? filter.value : [filter.value]
      ).map((v) => decimal(String(v)));
      const value = values[0];
      const zeroMatches =
        filter.matchMode === 'in'
          ? values.some((v) => v.eq(0))
          : filter.matchMode === 'notEquals'
            ? !value.eq(0)
            : filter.matchMode === 'gt'
              ? decimal(0).gt(value)
              : filter.matchMode === 'gte'
                ? decimal(0).gte(value)
                : filter.matchMode === 'lt'
                  ? decimal(0).lt(value)
                  : filter.matchMode === 'lte'
                    ? decimal(0).lte(value)
                    : value.eq(0);
      where.AND = [
        ...(where.AND ?? []),
        {
          OR: [
            { id: { in: matches.map((row) => row.maintenanceRecordId!) } },
            ...(zeroMatches
              ? [{ expenses: { none: { deletedAt: null } } }]
              : []),
          ],
        },
      ];
    }
    return where;
  }
  maintenanceScheduleDetail(a: Actor, id: string) {
    return readDetail(
      this.db.maintenanceSchedule,
      { ...maintenanceScheduleWhere(a, new ListQuery()), id },
      maintenanceScheduleReadOptions,
    );
  }
}
