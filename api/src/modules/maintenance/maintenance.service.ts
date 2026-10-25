import { Injectable, Inject } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service.js';
import { ExpensesService } from '../expenses/expenses.service.js';
import { AuditService } from '../../database/audit.service.js';
import { validateReferences } from '../../database/references.js';
import { found, invariant } from '../../common/domain/domain-error.js';
import { positive } from '../../common/domain/money.js';
import {
  PageQuery,
  paged,
  pageArgs,
  dateRange,
} from '../../common/dto/query.dto.js';
import type { Actor } from '../auth/actor.js';
import {
  CreateMaintenanceDto,
  UpdateMaintenanceDto,
  CreateScheduleDto,
  UpdateScheduleDto,
} from './maintenance.dto.js';
@Injectable()
export class MaintenanceService {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(ExpensesService) private readonly expenses: ExpensesService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}
  async list(a: Actor, q: PageQuery) {
    const where = {
      companyId: a.companyId,
      deletedAt: null,
      truckId: q.truckId,
      serviceDate: dateRange(q),
    };
    const [rows, total] = await Promise.all([
      this.db.maintenanceRecord.findMany({ where, ...pageArgs(q) }),
      this.db.maintenanceRecord.count({ where }),
    ]);
    return paged(rows, total, q);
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
            systemKey: 'MAINTENANCE',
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
        loadId: d.loadId,
        allocationMethod: d.allocationMethod,
        driverAdjustmentType: d.driverAdjustmentType,
        driverAdjustmentPercent: d.driverAdjustmentPercent,
      });
      if (d.partsOnly) return { expense, maintenance: null };
      const {
        partsOnly,
        paidBy,
        driverId,
        tripId,
        loadId,
        allocationMethod,
        driverAdjustmentType,
        driverAdjustmentPercent,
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
          where: { companyId: a.companyId, id, deletedAt: null },
        }),
        'Maintenance',
      );
      const next = { ...old, ...d };
      this.oneAsset(next);
      positive(next.cost);
      await validateReferences(tx, a.companyId, {
        truckId: next.truckId ?? undefined,
        trailerId: next.trailerId ?? undefined,
        vendorId: next.vendorId ?? undefined,
      });
      const {
        paidBy,
        driverId,
        tripId,
        loadId,
        allocationMethod,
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
            loadId,
            allocationMethod,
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
          where: { companyId: a.companyId, id, deletedAt: null },
        }),
        'Maintenance',
      );
      if (old.expenseId)
        await this.expenses.archiveInTransaction(tx, a, old.expenseId);
      return tx.maintenanceRecord.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: { deletedAt: new Date(), deletedBy: a.id },
      });
    });
  }
  async schedules(a: Actor, q: PageQuery) {
    const where = { companyId: a.companyId, truckId: q.truckId };
    const [rows, total] = await Promise.all([
      this.db.maintenanceSchedule.findMany({ where, ...pageArgs(q) }),
      this.db.maintenanceSchedule.count({ where }),
    ]);
    return paged(rows, total, q);
  }
  createSchedule(a: Actor, d: CreateScheduleDto) {
    return this.db.transaction(async (tx) => {
      this.oneAsset(d);
      invariant(
        d.intervalDays || d.intervalMiles,
        'VALIDATION_ERROR',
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
      'VALIDATION_ERROR',
      'Maintenance service requires exactly one truck or trailer.',
      422,
    );
  }
}
