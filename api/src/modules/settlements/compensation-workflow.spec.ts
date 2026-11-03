import { describe, expect, it, vi } from 'vitest';
import { ListQuery } from '../../common/query/list-query.dto.js';
import type { AuditService } from '../../database/audit.service.js';
import type {
  PrismaService,
  Transaction,
} from '../../database/prisma.service.js';
import type { SequenceService } from '../../database/sequence.service.js';
import type { Actor } from '../auth/actor.js';
import { perDiemWhere } from '../per-diems/per-diems.read-model.js';
import { PerDiemsService } from '../per-diems/per-diems.service.js';
import { settlementWhere } from './settlements.read-model.js';
import { SettlementsService } from './settlements.service.js';

const actor: Actor = { id: 'user-1', companyId: 'company-1', role: 'OWNER' };

function setup(settlementStatus = 'DRAFT', perDiemStatus = 'APPROVED') {
  const entry = {
    id: 'per-diem-1',
    status: perDiemStatus,
    settlementId: null,
  };
  const tx = {
    driverSettlement: {
      findFirst: vi.fn().mockResolvedValue({
        id: 'settlement-1',
        status: settlementStatus,
        settlementLineItem_settlement: [
          { expenseAdjustmentId: 'adjustment-1' },
        ],
      }),
      update: vi.fn().mockResolvedValue({ id: 'settlement-1' }),
    },
    perDiemEntry: {
      findMany: vi.fn().mockResolvedValue([entry]),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    driverExpenseAdjustment: {
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
  };
  const db = {
    transaction: (work: (tx: Transaction) => Promise<unknown>) =>
      work(tx as unknown as Transaction),
  } as unknown as PrismaService;
  const audit = { write: vi.fn().mockResolvedValue({}) };
  return {
    tx,
    audit,
    perDiems: new PerDiemsService(db, audit as unknown as AuditService),
    settlements: new SettlementsService(
      db,
      {} as SequenceService,
      audit as unknown as AuditService,
    ),
  };
}

describe('remaining compensation transitions', () => {
  it('approves suggestions and clears approval metadata when returning to review', async () => {
    const { perDiems, tx } = setup('DRAFT', 'SUGGESTED');
    await perDiems.transition(actor, { ids: ['per-diem-1'] }, 'approve');
    expect(tx.perDiemEntry.updateMany).toHaveBeenCalledWith({
      where: { companyId: actor.companyId, id: { in: ['per-diem-1'] } },
      data: {
        status: 'APPROVED',
        approvedAt: expect.any(Date),
        approvedByUserId: actor.id,
      },
    });
    tx.perDiemEntry.findMany.mockResolvedValue([
      { id: 'per-diem-1', status: 'APPROVED', settlementId: null },
    ]);
    await perDiems.transition(actor, { ids: ['per-diem-1'] }, 'revise');
    expect(tx.perDiemEntry.updateMany).toHaveBeenLastCalledWith({
      where: { companyId: actor.companyId, id: { in: ['per-diem-1'] } },
      data: { status: 'SUGGESTED', approvedAt: null, approvedByUserId: null },
    });
  });

  it('refuses the removed per diem reject transition before changing entries', async () => {
    const { perDiems, tx, audit } = setup('DRAFT', 'SUGGESTED');
    await expect(
      perDiems.transition(
        actor,
        { ids: ['per-diem-1'] },
        'reject' as Parameters<PerDiemsService['transition']>[2],
      ),
    ).rejects.toMatchObject({ code: 'INVALID_STATE' });
    expect(tx.perDiemEntry.updateMany).not.toHaveBeenCalled();
    expect(audit.write).not.toHaveBeenCalled();
  });

  it('settles reserved per diems and records their history when approving a draft', async () => {
    const { settlements, tx, audit } = setup();
    await settlements.transition(actor, 'settlement-1', 'APPROVED');
    expect(tx.perDiemEntry.updateMany).toHaveBeenCalledWith({
      where: { companyId: actor.companyId, settlementId: 'settlement-1' },
      data: { status: 'SETTLED' },
    });
    expect(audit.write).toHaveBeenCalledWith(
      tx,
      actor,
      'PerDiemEntry',
      'per-diem-1',
      'SETTLED',
      {
        oldValue: { status: 'APPROVED', settlementId: 'settlement-1' },
        newValue: { status: 'SETTLED', settlementId: 'settlement-1' },
      },
    );
    expect(tx.driverExpenseAdjustment.updateMany).not.toHaveBeenCalled();
  });

  it('requires a payment date before settling expense adjustments', async () => {
    const { settlements, tx } = setup('APPROVED');
    await expect(
      settlements.transition(actor, 'settlement-1', 'PAID'),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(tx.driverExpenseAdjustment.updateMany).not.toHaveBeenCalled();
    const paidDate = new Date('2026-11-02');
    await settlements.transition(actor, 'settlement-1', 'PAID', paidDate);
    expect(tx.driverExpenseAdjustment.updateMany).toHaveBeenCalledWith({
      where: { companyId: actor.companyId, id: { in: ['adjustment-1'] } },
      data: { status: 'SETTLED' },
    });
    expect(tx.driverSettlement.update).toHaveBeenCalledWith({
      where: {
        companyId_id: { companyId: actor.companyId, id: 'settlement-1' },
      },
      data: { status: 'PAID', paidDate },
    });
  });

  it.each([
    ['DRAFT', 'PAID'],
    ['PAID', 'APPROVED'],
    ['APPROVED', 'VOID'],
  ])('refuses a settlement transition from %s to %s', async (from, to) => {
    const { settlements, tx, audit } = setup(from);
    await expect(
      settlements.transition(
        actor,
        'settlement-1',
        to as Parameters<SettlementsService['transition']>[2],
      ),
    ).rejects.toMatchObject({ code: 'INVALID_STATE' });
    expect(tx.driverSettlement.update).not.toHaveBeenCalled();
    expect(tx.perDiemEntry.updateMany).not.toHaveBeenCalled();
    expect(tx.driverExpenseAdjustment.updateMany).not.toHaveBeenCalled();
    expect(audit.write).not.toHaveBeenCalled();
  });

  it('rejects removed statuses in list filters', () => {
    expect(() =>
      perDiemWhere(
        actor,
        Object.assign(new ListQuery(), { status: 'REJECTED' }),
      ),
    ).toThrow('Unsupported status filter.');
    expect(() =>
      settlementWhere(
        actor,
        Object.assign(new ListQuery(), { status: 'VOID' }),
      ),
    ).toThrow('Unsupported status filter.');
  });
});
