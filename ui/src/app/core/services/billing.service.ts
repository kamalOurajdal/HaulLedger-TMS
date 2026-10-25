import { CostService } from './cost.service';
import { Injectable, inject } from '@angular/core';
import { WorkspaceState } from './workspace-state';
import { money } from '../../domain/utils/money';
import {
  Load,
  LoadStop,
  LoadStatus,
  LoadView,
  Expense,
  FuelTransaction,
  MaintenanceRecord,
  Trip,
  TripLoad,
  TripSegment,
  ExpenseAllocation,
  AllocationMethod,
  Invoice,
  InvoiceLineItem,
  Payment,
  COMPANY_ID,
  Driver,
  DriverDefaults,
  FinancialSummary,
  PerDiemEntry,
  ExpenseCategory,
} from '../../domain/models/models';
import { DEMO_AS_OF, hydrateDriver } from '../utils/driver';

@Injectable({ providedIn: 'root' })
export class BillingService {
  private data = inject(WorkspaceState);
  private costs = inject(CostService);
  constructor() {
    this.refreshInvoices();
  }
  paidAmount(invoiceId: string) {
    return money(
      this.data
        .payments()
        .filter((p) => p.invoiceId === invoiceId && p.status === 'COMPLETED')
        .reduce((s, p) => s + p.amount, 0),
    );
  }
  balance(invoiceId: string) {
    const i = this.data.invoices().find((i) => i.id === invoiceId);
    return i?.status === 'VOID'
      ? 0
      : Math.max(0, money((i?.total || 0) - this.paidAmount(invoiceId)));
  }
  refreshInvoices() {
    this.data.invoices.update((rows) =>
      rows.map((i) => {
        if (i.status === 'VOID' || i.status === 'DRAFT') return i;
        const paid = this.paidAmount(i.id);
        return {
          ...i,
          status:
            paid >= i.total
              ? 'PAID'
              : paid > 0
                ? 'PARTIALLY_PAID'
                : i.dueDate < this.data.now().slice(0, 10)
                  ? 'OVERDUE'
                  : i.dueDate <= new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)
                    ? 'DUE_SOON'
                    : 'SENT',
        };
      }),
    );
  }
  recordPayment(
    invoiceId: string,
    amount: number,
    paymentMethod: string,
    factoringFee = 0,
    referenceNumber = 'Demo payment',
  ): boolean {
    const invoice = this.data.invoices().find((i) => i.id === invoiceId);
    if (
      !invoice ||
      invoice.status === 'VOID' ||
      invoice.status === 'DRAFT' ||
      !Number.isFinite(amount) ||
      !Number.isFinite(factoringFee) ||
      amount <= 0 ||
      amount > this.balance(invoiceId) ||
      factoringFee < 0 ||
      factoringFee > amount
    )
      return false;
    const row: Payment = {
      id: this.data.id('PAY'),
      invoiceId,
      amount: money(amount),
      paymentDate: this.data.now().slice(0, 10),
      paymentMethod,
      factoringFee,
      referenceNumber,
      status: 'COMPLETED',
    };
    if (factoringFee > 0)
      this.costs.addExpense({
        amount: factoringFee,
        categoryId: 'CAT-FACTORING',
        date: row.paymentDate,
        description: 'Factoring fee · ' + invoice.invoiceNumber,
      });
    this.data.payments.update((rows) => [row, ...rows]);
    this.refreshInvoices();
    const paid = this.balance(invoiceId) === 0;
    const loadIds = this.data
      .invoiceLines()
      .filter((l) => l.invoiceId === invoiceId)
      .map((l) => l.loadId);
    if (paid)
      this.data.loads.update((rows) =>
        rows.map((l) => (loadIds.includes(l.id) ? { ...l, status: 'PAID' } : l)),
      );
    return true;
  }
  saveInvoice(
    customerId: string,
    lines: Omit<InvoiceLineItem, 'id' | 'invoiceId'>[],
    adjustments = 0,
    notes = '',
    id?: string,
  ): Invoice {
    if (!this.data.customers().some((c) => c.id === customerId)) throw Error('Choose a customer.');
    if (!lines.length) throw Error('Add at least one invoice line.');
    if (
      lines.some(
        (l) =>
          !Number.isFinite(l.quantity) || l.quantity <= 0 || !Number.isFinite(l.rate) || l.rate < 0,
      ) ||
      !Number.isFinite(adjustments)
    )
      throw Error('Enter positive quantities and valid rates.');
    const loadIds = lines.flatMap((l) => (l.loadId ? [l.loadId] : []));
    if (new Set(loadIds).size !== loadIds.length)
      throw Error('A load can appear only once on an invoice.');
    if (
      loadIds.some((loadId) =>
        this.data
          .invoiceLines()
          .some(
            (l) =>
              l.loadId === loadId &&
              l.invoiceId !== id &&
              this.data.invoices().some((i) => i.id === l.invoiceId && i.status !== 'VOID'),
          ),
      )
    )
      throw Error('A selected load is already invoiced.');
    if (
      loadIds.some(
        (loadId) =>
          !this.data
            .loads()
            .some((l) => l.id === loadId && ['DELIVERED', 'INVOICED', 'PAID'].includes(l.status)),
      )
    )
      throw Error('Deliver each load before invoicing it.');
    const editing = this.data.invoices().find((i) => i.id === id);
    if (id && (!editing || editing.status !== 'DRAFT'))
      throw Error('Only draft invoices can be edited.');
    if (
      lines.some(
        (l) =>
          l.loadId && this.data.loads().find((x) => x.id === l.loadId)?.customerId !== customerId,
      )
    )
      throw Error('All loads must belong to this customer.');
    const subtotal = money(lines.reduce((s, l) => s + l.quantity * l.rate, 0)),
      total = money(subtotal + adjustments);
    if (total < 0 || (id && total < this.paidAmount(id)))
      throw Error('Total cannot be below recorded payments.');
    const previous = this.data.invoices().find((i) => i.id === id);
    const invoiceId = id || this.data.id('INV');
    const row: Invoice = {
      id: invoiceId,
      invoiceNumber: previous?.invoiceNumber || `INV-${1092 + this.data.invoices().length}`,
      companyId: COMPANY_ID,
      customerId,
      invoiceDate: previous?.invoiceDate || this.data.now().slice(0, 10),
      dueDate: previous?.dueDate || '2026-11-16',
      subtotal,
      adjustments,
      total,
      status: previous?.status || 'DRAFT',
      notes,
    };
    this.data.invoices.update((rows) =>
      id ? rows.map((i) => (i.id === id ? row : i)) : [row, ...rows],
    );
    this.data.invoiceLines.update((rows) => [
      ...rows.filter((l) => l.invoiceId !== invoiceId),
      ...lines.map((l) => ({
        ...l,
        id: this.data.id('IL'),
        invoiceId,
        amount: money(l.quantity * l.rate),
      })),
    ]);
    this.refreshInvoices();
    return row;
  }
  setStatus(id: string, status: Invoice['status']) {
    const invoice = this.data.invoices().find((i) => i.id === id);
    if (!invoice) throw Error('Invoice not found.');
    if (status === 'VOID' && this.paidAmount(id) > 0)
      throw Error('An invoice with payments cannot be voided.');
    if (status === 'SENT' && invoice.status !== 'DRAFT')
      throw Error('Only drafts can be marked sent.');
    this.data.invoices.update((rows) => rows.map((i) => (i.id === id ? { ...i, status } : i)));
    const ids = this.data
      .invoiceLines()
      .filter((l) => l.invoiceId === id)
      .map((l) => l.loadId);
    this.data.loads.update((rows) =>
      rows.map((l) =>
        ids.includes(l.id)
          ? {
              ...l,
              status: status === 'VOID' ? 'DELIVERED' : status === 'SENT' ? 'INVOICED' : l.status,
            }
          : l,
      ),
    );
    this.refreshInvoices();
  }
  setDates(id: string, invoiceDate: string, dueDate: string) {
    if (!invoiceDate || !dueDate || dueDate < invoiceDate)
      throw Error('Due date must follow the invoice date.');
    this.data.invoices.update((rows) =>
      rows.map((i) => (i.id === id ? { ...i, invoiceDate, dueDate } : i)),
    );
    this.refreshInvoices();
  }
}
