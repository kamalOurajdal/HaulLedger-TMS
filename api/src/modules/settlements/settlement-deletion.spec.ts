import { describe, expect, it, vi } from 'vitest';
import { decimal } from '../../common/domain/money.js';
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

function setup(linked = true) {
  const settlement = {
    id: 'settlement-1',
    settlementNumber: 'S-1',
    driverId: 'driver-1',
    status: 'DRAFT',
    paidDate: null,
    netPay: decimal('400'),
  };
  const line = {
    id: 'line-1',
    type: 'PER_DIEM',
    amount: decimal('60'),
    settlementId: settlement.id,
    settlement,
  };
  const entry = {
    id: 'per-diem-1',
    driverId: settlement.driverId,
    status: 'APPROVED',
    amount: decimal('80'),
    settlementId: linked ? settlement.id : null,
    settlementLineItem_perDiem: linked ? [line] : [],
  };
  const tx = {
    perDiemEntry: {
      findFirst: vi.fn().mockResolvedValue(entry),
      delete: vi.fn().mockResolvedValue(entry),
      updateMany: vi.fn().mockResolvedValue({ count: linked ? 1 : 0 }),
    },
    settlementLineItem: {
      delete: vi.fn().mockResolvedValue(line),
      deleteMany: vi.fn().mockResolvedValue({ count: linked ? 1 : 0 }),
    },
    driverSettlement: {
      findFirst: vi.fn().mockResolvedValue(settlement),
      update: vi.fn().mockResolvedValue(settlement),
      delete: vi.fn().mockResolvedValue(settlement),
    },
  };
  const db = {
    transaction: vi.fn((work: (tx: Transaction) => Promise<unknown>) =>
      work(tx as unknown as Transaction),
    ),
  } as unknown as PrismaService;
  const audit = { write: vi.fn().mockResolvedValue({}) };
  return {
    tx,
    audit,
    entry,
    settlement,
    perDiems: new PerDiemsService(db, audit as unknown as AuditService),
    settlements: new SettlementsService(
      db,
      {} as SequenceService,
      audit as unknown as AuditService,
    ),
  };
}

describe('permanent compensation deletion', () => {
  it('removes a linked per diem and subtracts its recorded settlement line amount', async () => {
    const { perDiems, tx, audit, entry } = setup();
    await expect(perDiems.delete(actor, entry.id)).resolves.toBe(entry);
    expect(tx.driverSettlement.update).toHaveBeenCalledWith({
      where: {
        companyId_id: { companyId: actor.companyId, id: 'settlement-1' },
      },
      data: {
        perDiem: { decrement: decimal('60') },
        netPay: { decrement: decimal('60') },
      },
    });
    expect(tx.settlementLineItem.delete).toHaveBeenCalledBefore(
      tx.perDiemEntry.delete,
    );
    expect(tx.perDiemEntry.delete).toHaveBeenCalledWith({
      where: { companyId_id: { companyId: actor.companyId, id: entry.id } },
    });
    expect(audit.write).toHaveBeenCalledWith(
      tx,
      actor,
      'PerDiemEntry',
      entry.id,
      'PER_DIEM_DELETED',
      {},
    );
  });

  it('deletes an unreserved per diem without changing any settlement', async () => {
    const { perDiems, tx, entry } = setup(false);
    await perDiems.delete(actor, entry.id);
    expect(tx.perDiemEntry.delete).toHaveBeenCalledOnce();
    expect(tx.settlementLineItem.delete).not.toHaveBeenCalled();
    expect(tx.driverSettlement.update).not.toHaveBeenCalled();
  });

  it('rejects a mismatched driver before deleting the per diem or its line', async () => {
    const { perDiems, tx, entry, settlement } = setup();
    settlement.driverId = 'another-driver';
    await expect(perDiems.delete(actor, entry.id)).rejects.toMatchObject({
      code: 'INVALID_STATE',
    });
    expect(tx.settlementLineItem.delete).not.toHaveBeenCalled();
    expect(tx.perDiemEntry.delete).not.toHaveBeenCalled();
  });

  it('releases per diems and removes lines before permanently deleting a settlement', async () => {
    const { settlements, tx, audit, settlement } = setup();
    await expect(settlements.delete(actor, settlement.id)).resolves.toBe(
      settlement,
    );
    expect(tx.perDiemEntry.updateMany).toHaveBeenCalledWith({
      where: { companyId: actor.companyId, settlementId: settlement.id },
      data: { settlementId: null, status: 'APPROVED' },
    });
    expect(tx.settlementLineItem.deleteMany).toHaveBeenCalledWith({
      where: { companyId: actor.companyId, settlementId: settlement.id },
    });
    expect(tx.perDiemEntry.updateMany).toHaveBeenCalledBefore(
      tx.driverSettlement.delete,
    );
    expect(tx.settlementLineItem.deleteMany).toHaveBeenCalledBefore(
      tx.driverSettlement.delete,
    );
    expect(tx.driverSettlement.delete).toHaveBeenCalledWith({
      where: {
        companyId_id: { companyId: actor.companyId, id: settlement.id },
      },
    });
    expect(audit.write).toHaveBeenCalledWith(
      tx,
      actor,
      'DriverSettlement',
      settlement.id,
      'SETTLEMENT_DELETED',
      expect.objectContaining({
        newValue: {
          permanentlyDeleted: true,
          releasedPerDiems: 1,
          deletedLineItems: 1,
        },
      }),
    );
  });

  it.each(['perDiem', 'settlement'] as const)(
    'does not delete a %s missing from the actor’s company',
    async (resource) => {
      const { perDiems, settlements, tx, audit } = setup();
      const delegate =
        resource === 'perDiem' ? tx.perDiemEntry : tx.driverSettlement;
      delegate.findFirst.mockResolvedValue(null);
      const result =
        resource === 'perDiem'
          ? perDiems.delete(actor, 'missing')
          : settlements.delete(actor, 'missing');
      await expect(result).rejects.toMatchObject({ code: 'NOT_FOUND' });
      expect(delegate.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { companyId: actor.companyId, id: 'missing' },
        }),
      );
      expect(tx.perDiemEntry.delete).not.toHaveBeenCalled();
      expect(tx.perDiemEntry.updateMany).not.toHaveBeenCalled();
      expect(tx.settlementLineItem.delete).not.toHaveBeenCalled();
      expect(tx.settlementLineItem.deleteMany).not.toHaveBeenCalled();
      expect(tx.driverSettlement.delete).not.toHaveBeenCalled();
      expect(audit.write).not.toHaveBeenCalled();
    },
  );
});

describe('compensation reads after removing deletedAt', () => {
  it.each([perDiemWhere, settlementWhere])(
    'keeps tenant and driver filters without a soft-delete filter',
    (where) => {
      const query = Object.assign(new ListQuery(), { driverId: 'driver-1' });
      expect(where(actor, query)).toEqual({
        companyId: actor.companyId,
        driverId: 'driver-1',
      });
    },
  );
});
