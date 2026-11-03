import { describe, expect, it, vi } from 'vitest';
import { decimal } from '../../common/domain/money.js';
import type { AuditService } from '../../database/audit.service.js';
import type {
  PrismaService,
  Transaction,
} from '../../database/prisma.service.js';
import type { SequenceService } from '../../database/sequence.service.js';
import type { Actor } from '../auth/actor.js';
import { ListQuery } from '../../common/query/list-query.dto.js';
import { paymentWhere } from '../payments/payments.read-model.js';
import { PaymentsService } from '../payments/payments.service.js';
import { invoiceLifecycle } from './invoices.lifecycle.js';
import { InvoicesService } from './invoices.service.js';

const actor: Actor = { id: 'user-1', companyId: 'company-1', role: 'OWNER' };
function setup(status = 'SENT', paid = '0') {
  const invoice = {
    id: 'invoice-1',
    companyId: actor.companyId,
    customerId: 'customer-1',
    invoiceNumber: 'INV-1',
    status,
    total: decimal('100'),
    invoiceLineItem_invoice: [
      { id: 'line-1', loadId: 'load-1' },
      { id: 'line-2', loadId: null },
    ],
    payments: paid === '0' ? [] : [{ id: 'payment-1', amount: decimal(paid) }],
  };
  const payment = {
    id: 'payment-new',
    invoiceId: invoice.id,
    amount: decimal('40'),
    paymentDate: new Date('2026-11-01'),
    method: 'ACH',
    referenceNumber: 'REF-1',
  };
  const tx = {
    invoice: {
      findFirst: vi.fn().mockResolvedValue(invoice),
      update: vi.fn().mockResolvedValue(invoice),
      delete: vi.fn().mockResolvedValue(invoice),
    },
    customer: {
      findFirst: vi.fn().mockResolvedValue({ id: invoice.customerId }),
    },
    payment: {
      create: vi.fn().mockImplementation(async ({ data }) => {
        const result = { ...payment, ...data };
        invoice.payments.push(result);
        return result;
      }),
      findFirst: vi.fn().mockResolvedValue(payment),
      update: vi.fn().mockResolvedValue(payment),
      delete: vi.fn().mockImplementation(async () => {
        invoice.payments = invoice.payments.filter((p) => p.id !== payment.id);
        return payment;
      }),
      deleteMany: vi.fn().mockResolvedValue({ count: invoice.payments.length }),
    },
    invoiceLineItem: { deleteMany: vi.fn().mockResolvedValue({ count: 2 }) },
    load: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
  };
  const db = {
    transaction: vi.fn((work: (tx: Transaction) => Promise<unknown>) =>
      work(tx as unknown as Transaction),
    ),
  };
  const audit = { write: vi.fn().mockResolvedValue({}) };
  return {
    invoice,
    payment,
    tx,
    audit,
    invoices: new InvoicesService(
      db as unknown as PrismaService,
      {} as SequenceService,
      audit as unknown as AuditService,
    ),
    payments: new PaymentsService(
      db as unknown as PrismaService,
      audit as unknown as AuditService,
    ),
  };
}

describe('payments owned by one invoice', () => {
  it('records a partial payment for the invoice customer and updates the invoice and load', async () => {
    const { payments, invoice, tx } = setup();
    const result = await payments.forInvoice(actor, invoice.id, {
      amount: '40',
      paymentDate: new Date(),
    });
    expect(result).toMatchObject({
      invoiceId: invoice.id,
      customerId: invoice.customerId,
      companyId: actor.companyId,
    });
    expect(tx.invoice.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { companyId: actor.companyId, id: invoice.id },
        include: { payments: true },
      }),
    );
    expect(tx.invoice.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { status: 'PARTIALLY_PAID' } }),
    );
    expect(tx.load.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: { status: 'INVOICED' } }),
    );
  });
  it('marks the invoice and load paid when a second payment covers the remaining balance', async () => {
    const { payments, invoice, tx } = setup('PARTIALLY_PAID', '60');
    await payments.create(actor, {
      invoiceId: invoice.id,
      amount: '40',
      paymentDate: new Date(),
    });
    expect(tx.invoice.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { status: 'PAID' } }),
    );
    expect(tx.load.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: { status: 'PAID' } }),
    );
  });
  it('rejects a payment exceeding the remaining balance before writing', async () => {
    const { payments, invoice, tx } = setup('PARTIALLY_PAID', '60');
    await expect(
      payments.create(actor, {
        invoiceId: invoice.id,
        amount: '41',
        paymentDate: new Date(),
      }),
    ).rejects.toMatchObject({ code: 'OVERPAYMENT' });
    expect(tx.payment.create).not.toHaveBeenCalled();
  });
  it('rejects payments for a draft invoice', async () => {
    const { payments, invoice, tx } = setup('DRAFT');
    await expect(
      payments.forInvoice(actor, invoice.id, {
        amount: '40',
        paymentDate: new Date(),
      }),
    ).rejects.toMatchObject({ code: 'INVALID_STATE' });
    expect(tx.payment.create).not.toHaveBeenCalled();
  });
  it('rejects an invoice outside the company before writing', async () => {
    const { payments, tx } = setup();
    tx.invoice.findFirst.mockResolvedValue(null);
    await expect(
      payments.forInvoice(actor, 'foreign-invoice', {
        amount: '40',
        paymentDate: new Date(),
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(tx.payment.create).not.toHaveBeenCalled();
  });
  it.each([
    { paid: '40', remaining: '0', status: 'SENT' },
    { paid: '100', remaining: '60', status: 'PARTIALLY_PAID' },
  ])(
    'deletes a payment and recalculates $status from the remaining payments',
    async ({ paid, remaining, status }) => {
      const { payments, invoice, payment, tx, audit } = setup('PAID', paid);
      invoice.payments = [
        payment,
        ...(remaining === '0'
          ? []
          : [{ id: 'payment-other', amount: decimal(remaining) }]),
      ];
      await expect(payments.delete(actor, payment.id)).resolves.toBe(payment);
      expect(tx.payment.delete).toHaveBeenCalledWith({
        where: { companyId_id: { companyId: actor.companyId, id: payment.id } },
      });
      expect(tx.payment.delete).toHaveBeenCalledBefore(tx.invoice.findFirst);
      expect(tx.invoice.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: { status } }),
      );
      expect(tx.load.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({ data: { status: 'INVOICED' } }),
      );
      expect(invoice.payments.map((p) => p.id)).toEqual(
        remaining === '0' ? [] : ['payment-other'],
      );
      expect(audit.write).toHaveBeenCalledWith(
        tx,
        actor,
        'Payment',
        payment.id,
        'PAYMENT_DELETED',
        {
          oldValue: {
            invoiceId: invoice.id,
            amount: '40',
            paymentDate: payment.paymentDate.toISOString(),
            method: 'ACH',
            referenceNumber: 'REF-1',
          },
        },
      );
    },
  );
  it('does not delete a missing or foreign-company payment', async () => {
    const { payments, tx, audit } = setup();
    tx.payment.findFirst.mockResolvedValue(null);
    await expect(
      payments.delete(actor, 'foreign-payment'),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(tx.payment.findFirst).toHaveBeenCalledWith({
      where: { companyId: actor.companyId, id: 'foreign-payment' },
    });
    expect(tx.payment.delete).not.toHaveBeenCalled();
    expect(tx.invoice.update).not.toHaveBeenCalled();
    expect(tx.load.updateMany).not.toHaveBeenCalled();
    expect(audit.write).not.toHaveBeenCalled();
  });
});

