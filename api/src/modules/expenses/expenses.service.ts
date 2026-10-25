import { Injectable, Inject } from '@nestjs/common';
import {
  PrismaService,
  type Transaction,
} from '../../database/prisma.service.js';
import { AuditService } from '../../database/audit.service.js';
import { validateReferences } from '../../database/references.js';
import { ExpenseAllocationService } from './expense-allocation.service.js';
import { found, invariant } from '../../common/domain/domain-error.js';
import { positive, money, percentOf, sum } from '../../common/domain/money.js';
import {
  pageArgs,
  paged,
  dateRange,
  PageQuery,
} from '../../common/dto/query.dto.js';
import type { Actor } from '../auth/actor.js';
import {
  CreateExpenseDto,
  UpdateExpenseDto,
  AllocateExpenseDto,
  ExpenseQuery,
  CreateCategoryDto,
  UpdateCategoryDto,
} from './expenses.dto.js';
@Injectable()
export class ExpensesService {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(ExpenseAllocationService)
    private readonly allocations: ExpenseAllocationService,
  ) {}
  async list(a: Actor, q: ExpenseQuery) {
    const where = {
      companyId: a.companyId,
      deletedAt: null,
      categoryId: q.categoryId,
      loadId: q.loadId,
      tripId: q.tripId,
      driverId: q.driverId,
      truckId: q.truckId,
      paidBy: q.paidBy,
      date: dateRange(q),
      description: q.search
        ? { contains: q.search, mode: 'insensitive' as const }
        : undefined,
    };
    const [rows, total] = await Promise.all([
      this.db.expense.findMany({
        where,
        ...pageArgs(q),
        include: { category: true, vendor: true },
      }),
      this.db.expense.count({ where }),
    ]);
    return paged(rows, total, q);
  }
  async get(a: Actor, id: string) {
    const expense = found(
      await this.db.expense.findFirst({
        where: { id, companyId: a.companyId, deletedAt: null },
        include: {
          category: true,
          vendor: true,
          expenseAllocation_expense: true,
          driverExpenseAdjustment_expense: true,
        },
      }),
      'Expense',
    );
    const {
      expenseAllocation_expense,
      driverExpenseAdjustment_expense,
      ...rest
    } = expense;
    return {
      ...rest,
      allocations: expenseAllocation_expense,
      driverAdjustments: driverExpenseAdjustment_expense,
      unallocatedAmount: expense.loadId
        ? money(0)
        : expense.amount.minus(
            sum(expenseAllocation_expense.map((v) => v.amount)),
          ),
    };
  }
  create(a: Actor, d: CreateExpenseDto) {
    return this.db.transaction((tx) => this.createInTransaction(tx, a, d));
  }
  async createInTransaction(tx: Transaction, a: Actor, d: CreateExpenseDto) {
    positive(d.amount);
    await validateReferences(tx, a.companyId, d);
    const { driverAdjustmentType, driverAdjustmentPercent, ...values } = d;
    const company = found(
      await tx.company.findUnique({ where: { id: a.companyId } }),
      'Company',
    );
    const expense = await tx.expense.create({
      data: {
        ...values,
        amount: money(d.amount),
        companyId: a.companyId,
        allocationMethod: d.allocationMethod ?? company.defaultAllocationMethod,
      },
    });
    await this.adjustment(tx, a, expense.id, {
      ...d,
      driverAdjustmentType:
        driverAdjustmentType ?? (d.paidBy === 'DRIVER' ? 'REIMBURSE' : 'NONE'),
      driverAdjustmentPercent,
    });
    if (expense.tripId && !expense.loadId)
      await this.allocations.allocate(
        tx,
        a.companyId,
        expense.id,
        expense.allocationMethod,
      );
    await this.audit.write(tx, a, 'Expense', expense.id, 'CREATE', {
      newValue: {
        amount: expense.amount.toString(),
        categoryId: expense.categoryId,
      },
    });
    return expense;
  }
  update(a: Actor, id: string, d: UpdateExpenseDto) {
    return this.db.transaction((tx) => this.updateInTransaction(tx, a, id, d));
  }
  async updateInTransaction(
    tx: Transaction,
    a: Actor,
    id: string,
    d: UpdateExpenseDto,
    linked = false,
  ) {
    const old = found(
      await tx.expense.findFirst({
        where: { id, companyId: a.companyId, deletedAt: null },
      }),
      'Expense',
    );
    if (linked) await this.assertUnsettled(tx, a.companyId, id);
    else await this.mutable(tx, a, id);
    const existing = await tx.driverExpenseAdjustment.findFirst({
      where: { companyId: a.companyId, expenseId: id },
    });
    const { driverAdjustmentType, driverAdjustmentPercent, ...values } = d;
    const next = {
      ...old,
      ...values,
      amount: d.amount ?? old.amount.toString(),
      driverAdjustmentType: driverAdjustmentType ?? existing?.type,
      driverAdjustmentPercent:
        driverAdjustmentPercent ?? existing?.percentage.toString(),
    };
    positive(next.amount);
    await validateReferences(tx, a.companyId, {
      ...next,
      vendorId: next.vendorId ?? undefined,
      truckId: next.truckId ?? undefined,
      trailerId: next.trailerId ?? undefined,
      tripId: next.tripId ?? undefined,
      loadId: next.loadId ?? undefined,
      driverId: next.driverId ?? undefined,
    });
    const saved = await tx.expense.update({
      where: { companyId_id: { companyId: a.companyId, id } },
      data: values,
    });
    await this.adjustment(tx, a, id, {
      ...next,
      driverId: next.driverId ?? undefined,
    });
    const manual = await tx.expenseAllocation.findMany({
      where: { companyId: a.companyId, expenseId: id },
    });
    if (saved.tripId && !saved.loadId)
      await this.allocations.allocate(
        tx,
        a.companyId,
        id,
        saved.allocationMethod,
        manual.map((v) => ({
          loadId: v.loadId,
          amount: v.amount.toString(),
        })),
      );
    else
      await tx.expenseAllocation.deleteMany({
        where: { companyId: a.companyId, expenseId: id },
      });
    await this.audit.write(tx, a, 'Expense', id, 'UPDATE', {
      oldValue: { amount: old.amount.toString() },
      newValue: { amount: saved.amount.toString() },
    });
    return saved;
  }
  private async mutable(tx: Transaction, a: Actor, id: string) {
    const fuel = await tx.fuelTransaction.findFirst({
      where: { companyId: a.companyId, expenseId: id },
    });
    const maintenance = await tx.maintenanceRecord.findFirst({
      where: { companyId: a.companyId, expenseId: id },
    });
    invariant(
      !fuel && !maintenance,
      'LINKED_OPERATION',
      'Update or archive this cost through its fuel or maintenance workflow.',
    );
    await this.assertUnsettled(tx, a.companyId, id);
  }
  async assertUnsettled(tx: Transaction, companyId: string, expenseId: string) {
    const reserved = await tx.settlementLineItem.findFirst({
      where: {
        companyId,
        expenseAdjustment: { expenseId, companyId },
        settlement: { status: { not: 'VOID' } },
      },
    });
    invariant(
      !reserved,
      'SETTLEMENT_LOCKED',
      'This expense is included in a settlement and cannot be changed.',
    );
  }
  async adjustment(
    tx: Transaction,
    a: Actor,
    expenseId: string,
    d: {
      driverId?: string;
      paidBy?: string;
      amount: string;
      driverAdjustmentType?: string;
      driverAdjustmentPercent?: string;
    },
  ) {
    const type = d.driverAdjustmentType ?? 'NONE';
    if (type === 'NONE') {
      await tx.driverExpenseAdjustment.updateMany({
        where: { companyId: a.companyId, expenseId },
        data: { type: 'NONE', amount: 0, percentage: 0 },
      });
      return;
    }
    invariant(
      d.driverId,
      'VALIDATION_ERROR',
      'A driver is required for an expense adjustment.',
      422,
    );
    invariant(
      (type === 'REIMBURSE' && d.paidBy === 'DRIVER') ||
        (type === 'DEDUCT' && d.paidBy === 'COMPANY'),
      'INVALID_ADJUSTMENT',
      'Driver-paid expenses may be reimbursed; company-paid expenses may be deducted.',
      422,
    );
    const driver = found(
      await tx.driver.findFirst({
        where: { companyId: a.companyId, id: d.driverId },
      }),
      'Driver',
    );
    const percentage =
      d.driverAdjustmentPercent ??
      (type === 'REIMBURSE'
        ? driver.defaultReimbursementPercent
        : driver.defaultDeductionPercent
      ).toString();
    const values = {
      driverId: d.driverId,
      type: type === 'REIMBURSE' ? ('REIMBURSE' as const) : ('DEDUCT' as const),
      percentage,
      amount: percentOf(d.amount, percentage),
    };
    await tx.driverExpenseAdjustment.upsert({
      where: { companyId_expenseId: { companyId: a.companyId, expenseId } },
      create: { ...values, companyId: a.companyId, expenseId },
      update: values,
    });
  }
  remove(a: Actor, id: string) {
    return this.db.transaction(async (tx) => {
      found(
        await tx.expense.findFirst({
          where: { companyId: a.companyId, id, deletedAt: null },
        }),
        'Expense',
      );
      await this.mutable(tx, a, id);
      return this.archiveInTransaction(tx, a, id);
    });
  }
  async archiveInTransaction(tx: Transaction, a: Actor, id: string) {
    await this.assertUnsettled(tx, a.companyId, id);
    await tx.expenseAllocation.deleteMany({
      where: { companyId: a.companyId, expenseId: id },
    });
    const result = await tx.expense.update({
      where: { companyId_id: { companyId: a.companyId, id } },
      data: { deletedAt: new Date(), deletedBy: a.id },
    });
    await this.audit.write(tx, a, 'Expense', id, 'ARCHIVE');
    return result;
  }
  allocate(a: Actor, id: string, d: AllocateExpenseDto) {
    return this.db.transaction(async (tx) => {
      const result = await this.allocations.allocate(
        tx,
        a.companyId,
        id,
        d.method,
        d.allocations,
      );
      await this.audit.write(tx, a, 'Expense', id, 'ALLOCATE', {
        newValue: {
          method: d.method,
          unallocatedAmount: result.unallocatedAmount.toString(),
        },
      });
      return result;
    });
  }
  reorderCategories(a: Actor, ids: string[]) {
    return this.db.transaction(async (tx) => {
      invariant(
        (await tx.expenseCategory.count({
          where: { companyId: a.companyId, id: { in: ids } },
        })) === ids.length,
        'NOT_FOUND',
        'A category was not found.',
        404,
      );
      for (const [sortOrder, id] of ids.entries())
        await tx.expenseCategory.update({
          where: { companyId_id: { companyId: a.companyId, id } },
          data: { sortOrder },
        });
      return { updated: ids.length };
    });
  }
  async categories(a: Actor, q: PageQuery) {
    const where = { companyId: a.companyId };
    const [rows, total] = await Promise.all([
      this.db.expenseCategory.findMany({ where, ...pageArgs(q) }),
      this.db.expenseCategory.count({ where }),
    ]);
    return paged(rows, total, q);
  }
  createCategory(a: Actor, d: CreateCategoryDto) {
    return this.db.transaction(async (tx) => {
      if (d.parentId)
        found(
          await tx.expenseCategory.findFirst({
            where: { companyId: a.companyId, id: d.parentId },
          }),
          'Parent category',
        );
      return tx.expenseCategory.create({
        data: { ...d, companyId: a.companyId },
      });
    });
  }
  updateCategory(a: Actor, id: string, d: UpdateCategoryDto) {
    return this.db.transaction(async (tx) => {
      found(
        await tx.expenseCategory.findFirst({
          where: { id, companyId: a.companyId },
        }),
        'Category',
      );
      let ancestor = d.parentId;
      const visited = new Set([id]);
      while (ancestor) {
        invariant(
          !visited.has(ancestor),
          'CATEGORY_CYCLE',
          'A category cannot be its own ancestor.',
          422,
        );
        visited.add(ancestor);
        ancestor =
          found(
            await tx.expenseCategory.findFirst({
              where: { companyId: a.companyId, id: ancestor },
            }),
            'Parent category',
          ).parentId ?? undefined;
      }
      return tx.expenseCategory.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: d,
      });
    });
  }
}
