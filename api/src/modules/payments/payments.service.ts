import { ErrorCode } from '../../common/domain/error-code.js';
import { Inject, Injectable } from '@nestjs/common';
import { found, invariant } from '../../common/domain/domain-error.js';
import { validateInvoicePayment } from '../../common/domain/finance.js';
import { money, sum } from '../../common/domain/money.js';
import { ListQuery } from '../../common/query/list-query.dto.js';
import {
  aggregateMetrics,
  readDetail,
  readPage,
} from '../../common/query/read-model.js';
import { AuditService } from '../../database/audit.service.js';
import {
  PrismaService,
  type Transaction,
} from '../../database/prisma.service.js';
import { validateReferences } from '../../database/references.js';
import type { Actor } from '../auth/actor.js';
import { InvoiceStatus } from '../invoices/invoices.enums.js';
import { LoadStatus } from '../loads/loads.enums.js';
import {
  CreatePaymentDto,
  InvoicePaymentDto,
  UpdatePaymentDto,
} from './payments.dto.js';
import { paymentReadOptions, paymentWhere } from './payments.read-model.js';
@Injectable()
export class PaymentsService {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}
  list(a: Actor, q: ListQuery) {
    return readPage(this.db.payment, paymentWhere(a, q), q, {
      ...paymentReadOptions,
    });
  }
  async get(a: Actor, id: string) {
    return found(
      await this.db.payment.findFirst({
        where: { companyId: a.companyId, id },
        include: { invoice: true },
      }),
      'Payment',
    );
  }
  create(a: Actor, d: CreatePaymentDto) {
    return this.db.transaction((tx) => this.createInTransaction(tx, a, d));
  }
  forInvoice(a: Actor, id: string, d: InvoicePaymentDto) {
    return this.create(a, { ...d, invoiceId: id });
  }
  private async createInTransaction(
    tx: Transaction,
    a: Actor,
    d: CreatePaymentDto,
  ) {
    const invoice = found(
      await tx.invoice.findFirst({
        where: { companyId: a.companyId, id: d.invoiceId },
        include: { payments: true },
      }),
      'Invoice',
    );
    await validateReferences(
      tx,
      a.companyId,
      { customerId: invoice.customerId },
      { allowInactive: true },
    );
    invariant(
      invoice.status !== InvoiceStatus.DRAFT,
      ErrorCode.INVALID_STATE,
      'Payments require an issued invoice.',
    );
    const amount = money(d.amount);
    validateInvoicePayment(
      amount,
      invoice.total.minus(sum(invoice.payments.map((p) => p.amount))),
    );
    const payment = await tx.payment.create({
      data: {
        ...d,
        companyId: a.companyId,
        customerId: invoice.customerId,
        amount,
      },
    });
    await this.refreshInvoice(tx, a.companyId, invoice.id);
    await this.audit.write(tx, a, 'Payment', payment.id, 'CREATE', {
      newValue: { invoiceId: invoice.id, amount: payment.amount.toString() },
    });
    return payment;
  }
  private async refreshInvoice(tx: Transaction, companyId: string, id: string) {
    const invoice = found(
      await tx.invoice.findFirst({
        where: { companyId, id },
        include: {
          payments: true,
          invoiceLineItem_invoice: true,
        },
      }),
      'Invoice',
    );
    const paid = sum(invoice.payments.map((p) => p.amount));
    const status = paid.gte(invoice.total)
      ? InvoiceStatus.PAID
      : paid.gt(0)
        ? InvoiceStatus.PARTIALLY_PAID
        : InvoiceStatus.SENT;
    await tx.invoice.update({
      where: { companyId_id: { companyId, id } },
      data: { status },
    });
    await tx.load.updateMany({
      where: {
        companyId,
        id: {
          in: invoice.invoiceLineItem_invoice.flatMap((l) =>
            l.loadId ? [l.loadId] : [],
          ),
        },
      },
      data: {
        status:
          status === InvoiceStatus.PAID ? LoadStatus.PAID : LoadStatus.INVOICED,
      },
    });
  }
  update(a: Actor, id: string, d: UpdatePaymentDto) {
    return this.db.transaction(async (tx) => {
      found(
        await tx.payment.findFirst({
          where: {
            companyId: a.companyId,
            id,
          },
        }),
        'Payment',
      );
      const saved = await tx.payment.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: d,
      });
      await this.audit.write(tx, a, 'Payment', id, 'UPDATE_METADATA');
      return saved;
    });
  }
  delete(a: Actor, id: string) {
    return this.db.transaction(async (tx) => {
      const payment = found(
        await tx.payment.findFirst({ where: { companyId: a.companyId, id } }),
        'Payment',
      );
      const result = await tx.payment.delete({
        where: { companyId_id: { companyId: a.companyId, id } },
      });
      await this.refreshInvoice(tx, a.companyId, payment.invoiceId);
      await this.audit.write(tx, a, 'Payment', id, 'PAYMENT_DELETED', {
        oldValue: {
          invoiceId: payment.invoiceId,
          amount: payment.amount.toString(),
          paymentDate: payment.paymentDate.toISOString(),
          method: payment.method,
          referenceNumber: payment.referenceNumber,
        },
      });
      return result;
    });
  }

  detail(a: Actor, id: string) {
    return readDetail(
      this.db.payment,
      { ...paymentWhere(a, new ListQuery()), id },
      { ...paymentReadOptions },
    );
  }

  async stats(a: Actor, q: ListQuery) {
    const where = paymentWhere(a, q),
      delegate = this.db.payment;
    const { totals } = aggregateMetrics(delegate, where);

    return { total: (await totals(['amount'])).amount };
  }
}