describe('permanent invoice deletion', () => {
  it.each(['DRAFT', 'SENT', 'PARTIALLY_PAID', 'PAID'])(
    'deletes a %s invoice and its payments and lines with an audit record',
    async (status) => {
      const { invoices, invoice, tx, audit } = setup(status, '100');
      expect(
        invoiceLifecycle().delete.allowed,
      ).toBe(true);
      await invoices.remove(actor, invoice.id);
      const where = { companyId: actor.companyId, invoiceId: invoice.id };
      expect(tx.payment.deleteMany).toHaveBeenCalledWith({ where });
      expect(tx.invoiceLineItem.deleteMany).toHaveBeenCalledWith({ where });
      expect(tx.payment.deleteMany).toHaveBeenCalledBefore(tx.invoice.delete);
      expect(tx.invoiceLineItem.deleteMany).toHaveBeenCalledBefore(
        tx.invoice.delete,
      );
      expect(tx.invoice.delete).toHaveBeenCalledWith({
        where: { companyId_id: { companyId: actor.companyId, id: invoice.id } },
      });
      expect(audit.write).toHaveBeenCalledWith(
        tx,
        actor,
        'Invoice',
        invoice.id,
        'INVOICE_DELETED',
        expect.objectContaining({
          oldValue: expect.objectContaining({
            status,
            invoiceNumber: 'INV-1',
            payments: [{ id: 'payment-1', amount: '100' }],
          }),
        }),
      );
    },
  );
  it('only releases billed loads with no remaining invoice', async () => {
    const { invoices, invoice, tx } = setup('SENT');
    await invoices.remove(actor, invoice.id);
    expect(tx.load.updateMany).toHaveBeenCalledWith({
      where: {
        companyId: actor.companyId,
        id: { in: ['load-1'] },
        status: { in: ['INVOICED', 'PAID'] },
        invoiceLineItem_load: {
          none: {},
        },
      },
      data: { status: 'DELIVERED' },
    });
  });
  it('does not touch records when the invoice is outside the company', async () => {
    const { invoices, tx, audit } = setup();
    tx.invoice.findFirst.mockResolvedValue(null);
    await expect(
      invoices.remove(actor, 'foreign-invoice'),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(tx.invoice.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { companyId: actor.companyId, id: 'foreign-invoice' },
      }),
    );
    expect(tx.payment.deleteMany).not.toHaveBeenCalled();
    expect(tx.invoiceLineItem.deleteMany).not.toHaveBeenCalled();
    expect(tx.invoice.delete).not.toHaveBeenCalled();
    expect(audit.write).not.toHaveBeenCalled();
  });
});

describe('payment reads without lifecycle status', () => {
  it('rejects the retired status instead of returning misleading results', () => {
    expect(() =>
      paymentWhere(
        actor,
        Object.assign(new ListQuery(), { status: 'REVERSED' }),
      ),
    ).toThrow('Unsupported status');
    expect(
      paymentWhere(
        actor,
        Object.assign(new ListQuery(), { invoiceId: 'invoice-1' }),
      ),
    ).toEqual({ companyId: actor.companyId, invoiceId: 'invoice-1' });
  });
});
