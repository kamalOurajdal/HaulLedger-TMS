import { ErrorCode } from '../../common/domain/error-code.js';
import { consumeInbox } from '../inbox/consume-inbox.js';
import {
  categoryLifecycle,
  categoryLifecycleInclude,
} from './expense-categories.lifecycle.js';
import {
  assertEligible,
  lifecycleReason,
} from '../../common/domain/lifecycle.js';
import {
  expenseDeletionEligibility,
  expenseLifecycle,
  expenseLifecycleInclude,
} from './expenses.lifecycle.js';
import { Inject, Injectable } from '@nestjs/common';
import { found, invariant } from '../../common/domain/domain-error.js';
import { money, percentOf, positive } from '../../common/domain/money.js';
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
import { retainedSettlementWhere } from '../settlements/settlements.retention.js';
import {
  retainedFuelOperationWhere,
  retainedMaintenanceOperationWhere,
} from './expenses.retention.js';
import {
  expenseCategoryReadOptions,
  expenseCategoryWhere,
} from './expense-categories.read-model.js';
import {
  CreateCategoryDto,
  CreateExpenseDto,
  UpdateCategoryDto,
  UpdateExpenseDto,
} from './expenses.dto.js';
import {
  AdjustmentStatus,
  AdjustmentType,
  PaidBy,
  ExpenseStatus,
} from './expenses.enums.js';
import { expenseReadOptions, expenseWhere } from './expenses.read-model.js';
@Injectable()
export class ExpensesService {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(AuditService) private readonly audit: AuditService,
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
          driverExpenseAdjustment_expense: true,
        },
      }),
      'Expense',
    );
    const { driverExpenseAdjustment_expense, ...rest } = expense;
    return { ...rest, driverAdjustments: driverExpenseAdjustment_expense };
  }
  create(a: Actor, d: CreateExpenseDto) {
    return this.db.transaction((tx) => this.createInTransaction(tx, a, d));
  }
  async createInTransaction(tx: Transaction, a: Actor, d: CreateExpenseDto) {
    positive(d.amount);
    await validateReferences(tx, a.companyId, d);
    const {
      sourceInboxId,
      driverAdjustmentType,
      driverAdjustmentPercent,
      ...values
    } = d;
    const expense = await tx.expense.create({
      data: {
        ...values,
        amount: money(d.amount),
        companyId: a.companyId,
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
    await consumeInbox(tx, a, sourceInboxId, { expenseId: expense.id });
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
        where: { id, companyId: a.companyId, deletedAt: null, voidedAt: null },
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
    await validateReferences(
      tx,
      a.companyId,
      {
        ...next,
        vendorId: next.vendorId ?? undefined,
        truckId: next.truckId ?? undefined,
        trailerId: next.trailerId ?? undefined,
        tripId: next.tripId ?? undefined,
        driverId: next.driverId ?? undefined,
      },
      {
        existing: {
          vendorId: old.vendorId ?? undefined,
          categoryId: old.categoryId,
        },
      },
    );
    const saved = await tx.expense.update({
      where: { companyId_id: { companyId: a.companyId, id } },
      data: values,
    });
    await this.adjustment(tx, a, id, {
      ...next,
      driverId: next.driverId ?? undefined,
    });
    await this.audit.write(tx, a, 'Expense', id, 'UPDATE', {
      oldValue: { amount: old.amount.toString() },
      newValue: { amount: saved.amount.toString() },
    });
    return saved;
  }
  private async mutable(tx: Transaction, a: Actor, id: string) {
    const fuel = await tx.fuelTransaction.findFirst({
      where: {
        companyId: a.companyId,
        expenseId: id,
        AND: [retainedFuelOperationWhere],
      },
    });
    const maintenance = await tx.maintenanceRecord.findFirst({
      where: {
        companyId: a.companyId,
        expenseId: id,
        AND: [retainedMaintenanceOperationWhere],
      },
    });
    invariant(
      !fuel && !maintenance,
      ErrorCode.LINKED_OPERATION,
      'Update or archive this cost through its fuel or maintenance workflow.',
    );
    await this.assertUnsettled(tx, a.companyId, id);
  }
  async assertUnsettled(tx: Transaction, companyId: string, expenseId: string) {
    found(
      await tx.expense.findFirst({
        where: { companyId, id: expenseId, deletedAt: null, voidedAt: null },
      }),
      'Effective expense',
    );
    const settled = await tx.driverExpenseAdjustment.findFirst({
      where: {
        companyId,
        expenseId,
        status: { not: AdjustmentStatus.PENDING },
      },
    });
    invariant(
      !settled,
      ErrorCode.SETTLEMENT_LOCKED,
      'Settled compensation must be corrected through its settlement.',
    );
    const reserved = await tx.settlementLineItem.findFirst({
      where: {
        companyId,
        expenseAdjustment: { expenseId, companyId },
        settlement: retainedSettlementWhere,
      },
    });
    invariant(
      !reserved,
      ErrorCode.SETTLEMENT_LOCKED,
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
      ErrorCode.VALIDATION_ERROR,
      'A driver is required for an expense adjustment.',
      422,
    );
    invariant(
      (type === AdjustmentType.REIMBURSE && d.paidBy === PaidBy.DRIVER) ||
        (type === AdjustmentType.DEDUCT && d.paidBy === PaidBy.COMPANY),
      ErrorCode.INVALID_ADJUSTMENT,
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
      const row = found(
        await tx.expense.findFirst({
          where: { companyId: a.companyId, id, deletedAt: null },
          include: expenseLifecycleInclude,
        }),
        'Expense',
      );
      const policy = expenseLifecycle(row);
      invariant(
        policy.delete,
        ErrorCode.INVALID_STATE,
        'Voided expenses must be retained.',
      );
      assertEligible(policy.delete);
      return this.archiveInTransaction(tx, a, id);
    });
  }
  async archiveInTransaction(tx: Transaction, a: Actor, id: string) {
    const row = found(
      await tx.expense.findFirst({
        where: { companyId: a.companyId, id },
        include: expenseLifecycleInclude,
      }),
      'Expense',
    );
    assertEligible(expenseDeletionEligibility(row, true));
    if (row.deletedAt) return row;
    const result = await tx.expense.update({
      where: { companyId_id: { companyId: a.companyId, id } },
      data: { deletedAt: new Date(), deletedByUserId: a.id },
    });
    await this.audit.write(tx, a, 'Expense', id, 'EXPENSE_DELETED', {
      oldValue: { amount: row.amount.toString() },
    });
    return result;
  }
  void(a: Actor, id: string, reason: string) {
    return this.db.transaction((tx) =>
      this.voidInTransaction(tx, a, id, reason),
    );
  }
  async voidInTransaction(
    tx: Transaction,
    a: Actor,
    id: string,
    reason: string,
    coordinated = false,
  ) {
    reason = lifecycleReason(reason);
    const row = found(
      await tx.expense.findFirst({
        where: { companyId: a.companyId, id, deletedAt: null },
        include: expenseLifecycleInclude,
      }),
      'Expense',
    );
    const policy = expenseLifecycle(row, coordinated);
    invariant(
      policy.void,
      ErrorCode.ALREADY_VOID,
      'This expense is already void.',
    );
    assertEligible(policy.void);
    const result = await tx.expense.update({
      where: { companyId_id: { companyId: a.companyId, id } },
      data: {
        voidedAt: new Date(),
        voidedByUserId: a.id,
        voidReason: reason,
        statusBeforeVoid: ExpenseStatus.RECORDED,
      },
    });
    await this.audit.write(tx, a, 'Expense', id, 'EXPENSE_VOIDED', {
      oldValue: {
        amount: row.amount.toString(),
        status: ExpenseStatus.RECORDED,
      },
      newValue: { status: ExpenseStatus.VOID, reason },
    });
    return result;
  }
  removeAdjustment(a: Actor, id: string) {
    return this.db.transaction(async (tx) => {
      await this.assertUnsettled(tx, a.companyId, id);
      const adjustment = found(
        await tx.driverExpenseAdjustment.findFirst({
          where: {
            companyId: a.companyId,
            expenseId: id,
            type: { not: AdjustmentType.NONE },
          },
        }),
        'Driver adjustment',
      );
      const saved = await tx.driverExpenseAdjustment.update({
        where: { companyId_id: { companyId: a.companyId, id: adjustment.id } },
        data: { type: AdjustmentType.NONE, amount: 0, percentage: 0 },
      });
      await this.audit.write(
        tx,
        a,
        'DriverExpenseAdjustment',
        adjustment.id,
        'DRIVER_ADJUSTMENT_REMOVED',
        {
          oldValue: {
            amount: adjustment.amount.toString(),
            type: adjustment.type,
            expenseId: id,
          },
          newValue: { type: AdjustmentType.NONE },
        },
      );
      return saved;
    });
  }
  removeCategory(a: Actor, id: string) {
    return this.db.transaction(async (tx) => {
      const row = found(
        await tx.expenseCategory.findFirst({
          where: { companyId: a.companyId, id, deletedAt: null },
          include: categoryLifecycleInclude,
        }),
        'Category',
      );
      assertEligible(categoryLifecycle(row).delete);
      await tx.expenseCategory.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: { deletedAt: new Date(), deletedByUserId: a.id },
      });
      await this.audit.write(tx, a, 'ExpenseCategory', id, 'CATEGORY_DELETED', {
        oldValue: { name: row.name },
      });
      return { id };
    });
  }
  reorderCategories(a: Actor, ids: string[]) {
    return this.db.transaction(async (tx) => {
      invariant(
        (await tx.expenseCategory.count({
          where: { companyId: a.companyId, id: { in: ids }, deletedAt: null },
        })) === ids.length,
        ErrorCode.NOT_FOUND,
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
            where: { companyId: a.companyId, id: d.parentId, deletedAt: null },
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
      const old = found(
        await tx.expenseCategory.findFirst({
          where: { id, companyId: a.companyId, deletedAt: null },
        }),
        'Category',
      );
      invariant(
        !(old.isSystem || old.systemKey) || d.active !== false,
        ErrorCode.SYSTEM_CATEGORY,
        'System-required categories cannot be deactivated.',
      );
      let ancestor = d.parentId;
      const visited = new Set([id]);
      while (ancestor) {
        invariant(
          !visited.has(ancestor),
          ErrorCode.CATEGORY_CYCLE,
          'A category cannot be its own ancestor.',
          422,
        );
        visited.add(ancestor);
        ancestor =
          found(
            await tx.expenseCategory.findFirst({
              where: { companyId: a.companyId, id: ancestor, deletedAt: null },
            }),
            'Parent category',
          ).parentId ?? undefined;
      }
      const saved = await tx.expenseCategory.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: d,
      });
      if (d.active !== undefined && d.active !== old.active)
        await this.audit.write(
          tx,
          a,
          'ExpenseCategory',
          id,
          d.active ? 'CATEGORY_ACTIVATED' : 'CATEGORY_DEACTIVATED',
        );
      return saved;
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
    const where = { AND: [expenseWhere(a, q), { voidedAt: null }] },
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
      count({ document_expense: { none: { deletedAt: null } } }),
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
