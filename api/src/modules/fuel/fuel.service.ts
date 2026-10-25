import { Injectable, Inject } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service.js';
import { ExpensesService } from '../expenses/expenses.service.js';
import { ExpenseAllocationService } from '../expenses/expense-allocation.service.js';
import { AuditService } from '../../database/audit.service.js';
import { validateReferences } from '../../database/references.js';
import { found } from '../../common/domain/domain-error.js';
import { money, positive } from '../../common/domain/money.js';
import { paged, pageArgs, dateRange } from '../../common/dto/query.dto.js';
import type { Actor } from '../auth/actor.js';
import { CreateFuelDto, UpdateFuelDto, FuelQuery } from './fuel.dto.js';
@Injectable()
export class FuelService {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(ExpensesService) private readonly expenses: ExpensesService,
    @Inject(ExpenseAllocationService)
    private readonly allocations: ExpenseAllocationService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}
  async list(a: Actor, q: FuelQuery) {
    const where = {
      companyId: a.companyId,
      deletedAt: null,
      truckId: q.truckId,
      driverId: q.driverId,
      tripId: q.tripId,
      fuelType: q.fuelType,
      state: q.state,
      date: dateRange(q),
    };
    const [rows, total] = await Promise.all([
      this.db.fuelTransaction.findMany({ where, ...pageArgs(q) }),
      this.db.fuelTransaction.count({ where }),
    ]);
    return paged(rows, total, q);
  }
  async get(a: Actor, id: string) {
    return found(
      await this.db.fuelTransaction.findFirst({
        where: { companyId: a.companyId, id, deletedAt: null },
        include: { expense: true },
      }),
      'Fuel transaction',
    );
  }
  create(a: Actor, d: CreateFuelDto) {
    return this.db.transaction(async (tx) => {
      positive(d.gallons, 'Gallons');
      positive(d.pricePerGallon, 'Price per gallon');
      const amount = money(
        d.totalAmount ?? positive(d.gallons).mul(d.pricePerGallon),
      );
      positive(amount);
      const category = found(
        await tx.expenseCategory.findFirst({
          where: {
            companyId: a.companyId,
            systemKey: d.fuelType === 'DEF' ? 'DEF' : 'FUEL',
            active: true,
          },
        }),
        'Fuel category',
      );
      const expense = await this.expenses.createInTransaction(tx, a, {
        categoryId: category.id,
        truckId: d.truckId,
        driverId: d.driverId,
        tripId: d.tripId,
        loadId: d.loadId,
        vendorId: d.vendorId,
        date: d.date,
        amount: amount.toString(),
        paidBy: d.paidBy,
        driverAdjustmentType: d.driverAdjustmentType,
        driverAdjustmentPercent: d.driverAdjustmentPercent,
        description: `${d.fuelType ?? 'DIESEL'} purchase`,
      });
      const {
        paidBy: _,
        driverAdjustmentType: __,
        driverAdjustmentPercent: ___,
        ...values
      } = d;
      return tx.fuelTransaction.create({
        data: {
          ...values,
          state: d.state?.toUpperCase(),
          totalAmount: amount,
          companyId: a.companyId,
          expenseId: expense.id,
        },
      });
    });
  }
  update(a: Actor, id: string, d: UpdateFuelDto) {
    return this.db.transaction(async (tx) => {
      const old = found(
        await tx.fuelTransaction.findFirst({
          where: { companyId: a.companyId, id, deletedAt: null },
          include: {
            expense: { include: { driverExpenseAdjustment_expense: true } },
          },
        }),
        'Fuel transaction',
      );
      await this.expenses.assertUnsettled(tx, a.companyId, old.expenseId);
      const {
        paidBy,
        driverAdjustmentType,
        driverAdjustmentPercent,
        ...values
      } = d;
      const next = { ...old, ...values };
      await validateReferences(tx, a.companyId, {
        ...next,
        driverId: next.driverId ?? undefined,
        tripId: next.tripId ?? undefined,
        loadId: next.loadId ?? undefined,
        vendorId: next.vendorId ?? undefined,
      });
      positive(next.gallons, 'Gallons');
      positive(next.pricePerGallon, 'Price per gallon');
      const amount = money(
        d.totalAmount ??
          (d.gallons !== undefined || d.pricePerGallon !== undefined
            ? positive(next.gallons).mul(next.pricePerGallon)
            : old.totalAmount),
      );
      positive(amount);
      const category = found(
        await tx.expenseCategory.findFirst({
          where: {
            companyId: a.companyId,
            systemKey: next.fuelType === 'DEF' ? 'DEF' : 'FUEL',
          },
        }),
        'Fuel category',
      );
      await tx.expense.update({
        where: { companyId_id: { companyId: a.companyId, id: old.expenseId } },
        data: {
          amount,
          categoryId: category.id,
          truckId: next.truckId,
          driverId: next.driverId,
          tripId: next.tripId,
          loadId: next.loadId,
          vendorId: next.vendorId,
          date: next.date,
          paidBy,
        },
      });
      const adj = old.expense.driverExpenseAdjustment_expense[0];
      await this.expenses.adjustment(tx, a, old.expenseId, {
        driverId: next.driverId ?? undefined,
        amount: amount.toString(),
        paidBy: paidBy ?? old.expense.paidBy,
        driverAdjustmentType: driverAdjustmentType ?? adj?.type,
        driverAdjustmentPercent:
          driverAdjustmentPercent ?? adj?.percentage.toString(),
      });
      if (next.tripId && !next.loadId) {
        const manual = await tx.expenseAllocation.findMany({
          where: { companyId: a.companyId, expenseId: old.expenseId },
        });
        await this.allocations.allocate(
          tx,
          a.companyId,
          old.expenseId,
          old.expense.allocationMethod,
          manual.map((v) => ({
            loadId: v.loadId,
            amount: v.amount.toString(),
          })),
        );
      } else
        await tx.expenseAllocation.deleteMany({
          where: { companyId: a.companyId, expenseId: old.expenseId },
        });
      await this.audit.write(tx, a, 'FuelTransaction', id, 'UPDATE', {
        oldValue: { amount: old.totalAmount.toString() },
        newValue: { amount: amount.toString() },
      });
      return tx.fuelTransaction.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: { ...values, state: d.state?.toUpperCase(), totalAmount: amount },
      });
    });
  }
  remove(a: Actor, id: string) {
    return this.db.transaction(async (tx) => {
      const fuel = found(
        await tx.fuelTransaction.findFirst({
          where: { companyId: a.companyId, id, deletedAt: null },
        }),
        'Fuel transaction',
      );
      await this.expenses.archiveInTransaction(tx, a, fuel.expenseId);
      return tx.fuelTransaction.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: { deletedAt: new Date(), deletedBy: a.id },
      });
    });
  }
}
