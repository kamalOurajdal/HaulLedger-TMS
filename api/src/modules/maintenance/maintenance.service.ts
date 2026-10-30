import { ErrorCode } from '../../common/domain/error-code.js';
import {
  MaintenanceStatus,
  MaintenanceScheduleStatus,
} from './maintenance.enums.js';
import {
  assertEligible,
  lifecycleReason,
} from '../../common/domain/lifecycle.js';
import { operationalCostLifecycle } from '../expenses/operational-cost.lifecycle.js';
import { expenseLifecycleInclude } from '../expenses/expenses.lifecycle.js';
import { consumeInbox } from '../inbox/consume-inbox.js';

import { Inject, Injectable } from '@nestjs/common';
import { found, invariant } from '../../common/domain/domain-error.js';

import { positive } from '../../common/domain/money.js';
import { ListQuery } from '../../common/query/list-query.dto.js';
import {
  aggregateMetrics,
  readDetail,
  readPage,
} from '../../common/query/read-model.js';
import { AuditService } from '../../database/audit.service.js';
import { PrismaService } from '../../database/prisma.service.js';
import { validateReferences } from '../../database/references.js';
import type { Actor } from '../auth/actor.js';
import { ExpenseCategoryKey } from '../expenses/expenses.enums.js';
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
  list(a: Actor, q: ListQuery) {
    return readPage(this.db.maintenanceRecord, maintenanceWhere(a, q), q, {
      ...maintenanceReadOptions,
    });
  }
  async get(a: Actor, id: string) {
    return found(
      await this.db.maintenanceRecord.findFirst({
        where: { companyId: a.companyId, id, deletedAt: null },
        include: { expense: true },
      }),
      'Maintenance',
    );
  }
  create(a: Actor, d: CreateMaintenanceDto) {
    return this.db.transaction(async (tx) => {
      if (!d.partsOnly) this.oneAsset(d);
      positive(d.cost);
      await validateReferences(tx, a.companyId, d);
      const category = found(
        await tx.expenseCategory.findFirst({
          where: {
            companyId: a.companyId,
            systemKey: ExpenseCategoryKey.MAINTENANCE,
            active: true,
          },
        }),
        'Maintenance category',
      );
      const expense = await this.expenses.createInTransaction(tx, a, {
        categoryId: category.id,
        truckId: d.truckId,
        trailerId: d.trailerId,
        vendorId: d.vendorId,
        date: d.serviceDate,
        amount: d.cost,
        description: d.description ?? d.serviceType,
        paidBy: d.paidBy,
        driverId: d.driverId,
        tripId: d.tripId,
        driverAdjustmentType: d.driverAdjustmentType,
        driverAdjustmentPercent: d.driverAdjustmentPercent,
      });
      await consumeInbox(tx, a, d.sourceInboxId, { expenseId: expense.id });
      if (d.partsOnly) return { expense, maintenance: null };
      const {
        partsOnly,
        sourceInboxId: _sourceInboxId,
        paidBy: _paidBy,
        driverId: _driverId,
        tripId: _tripId,
        driverAdjustmentType: _driverAdjustmentType,
        driverAdjustmentPercent: _driverAdjustmentPercent,
        ...values
      } = d;
      void partsOnly;
      const maintenance = await tx.maintenanceRecord.create({
        data: { ...values, companyId: a.companyId, expenseId: expense.id },
      });
      return { expense, maintenance };
    });
  }
  update(a: Actor, id: string, d: UpdateMaintenanceDto) {
    return this.db.transaction(async (tx) => {
      const old = found(
        await tx.maintenanceRecord.findFirst({
          where: {
            companyId: a.companyId,
            id,
            deletedAt: null,
            voidedAt: null,
          },
        }),
        'Maintenance',
      );
      const next = { ...old, ...d };
      this.oneAsset(next);
      positive(next.cost);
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
      const {
        paidBy,
        driverId,
        tripId,
        driverAdjustmentType,
        driverAdjustmentPercent,
        ...values
      } = d;
      if (old.expenseId)
        await this.expenses.updateInTransaction(
          tx,
          a,
          old.expenseId,
          {
            amount: next.cost.toString(),
            date: next.serviceDate,
            truckId: next.truckId ?? undefined,
            trailerId: next.trailerId ?? undefined,
            vendorId: next.vendorId ?? undefined,
            description: next.description ?? undefined,
            paidBy,
            driverId,
            tripId,
            driverAdjustmentType,
            driverAdjustmentPercent,
          },
          true,
        );
      await this.audit.write(tx, a, 'MaintenanceRecord', id, 'UPDATE', {
        oldValue: { cost: old.cost.toString() },
        newValue: { cost: next.cost.toString() },
      });
      return tx.maintenanceRecord.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: values,
      });
    });
  }
  remove(a: Actor, id: string) {
    return this.db.transaction(async (tx) => {
      const old = found(
        await tx.maintenanceRecord.findFirst({
          where: {
            companyId: a.companyId,
            id,
            deletedAt: null,
            voidedAt: null,
          },
          include: { expense: { include: expenseLifecycleInclude } },
        }),
        'Maintenance',
      );
      assertEligible(operationalCostLifecycle(old).delete!);
      if (old.expenseId)
        await this.expenses.archiveInTransaction(tx, a, old.expenseId);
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
        d.intervalDays || d.intervalMiles,
        ErrorCode.VALIDATION_ERROR,
        'A schedule requires a mileage or day interval.',
        422,
      );
      await validateReferences(tx, a.companyId, d);
      return tx.maintenanceSchedule.create({
        data: { ...d, companyId: a.companyId },
      });
    });
  }
  updateSchedule(a: Actor, id: string, d: UpdateScheduleDto) {
    return this.db.transaction(async (tx) => {
      const old = found(
        await tx.maintenanceSchedule.findFirst({
          where: { companyId: a.companyId, id },
        }),
        'Schedule',
      );
      this.oneAsset({ ...old, ...d });
      await validateReferences(tx, a.companyId, d);
      return tx.maintenanceSchedule.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: d,
      });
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

  void(a: Actor, id: string, reason: string) {
    reason = lifecycleReason(reason);
    return this.db.transaction(async (tx) => {
      const row = found(
        await tx.maintenanceRecord.findFirst({
          where: { companyId: a.companyId, id, deletedAt: null },
        }),
        'MaintenanceRecord',
      );
      invariant(
        !row.voidedAt,
        ErrorCode.ALREADY_VOID,
        'This record is already void.',
      );
      if (row.expenseId)
        await this.expenses.voidInTransaction(
          tx,
          a,
          row.expenseId,
          reason,
          true,
        );
      const result = await tx.maintenanceRecord.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: {
          voidedAt: new Date(),
          voidedByUserId: a.id,
          voidReason: reason,
          statusBeforeVoid: MaintenanceStatus.RECORDED,
        },
      });
      await this.audit.write(
        tx,
        a,
        'MaintenanceRecord',
        id,
        'MAINTENANCE_VOIDED',
        { newValue: { reason, expenseId: row.expenseId } },
      );
      return result;
    });
  }

  detail(a: Actor, id: string) {
    return readDetail(
      this.db.maintenanceRecord,
      { ...maintenanceWhere(a, new ListQuery()), id },
      { ...maintenanceReadOptions },
    );
  }

  async stats(a: Actor, q: ListQuery) {
    const filters = maintenanceWhere(a, q),
      where = { AND: [filters, { voidedAt: null }] },
      delegate = this.db.maintenanceRecord;
    const { count, totals } = aggregateMetrics(delegate, where);

    const filtered = Object.keys(filters).some(
      (key) => !['companyId', 'deletedAt'].includes(key),
    );
    const [values, total, schedules] = await Promise.all([
      totals(['cost']),
      count(),
      this.db.maintenanceSchedule.findMany({
        where: {
          companyId: a.companyId,
          status: MaintenanceScheduleStatus.ACTIVE,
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
      cost: values.cost,
      total,
      due: schedules.filter(
        (s) =>
          (s.nextDueDate && s.nextDueDate.getTime() <= Date.now()) ||
          (s.nextDueMileage &&
            Number(s.truck?.currentOdometer ?? 0) >= Number(s.nextDueMileage)),
      ).length,
    };
  }
  maintenanceScheduleDetail(a: Actor, id: string) {
    return readDetail(
      this.db.maintenanceSchedule,
      { ...maintenanceScheduleWhere(a, new ListQuery()), id },
      maintenanceScheduleReadOptions,
    );
  }
}
