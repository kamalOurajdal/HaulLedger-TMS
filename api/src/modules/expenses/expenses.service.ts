import { Inject, Injectable } from '@nestjs/common';
import { found, invariant } from '../../common/domain/domain-error.js';
import { money, percentOf, positive, sum } from '../../common/domain/money.js';
import { ListQuery } from '../../common/query/list-query.dto.js';
import {
  aggregateMetrics,
  readDetail,
  readPage,
} from '../../common/query/read-model.js';
import { AuditService } from '../../database/audit.service.js';
import {
  PrismaService,
  type Transaction,
} from '../../database/prisma.service.js';
import { validateReferences } from '../../database/references.js';
import type { Actor } from '../auth/actor.js';
import { SettlementStatus } from '../settlements/settlements.enums.js';
import { ExpenseAllocationService } from './expense-allocation.service.js';
import {
  expenseCategoryReadOptions,
  expenseCategoryWhere,
} from './expense-categories.read-model.js';
import {
  AllocateExpenseDto,
  CreateCategoryDto,
  CreateExpenseDto,
  UpdateCategoryDto,
  UpdateExpenseDto,
} from './expenses.dto.js';
import { AdjustmentStatus, AdjustmentType, PaidBy } from './expenses.enums.js';
import { expenseReadOptions, expenseWhere } from './expenses.read-model.js';
@Injectable()
export class ExpensesService {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(ExpenseAllocationService)
    private readonly allocations: ExpenseAllocationService,
  ) {}
  list(a: Actor, q: ListQuery) {
    return readPage(this.db.expense, expenseWhere(a, q), q, {
      ...expenseReadOptions,
    });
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
        driverAdjustmentType ??
        (d.paidBy === PaidBy.DRIVER
          ? AdjustmentType.REIMBURSE
          : AdjustmentType.NONE),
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
        settlement: { status: { not: SettlementStatus.VOID } },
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
    const type = d.driverAdjustmentType ?? AdjustmentType.NONE;
    if (type === AdjustmentType.NONE) {
      await tx.driverExpenseAdjustment.updateMany({
        where: { companyId: a.companyId, expenseId },
        data: { type: AdjustmentType.NONE, amount: 0, percentage: 0 },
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
      (type === AdjustmentType.REIMBURSE && d.paidBy === PaidBy.DRIVER) ||
        (type === AdjustmentType.DEDUCT && d.paidBy === PaidBy.COMPANY),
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
      (type === AdjustmentType.REIMBURSE
        ? driver.defaultReimbursementPercent
        : driver.defaultDeductionPercent
      ).toString();
    const values = {
      driverId: d.driverId,
      type:
        type === AdjustmentType.REIMBURSE
          ? AdjustmentType.REIMBURSE
          : AdjustmentType.DEDUCT,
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
  categories(a: Actor, q: ListQuery) {
    return readPage(
      this.db.expenseCategory,
      expenseCategoryWhere(a, q),
      q,
      expenseCategoryReadOptions,
    );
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

  detail(a: Actor, id: string) {
    return readDetail(
      this.db.expense,
      { ...expenseWhere(a, new ListQuery()), id },
      { ...expenseReadOptions },
    );
  }

  async stats(a: Actor, q: ListQuery) {
    const where = expenseWhere(a, q),
      delegate = this.db.expense;
    const { count, totals } = aggregateMetrics(delegate, where);

    const [values, adjustments, missing] = await Promise.all([
      totals(['amount']),
      this.db.driverExpenseAdjustment.aggregate({
        where: {
          companyId: a.companyId,
          status: { not: AdjustmentStatus.SETTLED },
          type: { not: AdjustmentType.NONE },
          expense: where,
        },
        _sum: { amount: true },
      }),
      count({ document_expense: { none: {} } }),
    ]);
    return {
      total: values.amount,
      adjustments: Number(adjustments._sum.amount ?? 0),
      missing,
    };
  }
  expenseCategoryDetail(a: Actor, id: string) {
    return readDetail(
      this.db.expenseCategory,
      { ...expenseCategoryWhere(a, new ListQuery()), id },
      expenseCategoryReadOptions,
    );
  }
}
