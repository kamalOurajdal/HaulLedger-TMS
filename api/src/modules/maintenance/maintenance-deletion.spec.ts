import { describe, expect, it, vi } from 'vitest';
import type { AuditService } from '../../database/audit.service.js';
import type {
  PrismaService,
  Transaction,
} from '../../database/prisma.service.js';
import type { Actor } from '../auth/actor.js';
import { ExpensesService } from '../expenses/expenses.service.js';
import { MaintenanceService } from './maintenance.service.js';

const actor: Actor = { id: 'user-1', companyId: 'company-1', role: 'OWNER' };

function setup(count = 3, blockedStatus?: string) {
  const expenses = Array.from({ length: count }, (_, index) => ({
    id: `expense-${index + 1}`,
    companyId: actor.companyId,
    maintenanceRecordId: 'maintenance-1',
    description: `Charge ${index + 1}`,
    amount: '100.00',
    deletedAt: null,
    fuelTransaction_expense: [],
    driverExpenseAdjustment_expense:
      index === 1 && blockedStatus
        ? [
            {
              status: blockedStatus,
              settlementLineItem_expenseAdjustment:
                blockedStatus === 'PENDING' ? [{ id: 'line-1' }] : [],
            },
          ]
        : [],
  }));
  const maintenance = { id: 'maintenance-1', deletedAt: null, expenses };
  const tx = {
    maintenanceRecord: {
      findFirst: vi.fn().mockResolvedValue(maintenance),
      update: vi.fn(async ({ data }) => ({ ...maintenance, ...data })),
    },
    expense: {
      findFirst: vi.fn(async ({ where }) =>
        expenses.find((expense) => expense.id === where.id),
      ),
      delete: vi.fn(async ({ where }) =>
        expenses.find((expense) => expense.id === where.companyId_id.id),
      ),
    },
    driverExpenseAdjustment: {
      deleteMany: vi.fn(async () => ({ count: 0 })),
    },
  };
  const db = {
    transaction: vi.fn((work: (tx: Transaction) => Promise<unknown>) =>
      work(tx as unknown as Transaction),
    ),
  };
  const audit = { write: vi.fn().mockResolvedValue({}) };
  const expensesService = new ExpensesService(
    db as unknown as PrismaService,
    audit as unknown as AuditService,
  );
  const service = new MaintenanceService(
    db as unknown as PrismaService,
    expensesService,
    audit as unknown as AuditService,
  );
  return { service, tx, db, audit, maintenance, expenses };
}

describe('maintenance deletion with multiple expenses', () => {
  it.each([0, 3])(
    'deletes the record and all %i linked expenses in one transaction',
    async (count) => {
      const { service, tx, db, audit, maintenance, expenses } = setup(count);
      await expect(
        service.remove(actor, maintenance.id),
      ).resolves.toMatchObject({
        deletedAt: expect.any(Date),
        deletedByUserId: actor.id,
      });
      expect(db.transaction).toHaveBeenCalledOnce();
      expect(tx.maintenanceRecord.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            companyId: actor.companyId,
            id: maintenance.id,
            deletedAt: null,
          },
          include: {
            expenses: {
              include: expect.any(Object),
            },
          },
        }),
      );
      expect(tx.expense.delete).toHaveBeenCalledTimes(count);
      for (const expense of expenses) {
        expect(tx.expense.delete).toHaveBeenCalledWith({
          where: {
            companyId_id: { companyId: actor.companyId, id: expense.id },
          },
        });
        expect(audit.write).toHaveBeenCalledWith(
          tx,
          actor,
          'Expense',
          expense.id,
          'EXPENSE_DELETED',
          {
            oldValue: { amount: expense.amount },
          },
        );
      }
      expect(audit.write).toHaveBeenCalledWith(
        tx,
        actor,
        'MaintenanceRecord',
        maintenance.id,
        'MAINTENANCE_DELETED',
        {
          oldValue: {
            expenseIds: expenses.map((expense) => expense.id),
            cost: `${count * 100}.00`,
          },
        },
      );
    },
  );

  it.each(['PENDING', 'PARTIALLY_SETTLED', 'SETTLED'])(
    'blocks the whole deletion when a later expense has %s settlement compensation',
    async (status) => {
      const { service, tx, audit, maintenance } = setup(3, status);
      await expect(service.remove(actor, maintenance.id)).rejects.toMatchObject(
        {
          code: 'LIFECYCLE_BLOCKED',
          reasons: [
            expect.objectContaining({
              code: 'SETTLEMENT_LOCKED',
              href: '/expenses/expense-2',
            }),
          ],
        },
      );
      expect(tx.expense.delete).not.toHaveBeenCalled();
      expect(tx.maintenanceRecord.update).not.toHaveBeenCalled();
      expect(audit.write).not.toHaveBeenCalled();
    },
  );

  it('fails the transaction without deleting the parent if an expense deletion fails', async () => {
    const { service, tx, maintenance } = setup();
    tx.expense.delete.mockRejectedValueOnce(new Error('Expense write failed'));
    await expect(service.remove(actor, maintenance.id)).rejects.toThrow(
      'Expense write failed',
    );
    expect(tx.maintenanceRecord.update).not.toHaveBeenCalled();
  });
});
