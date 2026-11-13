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
        delete: vi.fn(async () => operation),
      };
      const tx = {
        expense: {
          findFirst: vi.fn().mockResolvedValue(expense),
          delete: vi.fn(async () => expense),
        },
        driverExpenseAdjustment: {
          deleteMany: vi.fn(async () => ({ count: 0 })),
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

    it('deletes the expense while preserving the operation reading until its own record is removed', async () => {
      const { service, tx, operationDelegate } = setup();
      const result = await service.remove(actor, 'operation-1');
      expect(tx.expense.delete).toHaveBeenCalledWith({
        where: {
          companyId_id: { companyId: actor.companyId, id: 'expense-1' },
        },
      });
      if (model === 'fuelTransaction') {
        expect(operationDelegate.delete).toHaveBeenCalledWith({
          where: {
            companyId_id: { companyId: actor.companyId, id: 'operation-1' },
          },
        });
        expect(result).toMatchObject({
          odometer: '125000.50',
          expenseId: 'expense-1',
        });
      } else {
        expect(result).toMatchObject({
          deletedAt: expect.any(Date),
          deletedByUserId: actor.id,
          odometer: '125000.50',
        });
        expect(operationDelegate.update).toHaveBeenCalledWith({
          where: {
            companyId_id: { companyId: actor.companyId, id: 'operation-1' },
          },
          data: {
            deletedAt: expect.any(Date),
            deletedByUserId: actor.id,
          },
        });
      }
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
        expect(tx.expense.delete).not.toHaveBeenCalled();
        expect(operationDelegate.update).not.toHaveBeenCalled();
        expect(operationDelegate.delete).not.toHaveBeenCalled();
      },
    );
  },
);
