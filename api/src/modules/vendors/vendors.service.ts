import { Inject, Injectable } from '@nestjs/common';
import { found } from '../../common/domain/domain-error.js';
import { EntityStatus } from '../../common/domain/entity-status.js';
import { decimal } from '../../common/domain/money.js';
import { ListQuery } from '../../common/query/list-query.dto.js';
import {
  readDetail,
  readPage,
  type RecordRow,
} from '../../common/query/read-model.js';
import { PrismaService } from '../../database/prisma.service.js';
import type { Actor } from '../auth/actor.js';
import { ProfitabilityService } from '../profitability/profitability.service.js';
import { CreateVendorDto, UpdateVendorDto } from './vendors.dto.js';
import { vendorReadOptions, vendorWhere } from './vendors.read-model.js';
@Injectable()
export class VendorService {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(ProfitabilityService)
    private readonly profits: ProfitabilityService,
  ) {}
  list(a: Actor, q: ListQuery) {
    return readPage(this.db.vendor, vendorWhere(a, q), q, {
      ...vendorReadOptions,
      financials: (rows: RecordRow[]) => this.financials(a, rows),
    });
  }
  async get(actor: Actor, id: string) {
    return found(
      await this.db.vendor.findFirst({
        where: { id, companyId: actor.companyId },
      }),
      'Vendor',
    );
  }
  create(actor: Actor, input: CreateVendorDto) {
    return this.db.vendor.create({
      data: { ...input, companyId: actor.companyId },
    });
  }
  async update(actor: Actor, id: string, input: UpdateVendorDto) {
    await this.get(actor, id);
    return this.db.vendor.update({
      where: { companyId_id: { companyId: actor.companyId, id } },
      data: input,
    });
  }
  deactivate(actor: Actor, id: string) {
    return this.update(actor, id, { status: EntityStatus.INACTIVE });
  }

  private async financials(a: Actor, rows: RecordRow[]) {
    const result: Record<string, unknown> = {};

    const ids = rows.map((r) => r.id);

    const totals = await this.db.expense.groupBy({
      by: ['vendorId'],
      where: {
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
          companyId: a.companyId,
          vendorId: { in: ids },
          deletedAt: null,
        },
        _count: true,
      }),
      this.db.maintenanceRecord.groupBy({
        by: ['vendorId'],
        where: {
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
        financials: (rows: RecordRow[]) => this.financials(a, rows),
      },
    );
  }
}
