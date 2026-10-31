import { CustomerStatus } from './customers.enums.js';
import { assertEligible } from '../../common/domain/lifecycle.js';
import {
  customerLifecycle,
  customerLifecycleInclude,
} from './customers.lifecycle.js';
import { AuditService } from '../../database/audit.service.js';
import { Inject, Injectable } from '@nestjs/common';
import { found } from '../../common/domain/domain-error.js';

import { ratio, sum } from '../../common/domain/money.js';
import { dateRange } from '../../common/dto/query.dto.js';
import { ListQuery } from '../../common/query/list-query.dto.js';
import {
  readDetail,
  readPage,
  type RecordRow,
} from '../../common/query/read-model.js';
import { PrismaService } from '../../database/prisma.service.js';
import type { Actor } from '../auth/actor.js';
import { invoiceReadRow } from '../invoices/invoice-status.js';
import { InvoiceStatus } from '../invoices/invoices.enums.js';
import { LoadStatus } from '../loads/loads.enums.js';
import { CreateCustomerDto, UpdateCustomerDto } from './customers.dto.js';
import { customerReadOptions, customerWhere } from './customers.read-model.js';
@Injectable()
export class CustomerService {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}
  remove(a: Actor, id: string) {
    return this.db.transaction(async (tx) => {
      const row = found(
        await tx.customer.findFirst({
          where: { companyId: a.companyId, id, deletedAt: null },
          include: customerLifecycleInclude,
        }),
        'Customer',
      );
      assertEligible(customerLifecycle(row).delete);
      const saved = await tx.customer.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: { deletedAt: new Date(), deletedByUserId: a.id },
      });
      await this.audit.write(tx, a, 'Customer', id, 'CUSTOMER_DELETED');
      return saved;
    });
  }

  list(a: Actor, q: ListQuery) {
    return readPage(this.db.customer, customerWhere(a, q), q, {
      ...customerReadOptions,
      financialKey: 'customer',
      financials: (rows: RecordRow[]) => this.financials(a, rows, q),
    });
  }
  async get(actor: Actor, id: string) {
    return found(
      await this.db.customer.findFirst({
        where: { id, companyId: actor.companyId, deletedAt: null },
      }),
      'Customer',
    );
  }
  create(actor: Actor, input: CreateCustomerDto) {
    return this.db.customer.create({
      data: { ...input, companyId: actor.companyId },
    });
  }
  update(actor: Actor, id: string, input: UpdateCustomerDto) {
    return this.db.transaction(async (tx) => {
      const old = found(
        await tx.customer.findFirst({
          where: { companyId: actor.companyId, id, deletedAt: null },
        }),
        'Customer',
      );
      const saved = await tx.customer.update({
        where: { companyId_id: { companyId: actor.companyId, id } },
        data: input,
      });
      if (input.status && input.status !== old.status)
        await this.audit.write(
          tx,
          actor,
          'Customer',
          id,
          input.status === CustomerStatus.ACTIVE
            ? 'CUSTOMER_ACTIVATED'
            : 'CUSTOMER_ARCHIVED',
          {
            oldValue: { status: old.status },
            newValue: { status: saved.status },
          },
        );
      return saved;
    });
  }
  deactivate(actor: Actor, id: string) {
    return this.update(actor, id, { status: CustomerStatus.INACTIVE });
  }

  private async financials(a: Actor, rows: RecordRow[], q = new ListQuery()) {
    const result: Record<string, unknown> = {};

    const ids = rows.map((r) => r.id);

    const loads = await this.db.load.findMany({
      where: {
        companyId: a.companyId,
        customerId: { in: ids },
        createdAt: dateRange(q),
        deletedAt: null,
        status: { not: LoadStatus.CANCELLED },
      },
    });
    const invoices = await this.db.invoice.findMany({
      where: {
        companyId: a.companyId,
        customerId: { in: ids },
        deletedAt: null,
        status: { not: InvoiceStatus.VOID },
      },
      include: {
        paymentAllocation_invoice: {
          where: { payment: { deletedAt: null, reversedAt: null } },
        },
      },
    });
    for (const row of rows) {
      const customerLoads = loads.filter((l) => l.customerId === row.id),
        bills = invoices.filter((i) => i.customerId === row.id),
        revenue = sum(customerLoads.map((l) => l.rate));
      result['customer:' + row.id] = {
        totalMiles: sum(customerLoads.map((l) => l.estimatedRouteMiles ?? 0)),
        revenuePerMile: ratio(
          revenue,
          sum(customerLoads.map((l) => l.estimatedRouteMiles ?? 0)),
        ),
        averageRate: customerLoads.length
          ? revenue.div(customerLoads.length)
          : 0,
        loads: customerLoads.length,
        revenue,
        outstanding: sum(
          bills
            .filter((i) => i.status !== InvoiceStatus.DRAFT)
            .map((i) => invoiceReadRow(i).balance),
        ),
        paid: sum(bills.map((i) => invoiceReadRow(i).paidAmount)),
      };
    }

    return result;
  }

  detail(a: Actor, id: string) {
    return readDetail(
      this.db.customer,
      { ...customerWhere(a, new ListQuery()), id },
      {
        ...customerReadOptions,
        financialKey: 'customer',
        financials: (rows: RecordRow[]) => this.financials(a, rows),
      },
    );
  }
}
