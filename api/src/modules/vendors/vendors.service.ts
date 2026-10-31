import { VendorStatus } from './vendors.enums.js';
import { assertEligible } from '../../common/domain/lifecycle.js';
import {
  vendorLifecycle,
  vendorLifecycleInclude,
} from './vendors.lifecycle.js';
import { AuditService } from '../../database/audit.service.js';
import { Inject, Injectable } from '@nestjs/common';
import { found } from '../../common/domain/domain-error.js';

import { decimal } from '../../common/domain/money.js';
import { ListQuery } from '../../common/query/list-query.dto.js';
import {
  readDetail,
  readPage,
  type RecordRow,
} from '../../common/query/read-model.js';
import { PrismaService } from '../../database/prisma.service.js';
import type { Actor } from '../auth/actor.js';
import { CreateVendorDto, UpdateVendorDto } from './vendors.dto.js';
import { vendorReadOptions, vendorWhere } from './vendors.read-model.js';
@Injectable()
export class VendorService {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}
  remove(a: Actor, id: string) {
    return this.db.transaction(async (tx) => {
      const row = found(
        await tx.vendor.findFirst({
          where: { companyId: a.companyId, id, deletedAt: null },
          include: vendorLifecycleInclude,
        }),
        'Vendor',
      );
      assertEligible(vendorLifecycle(row).delete);
      const saved = await tx.vendor.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: { deletedAt: new Date(), deletedByUserId: a.id },
      });
      await this.audit.write(tx, a, 'Vendor', id, 'VENDOR_DELETED');
      return saved;
    });
  }

  list(a: Actor, q: ListQuery) {
    return readPage(this.db.vendor, vendorWhere(a, q), q, {
      ...vendorReadOptions,
      financialKey: 'vendor',
      financials: (rows: RecordRow[]) => this.financials(a, rows),
    });
  }
  async get(actor: Actor, id: string) {
    return found(
      await this.db.vendor.findFirst({
        where: { id, companyId: actor.companyId, deletedAt: null },
      }),
      'Vendor',
    );
  }
  create(actor: Actor, input: CreateVendorDto) {
    return this.db.vendor.create({
      data: { ...input, companyId: actor.companyId },
    });
  }
  update(actor: Actor, id: string, input: UpdateVendorDto) {
    return this.db.transaction(async (tx) => {
      const old = found(
        await tx.vendor.findFirst({
          where: { companyId: actor.companyId, id, deletedAt: null },
        }),
        'Vendor',
      );
      const saved = await tx.vendor.update({
        where: { companyId_id: { companyId: actor.companyId, id } },
        data: input,
      });
      if (input.status && input.status !== old.status)
        await this.audit.write(
          tx,
          actor,
          'Vendor',
          id,
          input.status === VendorStatus.ACTIVE
            ? 'VENDOR_ACTIVATED'
            : 'VENDOR_ARCHIVED',
          {
            oldValue: { status: old.status },
            newValue: { status: saved.status },
          },
        );
      return saved;
    });
  }
  deactivate(actor: Actor, id: string) {
    return this.update(actor, id, { status: VendorStatus.INACTIVE });
  }

  private async financials(a: Actor, rows: RecordRow[]) {
    const result: Record<string, unknown> = {};

    const ids = rows.map((r) => r.id);

    const totals = await this.db.expense.groupBy({
      by: ['vendorId'],
      where: {
        voidedAt: null,
        companyId: a.companyId,
        vendorId: { in: ids },
        deletedAt: null,
      },
      _sum: { amount: true },
      _count: true,
    });
    const [fuelCounts, serviceCounts] = await Promise.all([
      this.db.fuelTransaction.groupBy({
        by: ['vendorId'],
        where: {
          voidedAt: null,
          companyId: a.companyId,
          vendorId: { in: ids },
          deletedAt: null,
        },
        _count: true,
      }),
      this.db.maintenanceRecord.groupBy({
        by: ['vendorId'],
        where: {
          voidedAt: null,
          companyId: a.companyId,
          vendorId: { in: ids },
          deletedAt: null,
        },
        _count: true,
      }),
    ]);
    for (const row of rows) {
      const total = totals.find((t) => t.vendorId === row.id);
      result['vendor:' + row.id] = {
        spend: total?._sum.amount ?? decimal(0),
        transactions: total?._count ?? 0,
        fuelPurchases:
          fuelCounts.find((r) => r.vendorId === row.id)?._count ?? 0,
        serviceRecords:
          serviceCounts.find((r) => r.vendorId === row.id)?._count ?? 0,
      };
    }

    return result;
  }

  detail(a: Actor, id: string) {
    return readDetail(
      this.db.vendor,
      { ...vendorWhere(a, new ListQuery()), id },
      {
        ...vendorReadOptions,
        financialKey: 'vendor',
        financials: (rows: RecordRow[]) => this.financials(a, rows),
      },
    );
  }
}
