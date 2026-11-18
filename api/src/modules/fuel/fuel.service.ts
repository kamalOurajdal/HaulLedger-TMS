import { assertEligible } from '../../common/domain/lifecycle.js';
import { operationalCostLifecycle } from '../expenses/operational-cost.lifecycle.js';
import { expenseLifecycleInclude } from '../expenses/expenses.lifecycle.js';
import { consumeInbox } from '../inbox/consume-inbox.js';

import { Inject, Injectable } from '@nestjs/common';
import { ErrorCode } from '../../common/domain/error-code.js';
import { found, invariant } from '../../common/domain/domain-error.js';
import { money, positive } from '../../common/domain/money.js';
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
import { CreateFuelDto, UpdateFuelDto } from './fuel.dto.js';
import { FuelType } from './fuel.enums.js';
import { fuelReadOptions, fuelWhere } from './fuel.read-model.js';
@Injectable()
export class FuelService {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(ExpensesService) private readonly expenses: ExpensesService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}
  list(a: Actor, q: ListQuery) {
    return readPage(this.db.fuelTransaction, fuelWhere(a, q), q, {
      ...fuelReadOptions,
    });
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
  /**
   * Create a fuel purchase and its expense atomically. Store an optional Load association on the expense while preserving all existing fuel relationships and Trip/Load exclusivity.
   */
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
            systemKey:
              d.fuelType === FuelType.DEF
                ? ExpenseCategoryKey.DEF
                : ExpenseCategoryKey.FUEL,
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
        description: `${d.fuelType ?? FuelType.DIESEL} purchase`,
      });
      const {
        sourceInboxId,
        loadId: _loadId,
        paidBy: _,
        driverAdjustmentType: __,
        driverAdjustmentPercent: ___,
        ...values
      } = d;
      await consumeInbox(tx, a, sourceInboxId, { expenseId: expense.id });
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
  /**
   * Correct a fuel purchase and its expense in one transaction. Reuse expense validation for load/trip ownership and protected adjustments so accounting and fuel values cannot diverge.
   */
  update(a: Actor, id: string, d: UpdateFuelDto) {
    return this.db.transaction(async (tx) => {
      const old = found(
        await tx.fuelTransaction.findFirst({
          where: {
            companyId: a.companyId,
            id,
            deletedAt: null,
          },
          include: {
            expense: { include: { driverExpenseAdjustment_expense: true } },
          },
        }),
        'Fuel transaction',
      );
      // Reject edits based on an earlier fuel/expense snapshot rather than overwriting another operator’s correction.
      invariant(
        !d.expectedUpdatedAt ||
          d.expectedUpdatedAt.getTime() === old.updatedAt.getTime(),
        ErrorCode.CONCURRENT_CHANGE,
        'This fuel purchase changed while editing. Reload it before saving.',
        409,
      );
      await this.expenses.assertUnsettled(tx, a.companyId, old.expenseId);
      const {
        paidBy,
        expectedUpdatedAt: _,
        loadId,
        driverAdjustmentType,
        driverAdjustmentPercent,
        ...values
      } = d;
      const next = { ...old, ...values };
      await validateReferences(
        tx,
        a.companyId,
        {
          ...next,
          driverId: next.driverId ?? undefined,
          tripId: next.tripId ?? undefined,
          vendorId: next.vendorId ?? undefined,
        },
        { existing: { vendorId: old.vendorId ?? undefined } },
      );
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
            systemKey:
              next.fuelType === FuelType.DEF
                ? ExpenseCategoryKey.DEF
                : ExpenseCategoryKey.FUEL,
          },
        }),
        'Fuel category',
      );
      await this.expenses.updateInTransaction(
        tx,
        a,
        old.expenseId,
        {
          amount: amount.toString(),
          categoryId: category.id,
          truckId: next.truckId,
          driverId: next.driverId ?? undefined,
          tripId: next.tripId,
          loadId: loadId === undefined ? old.expense.loadId : loadId,
          vendorId: next.vendorId ?? undefined,
          date: next.date,
          paidBy,
          driverAdjustmentType,
          driverAdjustmentPercent,
        },
        true,
      );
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
          where: {
            companyId: a.companyId,
            id,
            deletedAt: null,
          },
          include: { expense: { include: expenseLifecycleInclude } },
        }),
        'Fuel transaction',
      );
      assertEligible(operationalCostLifecycle(fuel).delete!);
      await this.expenses.archiveInTransaction(tx, a, fuel.expenseId);
      return fuel;
    });
  }

  detail(a: Actor, id: string) {
    return readDetail(
      this.db.fuelTransaction,
      { ...fuelWhere(a, new ListQuery()), id },
      { ...fuelReadOptions },
    );
  }

  async stats(a: Actor, q: ListQuery) {
    const where = fuelWhere(a, q),
      delegate = this.db.fuelTransaction;
    const { totals } = aggregateMetrics(delegate, where);

    const values = await totals(['totalAmount', 'gallons']);
    return {
      spend: values.totalAmount,
      gallons: values.gallons,
      pricePerGallon: values.totalAmount / (values.gallons || 1),
    };
  }
}
