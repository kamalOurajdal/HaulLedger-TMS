import {
  effectiveInvoiceStatus,
  invoiceStatusFilter,
} from './invoice-status.js';
import { Injectable, Inject } from '@nestjs/common';
import {
  PrismaService,
  type Transaction,
} from '../../database/prisma.service.js';
import { SequenceService } from '../../database/sequence.service.js';
import { AuditService } from '../../database/audit.service.js';
import { validateReferences } from '../../database/references.js';
import { found, invariant } from '../../common/domain/domain-error.js';
import { decimal, money, sum, positive } from '../../common/domain/money.js';
import { paged, pageArgs, dateRange } from '../../common/dto/query.dto.js';
import type { Actor } from '../auth/actor.js';
import {
  CreateInvoiceDto,
  UpdateInvoiceDto,
  InvoiceLineDto,
  InvoiceQuery,
} from './invoices.dto.js';
@Injectable()
export class InvoicesService {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(SequenceService) private readonly numbers: SequenceService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}
  async list(a: Actor, q: InvoiceQuery) {
    const where = {
      companyId: a.companyId,
      deletedAt: null,
      ...invoiceStatusFilter(q.status),
      customerId: q.customerId,
      invoiceDate: dateRange(q),
      invoiceNumber: q.search
        ? { contains: q.search, mode: 'insensitive' as const }
        : undefined,
    };
    const [rows, total] = await Promise.all([
      this.db.invoice.findMany({
        where,
        ...pageArgs(q),
        include: {
          paymentAllocation_invoice: {
            where: { payment: { deletedAt: null } },
          },
        },
      }),
      this.db.invoice.count({ where }),
    ]);
    return paged(
      rows.map((row) => this.balance(row)),
      total,
      q,
    );
  }
  async get(a: Actor, id: string) {
    const row = found(
      await this.db.invoice.findFirst({
        where: { companyId: a.companyId, id, deletedAt: null },
        include: {
          customer: true,
          invoiceLineItem_invoice: true,
          paymentAllocation_invoice: {
            where: { payment: { deletedAt: null } },
            include: { payment: true },
          },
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
      status: string;
      dueDate: Date;
      paymentAllocation_invoice: {
        amount: import('../../generated/prisma/client.js').Prisma.Decimal;
      }[];
    },
  >(row: T) {
    const { paymentAllocation_invoice, ...rest } = row;
    const paidAmount = sum(paymentAllocation_invoice.map((p) => p.amount));
    const status = effectiveInvoiceStatus(row.status, row.dueDate);
    return {
      ...rest,
      status,
      payments: paymentAllocation_invoice,
      paidAmount,
      balance: row.total.minus(paidAmount),
    };
  }
  create(a: Actor, d: CreateInvoiceDto) {
    return this.db.transaction(async (tx) => {
      await validateReferences(tx, a.companyId, d);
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
          where: { companyId: a.companyId, id, deletedAt: null },
          include: { invoiceLineItem_invoice: true },
        }),
        'Invoice',
      );
      invariant(
        old.status === 'DRAFT',
        'INVALID_STATE',
        'Only draft invoices can be edited.',
      );
      const next = { ...old, ...d };
      this.dates(next);
      await validateReferences(tx, a.companyId, {
        customerId: next.customerId,
      });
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
      'DUPLICATE_LOAD',
      'A load may appear only once on an invoice.',
      422,
    );
    for (const line of inputs) {
      positive(line.quantity, 'Quantity');
      invariant(
        decimal(line.rate).gte(0),
        'VALIDATION_ERROR',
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
          'CUSTOMER_MISMATCH',
          'All invoice loads must belong to the invoice customer.',
          422,
        );
        invariant(
          load.status === 'DELIVERED',
          'INVALID_STATE',
          'Only delivered loads can be invoiced.',
        );
        invariant(
          !(await tx.invoiceLineItem.findFirst({
            where: {
              companyId,
              loadId: line.loadId,
              invoiceId: invoiceId ? { not: invoiceId } : undefined,
              invoice: { deletedAt: null, status: { not: 'VOID' } },
            },
          })),
          'LOAD_ALREADY_INVOICED',
          'This load already belongs to a non-void invoice.',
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
          where: { companyId: a.companyId, id, deletedAt: null },
          include: { invoiceLineItem_invoice: true },
        }),
        'Invoice',
      );
      invariant(
        invoice.status === 'DRAFT',
        'INVALID_STATE',
        'Only draft invoices can be sent.',
      );
      const updated = await tx.invoice.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: { status: 'SENT' },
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
        data: { status: 'INVOICED' },
      });
      await this.audit.write(tx, a, 'Invoice', id, 'SEND');
      return updated;
    });
  }
  void(a: Actor, id: string, archive = false) {
    return this.db.transaction(async (tx) => {
      const invoice = found(
        await tx.invoice.findFirst({
          where: { companyId: a.companyId, id, deletedAt: null },
          include: {
            invoiceLineItem_invoice: true,
            paymentAllocation_invoice: {
              where: { payment: { deletedAt: null } },
            },
          },
        }),
        'Invoice',
      );
      invariant(
        invoice.status !== 'VOID',
        'INVALID_STATE',
        'Invoice is already void.',
      );
      invariant(
        !invoice.paymentAllocation_invoice.length,
        'INVALID_STATE',
        'Reverse payments before voiding this invoice.',
      );
      await tx.load.updateMany({
        where: {
          companyId: a.companyId,
          id: {
            in: invoice.invoiceLineItem_invoice.flatMap((l) =>
              l.loadId ? [l.loadId] : [],
            ),
          },
          status: 'INVOICED',
        },
        data: { status: 'DELIVERED' },
      });
      const result = await tx.invoice.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: {
          status: 'VOID',
          deletedAt: archive ? new Date() : undefined,
          deletedBy: archive ? a.id : undefined,
        },
      });
      await this.audit.write(
        tx,
        a,
        'Invoice',
        id,
        archive ? 'ARCHIVE' : 'VOID',
      );
      return result;
    });
  }
  private dates(d: { invoiceDate: Date; dueDate: Date }) {
    invariant(
      d.dueDate >= d.invoiceDate,
      'VALIDATION_ERROR',
      'Due date must not precede invoice date.',
      422,
    );
  }
}
