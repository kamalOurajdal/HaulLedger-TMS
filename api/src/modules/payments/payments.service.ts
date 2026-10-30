import { ErrorCode } from '../../common/domain/error-code.js';
import { lifecycleReason } from '../../common/domain/lifecycle.js';
import { Inject, Injectable } from '@nestjs/common';
import { found, invariant } from '../../common/domain/domain-error.js';
import { isOneOf } from '../../common/domain/enum-values.js';
import { validatePaymentAllocation } from '../../common/domain/finance.js';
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
    const payment = found(
      await this.db.payment.findFirst({
        where: { companyId: a.companyId, id, deletedAt: null },
        include: { paymentAllocation_payment: true },
      }),
      'Payment',
    );
    return {
      ...payment,
      unallocatedAmount: payment.reversedAt
        ? money(0)
        : payment.amount.minus(
            sum(payment.paymentAllocation_payment.map((p) => p.amount)),
          ),
    };
  }
  create(a: Actor, d: CreatePaymentDto) {
    return this.db.transaction((tx) => this.createInTransaction(tx, a, d));
  }
  forInvoice(a: Actor, id: string, d: InvoicePaymentDto) {
    return this.db.transaction(async (tx) => {
      const invoice = found(
        await tx.invoice.findFirst({
          where: { companyId: a.companyId, id, deletedAt: null },
        }),
        'Invoice',
      );
      return this.createInTransaction(tx, a, {
        ...d,
        customerId: invoice.customerId,
        allocations: [{ invoiceId: id, amount: d.amount }],
      });
    });
  }
  private async createInTransaction(
    tx: Transaction,
    a: Actor,
    d: CreatePaymentDto,
  ) {
    await validateReferences(tx, a.companyId, d, { allowInactive: true });
    const checks = [];
    for (const allocation of d.allocations) {
      const invoice = found(
        await tx.invoice.findFirst({
          where: {
            companyId: a.companyId,
            id: allocation.invoiceId,
            deletedAt: null,
          },
          include: {
            paymentAllocation_invoice: {
              where: { payment: { deletedAt: null, reversedAt: null } },
            },
          },
        }),
        'Invoice',
      );
      invariant(
        invoice.customerId === d.customerId,
        ErrorCode.CUSTOMER_MISMATCH,
        'Payment and invoices must belong to the same customer.',
        422,
      );
      invariant(
        !isOneOf(invoice.status, [InvoiceStatus.DRAFT, InvoiceStatus.VOID]),
        ErrorCode.INVALID_STATE,
        'Payments require an issued invoice.',
      );
      checks.push({
        ...allocation,
        balance: invoice.total.minus(
          sum(invoice.paymentAllocation_invoice.map((p) => p.amount)),
        ),
      });
    }
    validatePaymentAllocation(d.amount, checks);
    const { allocations, ...values } = d;
    const payment = await tx.payment.create({
      data: { ...values, companyId: a.companyId, amount: money(d.amount) },
    });
    if (allocations.length)
      await tx.paymentAllocation.createMany({
        data: allocations.map((p) => ({
          ...p,
          companyId: a.companyId,
          paymentId: payment.id,
        })),
      });
    for (const allocation of allocations)
      await this.refreshInvoice(tx, a.companyId, allocation.invoiceId);
    await this.audit.write(tx, a, 'Payment', payment.id, 'CREATE', {
      newValue: { amount: payment.amount.toString() },
    });
    return {
      ...payment,
      unallocatedAmount: payment.reversedAt
        ? money(0)
        : payment.amount.minus(sum(allocations.map((p) => p.amount))),
    };
  }
  private async refreshInvoice(tx: Transaction, companyId: string, id: string) {
    const invoice = found(
      await tx.invoice.findFirst({
        where: { companyId, id },
        include: {
          paymentAllocation_invoice: {
            where: { payment: { deletedAt: null, reversedAt: null } },
          },
          invoiceLineItem_invoice: true,
        },
      }),
      'Invoice',
    );
    const paid = sum(invoice.paymentAllocation_invoice.map((p) => p.amount));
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
            deletedAt: null,
            reversedAt: null,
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
  reverse(a: Actor, id: string, reason: string) {
    reason = lifecycleReason(reason);
    return this.db.transaction(async (tx) => {
      const payment = found(
        await tx.payment.findFirst({
          where: { companyId: a.companyId, id, deletedAt: null },
          include: { paymentAllocation_payment: true },
        }),
        'Payment',
      );
      invariant(
        !payment.reversedAt,
        ErrorCode.ALREADY_REVERSED,
        'This payment is already reversed. No additional reversal was recorded.',
      );
      const result = await tx.payment.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: {
          reversedAt: new Date(),
          reversedByUserId: a.id,
          reversalReason: reason,
        },
      });
      for (const allocation of payment.paymentAllocation_payment)
        await this.refreshInvoice(tx, a.companyId, allocation.invoiceId);
      await this.audit.write(tx, a, 'Payment', id, 'PAYMENT_REVERSED', {
        newValue: { reason, externalRefund: false },
        oldValue: { amount: payment.amount.toString() },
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
    const { totals } = aggregateMetrics(delegate, {
      AND: [where, { reversedAt: null }],
    });

    return { total: (await totals(['amount'])).amount };
  }
}
