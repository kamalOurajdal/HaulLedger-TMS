import { ErrorCode } from '../../common/domain/error-code.js';
import { Inject, Injectable } from '@nestjs/common';
import { found, invariant } from '../../common/domain/domain-error.js';
import { decimal, money, positive, sum } from '../../common/domain/money.js';
import { ListQuery } from '../../common/query/list-query.dto.js';
import { readDetail, readPage } from '../../common/query/read-model.js';
import { AuditService } from '../../database/audit.service.js';
import {
  PrismaService,
  type Transaction,
} from '../../database/prisma.service.js';
import { validateReferences } from '../../database/references.js';
import { SequenceService } from '../../database/sequence.service.js';
import type { Actor } from '../auth/actor.js';
import { invoiceReadRow } from '../invoices/invoice-status.js';
import { LoadStatus } from '../loads/loads.enums.js';
import { effectiveInvoiceStatus } from './invoice-status.js';
import {
  CreateInvoiceDto,
  InvoiceLineDto,
  UpdateInvoiceDto,
} from './invoices.dto.js';
import { InvoiceStatus } from './invoices.enums.js';
import { invoiceReadOptions, invoiceWhere } from './invoices.read-model.js';
@Injectable()
export class InvoicesService {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(SequenceService) private readonly numbers: SequenceService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}
  list(a: Actor, q: ListQuery) {
    return readPage(this.db.invoice, invoiceWhere(a, q), q, {
      ...invoiceReadOptions,
    });
  }
  async get(a: Actor, id: string) {
    const row = found(
      await this.db.invoice.findFirst({
        where: { companyId: a.companyId, id },
        include: {
          customer: true,
          invoiceLineItem_invoice: true,
          payments: true,
        },
      }),
      'Invoice',
    );
    const { invoiceLineItem_invoice, ...rest } = row;
    return { ...this.balance(rest), lines: invoiceLineItem_invoice };
  }
  private balance<
    T extends {
      total: import('../../generated/prisma/client.js').Prisma.Decimal;
      status: InvoiceStatus;
      dueDate: Date;
      payments: {
        amount: import('../../generated/prisma/client.js').Prisma.Decimal;
      }[];
    },
  >(row: T) {
    const { payments, ...rest } = row;
    const paidAmount = sum(payments.map((p) => p.amount));
    const status = effectiveInvoiceStatus(row.status, row.dueDate);
    return {
      ...rest,
      status,
      payments,
      paidAmount,
      balance: row.total.minus(paidAmount),
    };
  }
  create(a: Actor, d: CreateInvoiceDto) {
    return this.db.transaction(async (tx) => {
      // Deactivation must not prevent billing existing delivered work.
      await validateReferences(tx, a.companyId, d, { allowInactive: true });
      this.dates(d);
      const lines = await this.lines(tx, a.companyId, d.customerId, d.lines);
      const subtotal = sum(lines.map((l) => l.amount));
      const total = money(subtotal.plus(d.adjustments ?? 0));
      positive(total, 'Invoice total');
      const invoice = await tx.invoice.create({
        data: {
          companyId: a.companyId,
          customerId: d.customerId,
          invoiceNumber: await this.numbers.next(tx, a.companyId, 'invoice'),
          invoiceDate: d.invoiceDate,
          dueDate: d.dueDate,
          notes: d.notes,
          subtotal,
          adjustments: d.adjustments ?? 0,
          total,
        },
      });
      await tx.invoiceLineItem.createMany({
        data: lines.map((line) => ({
          ...line,
          companyId: a.companyId,
          invoiceId: invoice.id,
        })),
      });
      await this.audit.write(tx, a, 'Invoice', invoice.id, 'CREATE', {
        newValue: { total: total.toString() },
      });
      return invoice;
    });
  }
  update(a: Actor, id: string, d: UpdateInvoiceDto) {
    return this.db.transaction(async (tx) => {
      const old = found(
        await tx.invoice.findFirst({
          where: { companyId: a.companyId, id },
          include: { invoiceLineItem_invoice: true },
        }),
        'Invoice',
      );
      invariant(
        old.status === InvoiceStatus.DRAFT,
        ErrorCode.INVALID_STATE,
        'Only draft invoices can be edited.',
      );
      const next = { ...old, ...d };
      this.dates(next);
      await validateReferences(
        tx,
        a.companyId,
        {
          customerId: next.customerId,
        },
        { existing: { customerId: old.customerId } },
      );
      const inputs =
        d.lines ??
        old.invoiceLineItem_invoice.map((l) => ({
          loadId: l.loadId ?? undefined,
          description: l.description,
          quantity: l.quantity.toString(),
          rate: l.rate.toString(),
        }));
      const lines = await this.lines(
        tx,
        a.companyId,
        next.customerId,
        inputs,
        id,
      );
      const subtotal = sum(lines.map((l) => l.amount));
      const total = money(subtotal.plus(next.adjustments));
      positive(total, 'Invoice total');
      await tx.invoiceLineItem.deleteMany({
        where: { companyId: a.companyId, invoiceId: id },
      });
      await tx.invoiceLineItem.createMany({
        data: lines.map((line) => ({
          ...line,
          companyId: a.companyId,
          invoiceId: id,
        })),
      });
      const { lines: _, ...values } = d;
      void _;
      const saved = await tx.invoice.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: { ...values, subtotal, total },
      });
      await this.audit.write(tx, a, 'Invoice', id, 'UPDATE', {
        oldValue: { total: old.total.toString() },
        newValue: { total: total.toString() },
      });
      return saved;
    });
  }
  private async lines(
    tx: Transaction,
    companyId: string,
    customerId: string,
    inputs: InvoiceLineDto[],
    invoiceId?: string,
  ) {
    const loadIds = inputs.flatMap((l) => (l.loadId ? [l.loadId] : []));
    invariant(
      new Set(loadIds).size === loadIds.length,
      ErrorCode.DUPLICATE_LOAD,
      'A load may appear only once on an invoice.',
      422,
    );
    for (const line of inputs) {
      positive(line.quantity, 'Quantity');
      invariant(
        decimal(line.rate).gte(0),
        ErrorCode.VALIDATION_ERROR,
        'Line rate cannot be negative.',
        422,
      );
      if (line.loadId) {
        const load = found(
          await tx.load.findFirst({
            where: { companyId, id: line.loadId, deletedAt: null },
          }),
          'Load',
        );
        invariant(
          load.customerId === customerId,
          ErrorCode.CUSTOMER_MISMATCH,
          'All invoice loads must belong to the invoice customer.',
          422,
        );
        invariant(
          load.status === LoadStatus.DELIVERED,
          ErrorCode.INVALID_STATE,
          'Only delivered loads can be invoiced.',
        );
        invariant(
          !(await tx.invoiceLineItem.findFirst({
            where: {
              companyId,
              loadId: line.loadId,
              invoiceId: invoiceId ? { not: invoiceId } : undefined,
            },
          })),
          ErrorCode.LOAD_ALREADY_INVOICED,
          'This load already belongs to an invoice.',
        );
      }
    }
    return inputs.map((line) => ({
      ...line,
      amount: money(decimal(line.quantity).mul(line.rate)),
    }));
  }
  send(a: Actor, id: string) {
    return this.db.transaction(async (tx) => {
      const invoice = found(
        await tx.invoice.findFirst({
          where: { companyId: a.companyId, id },
          include: { invoiceLineItem_invoice: true },
        }),
        'Invoice',
      );
      invariant(
        invoice.status === InvoiceStatus.DRAFT,
        ErrorCode.INVALID_STATE,
        'Only draft invoices can be sent.',
      );
      const updated = await tx.invoice.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: { status: InvoiceStatus.SENT },
      });
      await tx.load.updateMany({
        where: {
          companyId: a.companyId,
          id: {
            in: invoice.invoiceLineItem_invoice.flatMap((l) =>
              l.loadId ? [l.loadId] : [],
            ),
          },
        },
        data: { status: LoadStatus.INVOICED },
      });
      await this.audit.write(tx, a, 'Invoice', id, 'SEND');
      return updated;
    });
  }
  remove(a: Actor, id: string) {
    return this.db.transaction(async (tx) => {
      const invoice = found(
        await tx.invoice.findFirst({
          where: { companyId: a.companyId, id },
          include: {
            invoiceLineItem_invoice: true,
            payments: true,
          },
        }),
        'Invoice',
      );
      await tx.payment.deleteMany({
        where: { companyId: a.companyId, invoiceId: id },
      });
      await tx.invoiceLineItem.deleteMany({
        where: { companyId: a.companyId, invoiceId: id },
      });
      const result = await tx.invoice.delete({
        where: { companyId_id: { companyId: a.companyId, id } },
      });
      await tx.load.updateMany({
        where: {
          companyId: a.companyId,
          id: {
            in: invoice.invoiceLineItem_invoice.flatMap((line) =>
              line.loadId ? [line.loadId] : [],
            ),
          },
          status: { in: [LoadStatus.INVOICED, LoadStatus.PAID] },
          invoiceLineItem_load: {
            none: {},
          },
        },
        data: { status: LoadStatus.DELIVERED },
      });
      await this.audit.write(tx, a, 'Invoice', id, 'INVOICE_DELETED', {
        oldValue: {
          invoiceNumber: invoice.invoiceNumber,
          status: invoice.status,
          total: invoice.total.toString(),
          lineItemIds: invoice.invoiceLineItem_invoice.map((line) => line.id),
          payments: invoice.payments.map((payment) => ({
            id: payment.id,
            amount: payment.amount.toString(),
          })),
        },
      });
      return result;
    });
  }
  private dates(d: { invoiceDate: Date; dueDate: Date }) {
    invariant(
      d.dueDate >= d.invoiceDate,
      ErrorCode.VALIDATION_ERROR,
      'Due date must not precede invoice date.',
      422,
    );
  }

  detail(a: Actor, id: string) {
    return readDetail(
      this.db.invoice,
      { ...invoiceWhere(a, new ListQuery()), id },
      { ...invoiceReadOptions },
    );
  }

  async stats(a: Actor, q: ListQuery) {
    const where = invoiceWhere(a, q),
      delegate = this.db.invoice;

    const rows = await delegate.findMany({
      where,
      select: {
        status: true,
        dueDate: true,
        total: true,
        payments: {
          select: {
            amount: true,
            paymentDate: true,
          },
        },
      },
    });
    const month = new Date().toISOString().slice(0, 7);
    const result = {
      outstanding: decimal(0),
      due: decimal(0),
      overdue: decimal(0),
      paid: decimal(0),
    };
    for (const raw of rows) {
      const row = invoiceReadRow(raw);
      if (row.status !== InvoiceStatus.DRAFT)
        result.outstanding = result.outstanding.plus(row.balance);
      if (row.status === InvoiceStatus.DUE_SOON)
        result.due = result.due.plus(row.balance);
      if (row.status === InvoiceStatus.OVERDUE)
        result.overdue = result.overdue.plus(row.balance);
      // Count payments belonging to the matching invoices.
      for (const payment of raw.payments)
        if (new Date(payment.paymentDate).toISOString().startsWith(month))
          result.paid = result.paid.plus(payment.amount);
    }
    return Object.fromEntries(
      Object.entries(result).map(([key, value]) => [key, Number(value)]),
    );
  }
}
