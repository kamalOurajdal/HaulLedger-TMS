import { describe, expect, it, vi } from 'vitest';
import type { AuditService } from '../../database/audit.service.js';
import type {
  PrismaService,
  Transaction,
} from '../../database/prisma.service.js';
import type { Actor } from '../auth/actor.js';
import { FuelService } from '../fuel/fuel.service.js';
import { MaintenanceService } from '../maintenance/maintenance.service.js';
import { ExpensesService } from './expenses.service.js';

const actor: Actor = { id: 'user-1', companyId: 'company-1', role: 'OWNER' };

describe.each([
  ['fuel', FuelService, 'fuelTransaction', 'fuelTransaction_expense'],
  [
    'maintenance',
    MaintenanceService,
    'maintenanceRecord',
    'maintenanceRecord_expense',
  ],
] as const)(
  '%s deletion with an odometer reading',
  (_, Service, model, relation) => {
    function setup(adjustments: unknown[] = []) {
      const expense = {
        id: 'expense-1',
        amount: '100.00',
        deletedAt: null,
        fuelTransaction_expense: [],
        maintenanceRecord_expense: [],
        [relation]: [{ id: 'operation-1' }],
        driverExpenseAdjustment_expense: adjustments,
      };
      const operation = {
        id: 'operation-1',
        deletedAt: null,
        odometer: '125000.50',
        expenseId: expense.id,
        expense,
        expenses: [expense],
      };
      const operationDelegate = {
        findFirst: vi.fn().mockResolvedValue(operation),
        update: vi.fn(async ({ data }) => Object.assign(operation, data)),
      };
      const tx = {
        expense: {
          findFirst: vi.fn().mockResolvedValue(expense),
          update: vi.fn(async ({ data }) => ({ ...expense, ...data })),
        },
        [model]: operationDelegate,
      };
      const db = {
        transaction: (work: (tx: Transaction) => Promise<unknown>) =>
          work(tx as unknown as Transaction),
      } as unknown as PrismaService;
      const audit = {
        write: vi.fn().mockResolvedValue({}),
      } as unknown as AuditService;
      return {
        service: new Service(db, new ExpensesService(db, audit), audit),
        tx,
        operationDelegate,
      };
    }

    it('soft-deletes the operation and expense while preserving the reading', async () => {
      const { service, tx, operationDelegate } = setup();
      await expect(service.remove(actor, 'operation-1')).resolves.toMatchObject(
        {
          deletedAt: expect.any(Date),
          deletedByUserId: actor.id,
          odometer: '125000.50',
          expenseId: 'expense-1',
        },
      );
      const deletion = {
        deletedAt: expect.any(Date),
        deletedByUserId: actor.id,
      };
      expect(tx.expense.update).toHaveBeenCalledWith({
        where: {
          companyId_id: { companyId: actor.companyId, id: 'expense-1' },
        },
        data: deletion,
      });
      expect(operationDelegate.update).toHaveBeenCalledWith({
        where: {
          companyId_id: { companyId: actor.companyId, id: 'operation-1' },
        },
        data: deletion,
      });
    });

    it.each(['PENDING', 'PARTIALLY_SETTLED', 'SETTLED'])(
      'still blocks %s compensation linked to a settlement before any writes',
      async (status) => {
        const { service, tx, operationDelegate } = setup([
          {
            status,
            settlementLineItem_expenseAdjustment: [{ id: 'line-1' }],
          },
        ]);
        await expect(service.remove(actor, 'operation-1')).rejects.toThrow();
        expect(tx.expense.update).not.toHaveBeenCalled();
        expect(operationDelegate.update).not.toHaveBeenCalled();
      },
    );
  },
);
