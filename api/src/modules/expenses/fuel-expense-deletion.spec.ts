import { describe, expect, it, vi } from 'vitest';
import type { AuditService } from '../../database/audit.service.js';
import type {
  PrismaService,
  Transaction,
} from '../../database/prisma.service.js';
import type { Actor } from '../auth/actor.js';
import { FuelService } from '../fuel/fuel.service.js';
import { expenseLifecycle } from './expenses.lifecycle.js';
import { ExpensesService } from './expenses.service.js';

const actor: Actor = { id: 'user-1', companyId: 'company-1', role: 'OWNER' };

function setup(adjustments: unknown[] = [], linked = true) {
  const expense = {
    id: 'expense-1',
    companyId: actor.companyId,
    amount: '100.00',
    deletedAt: null as Date | null,
    deletedByUserId: null as string | null,
    fuelTransaction_expense: linked ? [{ id: 'fuel-1' }] : [],
    driverExpenseAdjustment_expense: adjustments,
  };
  const fuel = {
    id: 'fuel-1',
    companyId: actor.companyId,
    expenseId: expense.id,
    odometer: '125000.50',
    deletedAt: null as Date | null,
    deletedByUserId: null as string | null,
  };
  const tx = {
    expense: {
      findFirst: vi.fn(async () => ({ ...expense })),
      delete: vi.fn(async () => expense),
    },
    fuelTransaction: {
      findFirst: vi.fn(async () => ({ ...fuel, expense })),
      delete: vi.fn(async () => fuel),
    },
    driverExpenseAdjustment: {
      deleteMany: vi.fn(async () => ({ count: 0 })),
    },
  };
  const db = {
    transaction: vi.fn(async (work: (tx: Transaction) => Promise<unknown>) => {
      const previousExpense = { ...expense };
      const previousFuel = { ...fuel };
      try {
        return await work(tx as unknown as Transaction);
      } catch (error) {
        Object.assign(expense, previousExpense);
        Object.assign(fuel, previousFuel);
        throw error;
      }
    }),
  };
  const audit = { write: vi.fn().mockResolvedValue({}) };
  const expenses = new ExpensesService(
    db as unknown as PrismaService,
    audit as unknown as AuditService,
  );
  const fuels = new FuelService(
    db as unknown as PrismaService,
    expenses,
    audit as unknown as AuditService,
  );
  return { expense, fuel, tx, db, audit, expenses, fuels };
}

describe.each(['expenses', 'fuel'] as const)(
  'fuel deletion from %s',
  (module) => {
    const remove = (context: ReturnType<typeof setup>) =>
      module === 'expenses'
        ? context.expenses.remove(actor, context.expense.id)
        : context.fuels.remove(actor, context.fuel.id);

    it('deletes both records in one transaction and audits both deletions', async () => {
      const context = setup();
      await remove(context);
      expect(context.db.transaction).toHaveBeenCalledTimes(1);
      expect(context.fuel.odometer).toBe('125000.50');
      expect(context.tx.fuelTransaction.delete).toHaveBeenCalledWith({
        where: {
          companyId_id: { companyId: actor.companyId, id: context.fuel.id },
        },
      });
      expect(context.tx.expense.delete).toHaveBeenCalledWith({
        where: {
          companyId_id: { companyId: actor.companyId, id: context.expense.id },
        },
      });
      expect(context.audit.write).toHaveBeenCalledWith(
        context.tx,
        actor,
        'FuelTransaction',
        context.fuel.id,
        'FUEL_DELETED',
      );
      expect(context.audit.write).toHaveBeenCalledWith(
        context.tx,
        actor,
        'Expense',
        context.expense.id,
        'EXPENSE_DELETED',
        { oldValue: { amount: '100.00' } },
      );
      expect(context.audit.write).toHaveBeenCalledTimes(2);
    });

    it.each([
      ['PENDING', [{ id: 'line-1' }]],
      ['PARTIALLY_SETTLED', []],
      ['SETTLED', []],
    ])(
      'blocks %s settlement compensation before writing either record',
      async (status, lines) => {
        const context = setup([
          {
            status,
            type: 'REIMBURSE',
            settlementLineItem_expenseAdjustment: lines,
          },
        ]);
        expect(
          expenseLifecycle(
            context.expense as unknown as Parameters<
              typeof expenseLifecycle
            >[0],
          ).delete,
        ).toMatchObject({
          allowed: false,
          reasons: [{ code: 'SETTLEMENT_LOCKED' }],
        });
        await expect(remove(context)).rejects.toThrow();
        expect(context.tx.expense.delete).not.toHaveBeenCalled();
        expect(context.tx.fuelTransaction.delete).not.toHaveBeenCalled();
        expect(context.audit.write).not.toHaveBeenCalled();
      },
    );

    it('propagates a fuel write failure so the transaction rolls back the expense', async () => {
      const context = setup();
      context.tx.fuelTransaction.delete.mockRejectedValueOnce(
        new Error('write failed'),
      );
      await expect(remove(context)).rejects.toThrow('write failed');
      expect(context.tx.expense.delete).not.toHaveBeenCalled();
    });
  },
);

it('deletes a standalone expense without changing any fuel purchase', async () => {
  const context = setup([], false);
  await context.expenses.remove(actor, context.expense.id);
  expect(context.tx.expense.delete).toHaveBeenCalledOnce();
  expect(context.tx.fuelTransaction.delete).not.toHaveBeenCalled();
});
