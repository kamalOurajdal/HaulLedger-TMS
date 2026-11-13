import { describe, expect, it } from 'vitest';
import { ErrorCode } from '../../common/domain/error-code.js';
import { ListQuery } from '../../common/query/list-query.dto.js';
import type { Actor } from '../auth/actor.js';
import { fuelWhere } from '../fuel/fuel.read-model.js';
import { maintenanceWhere } from '../maintenance/maintenance.read-model.js';
import { expenseLifecycle } from './expenses.lifecycle.js';
import { expenseWhere } from './expenses.read-model.js';
import { operationalCostLifecycle } from './operational-cost.lifecycle.js';

const actor: Actor = { id: 'user-1', companyId: 'company-1', role: 'OWNER' };
const expense = (overrides = {}) =>
  ({
    deletedAt: null,
    fuelTransaction_expense: [],
    maintenanceRecord_expense: [],
    document_expense: [],
    _count: { document_expense: 0 },
    driverExpenseAdjustment_expense: [],
    ...overrides,
  }) as unknown as Parameters<typeof expenseLifecycle>[0];

describe.each([
  ['expenses', expenseWhere],
  ['fuel', fuelWhere],
  ['maintenance', maintenanceWhere],
] as const)('%s recorded-only status', (_, where) => {
  it('accepts RECORDED without querying a status or void database column', () => {
    expect(
      where(actor, Object.assign(new ListQuery(), { status: 'RECORDED' })),
    ).toEqual({
      companyId: actor.companyId,
      ...(where === expenseWhere ? {} : { deletedAt: null }),
    });
  });

  it('rejects legacy VOID filters for lists and table columns', () => {
    expect(() =>
      where(actor, Object.assign(new ListQuery(), { status: 'VOID' })),
    ).toThrow('Unsupported status filter');
    expect(() =>
      where(
        actor,
        Object.assign(new ListQuery(), {
          filters: JSON.stringify([
            { field: 'status', matchMode: 'equals', value: 'VOID' },
          ]),
        }),
      ),
    ).toThrow('Invalid filter value');
  });

  it.each(['equals', 'in', 'notEquals'])(
    'supports the %s column filter',
    (matchMode) => {
      const result = where(
        actor,
        Object.assign(new ListQuery(), {
          filters: JSON.stringify([
            {
              field: 'status',
              matchMode,
              value: matchMode === 'in' ? ['RECORDED'] : 'RECORDED',
            },
          ]),
        }),
      );
      expect(result).toEqual({
        companyId: actor.companyId,
        ...(where === expenseWhere ? {} : { deletedAt: null }),
        ...(matchMode === 'notEquals' ? { AND: [{ id: { in: [] } }] } : {}),
      });
    },
  );
});

describe('expense deletion without voiding', () => {
  it('allows an unprotected expense to be deleted', () => {
    expect(expenseLifecycle(expense())).toEqual({
      delete: { allowed: true, reasons: [] },
    });
  });

  it.each(['VERIFIED', 'ARCHIVED', 'CONFIRMED_SOURCE'])(
    'allows expense and coordinated cost deletion with a %s receipt',
    (receiptType) => {
      const withReceipt = expense({
        document_expense: [
          {
            id: 'receipt-1',
            status:
              receiptType === 'CONFIRMED_SOURCE' ? 'UPLOADED' : receiptType,
            inboxItem_document:
              receiptType === 'CONFIRMED_SOURCE'
                ? [{ extractionResult_inboxItem: [{ confirmed: true }] }]
                : [],
          },
        ],
        _count: { document_expense: 1 },
      });
      expect(expenseLifecycle(withReceipt).delete).toEqual({
        allowed: true,
        reasons: [],
      });
      for (const relation of [
        'fuelTransaction_expense',
        'maintenanceRecord_expense',
      ]) {
        expect(
          operationalCostLifecycle({
            deletedAt: null,
            odometer: null,
            expense: expense({
              ...withReceipt,
              [relation]: [{ id: 'operation-1' }],
            }),
          }).delete,
        ).toEqual({ allowed: true, reasons: [] });
      }
    },
  );

  it('allows linked fuel costs to be deleted from either module', () => {
    const linked = expense({ fuelTransaction_expense: [{ id: 'fuel-1' }] });
    expect(expenseLifecycle(linked).delete).toMatchObject({
      allowed: true,
      reasons: [],
    });
    expect(
      operationalCostLifecycle({
        deletedAt: null,
        odometer: null,
        expense: linked,
      }),
    ).toEqual({ delete: { allowed: true, reasons: [] } });
  });

  it.each([null, 0, '125000.50'])(
    'allows deletion regardless of the odometer reading (%s)',
    (odometer) => {
      expect(
        operationalCostLifecycle({
          deletedAt: null,
          odometer,
          expense: expense(),
        }),
      ).toEqual({ delete: { allowed: true, reasons: [] } });
    },
  );

  it('blocks reserved compensation even when receipts no longer block deletion', () => {
    const protectedExpense = expense({
      _count: { document_expense: 1 },
      driverExpenseAdjustment_expense: [
        {
          status: 'PENDING',
          type: 'REIMBURSE',
          settlementLineItem_expenseAdjustment: [{ id: 'line-1' }],
        },
      ],
    });
    const policy = operationalCostLifecycle({
      deletedAt: null,
      odometer: '125000.50',
      expense: protectedExpense,
    });
    expect(policy.delete?.allowed).toBe(false);
    expect(policy.delete?.reasons.map((reason) => reason.code)).toEqual([
      ErrorCode.SETTLEMENT_LOCKED,
    ]);
    expect(Object.keys(policy)).toEqual(['delete']);
  });
});
