import { Injectable } from '@nestjs/common';
import { found, invariant } from '../../common/domain/domain-error.js';
import { allocateExpense } from '../../common/domain/finance.js';
import { decimal, sum } from '../../common/domain/money.js';
import type { Transaction } from '../../database/prisma.service.js';
import { LoadStatus } from '../loads/loads.enums.js';
import { TripLoadStatus } from '../trips/trips.enums.js';
import { AllocationMethod } from './expenses.enums.js';

@Injectable()
export class ExpenseAllocationService {
  async allocate(
    tx: Transaction,
    companyId: string,
    expenseId: string,
    method: AllocationMethod,
    manual: { loadId: string; amount: string }[] = [],
  ) {
    const expense = found(
      await tx.expense.findFirst({
        where: { id: expenseId, companyId, deletedAt: null },
      }),
      'Expense',
    );
    invariant(
      !expense.loadId,
      'INVALID_ALLOCATION',
      'Direct load expenses are already fully attributable; they cannot be allocated again.',
      422,
    );
    invariant(
      expense.tripId || method === AllocationMethod.NONE,
      'INVALID_ALLOCATION',
      'Select a trip before allocating this expense.',
      422,
    );
    const links = expense.tripId
      ? await tx.tripLoad.findMany({
          where: {
            companyId,
            tripId: expense.tripId,
            status: { not: TripLoadStatus.REMOVED },
            load: { status: { not: LoadStatus.CANCELLED } },
          },
          include: { load: true },
        })
      : [];
    const segments = expense.tripId
      ? await tx.tripSegment.findMany({
          where: { companyId, tripId: expense.tripId },
          include: { tripSegmentLoad_tripSegment: true },
        })
      : [];
    const rows = allocateExpense(
      expense.amount,
      method,
      links.map((l) => l.load),
      segments.map((s) => ({
        ...s,
        loadIds: s.tripSegmentLoad_tripSegment.map((l) => l.loadId),
      })),
      manual,
    );
    await tx.expenseAllocation.deleteMany({ where: { companyId, expenseId } });
    if (rows.length)
      await tx.expenseAllocation.createMany({
        data: rows.map((r) => ({
          ...r,
          companyId,
          expenseId,
          method,
          percentage: expense.amount.eq(0)
            ? decimal(0)
            : r.amount.div(expense.amount).mul(100).toDecimalPlaces(4),
        })),
      });
    await tx.expense.update({
      where: { companyId_id: { companyId, id: expenseId } },
      data: { allocationMethod: method },
    });
    return {
      allocations: rows,
      unallocatedAmount: expense.amount.minus(sum(rows.map((r) => r.amount))),
    };
  }
  async refreshTrip(tx: Transaction, companyId: string, tripId: string) {
    const expenses = await tx.expense.findMany({
      where: { companyId, tripId, loadId: null, deletedAt: null },
    });
    for (const expense of expenses) {
      if (expense.allocationMethod === AllocationMethod.MANUAL) {
        const links = await tx.tripLoad.findMany({
          where: { companyId, tripId, status: { not: TripLoadStatus.REMOVED } },
          select: { loadId: true },
        });
        await tx.expenseAllocation.deleteMany({
          where: {
            companyId,
            expenseId: expense.id,
            loadId: { notIn: links.map((l) => l.loadId) },
          },
        });
      } else
        await this.allocate(
          tx,
          companyId,
          expense.id,
          expense.allocationMethod,
        );
    }
  }
}
