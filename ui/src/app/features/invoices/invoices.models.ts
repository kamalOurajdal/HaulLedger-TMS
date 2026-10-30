import type { LifecycleRecord } from '../../domain/models/lifecycle';
import type { Customer } from '../customers/customers.models';
import type { Load } from '../loads/loads.models';
import type { PaymentAllocation } from '../payments/payments.models';
export enum InvoiceStatus {
  DRAFT = 'DRAFT',
  SENT = 'SENT',
  DUE_SOON = 'DUE_SOON',
  OVERDUE = 'OVERDUE',
  PARTIALLY_PAID = 'PARTIALLY_PAID',
  PAID = 'PAID',
  VOID = 'VOID',
}

/** JSON record returned by the API. Decimal and date values remain strings. */
export interface Invoice extends LifecycleRecord {
  paidAmount?: string;
  balance?: string;
  id: string;
  companyId: string;
  invoiceNumber: string;
  invoiceDate: string;
  dueDate: string;
  subtotal: string;
  adjustments: string;
  total: string;
  status: InvoiceStatus;
  notes?: string | null;
  deletedAt?: string | null;
  deletedByUserId?: string | null;
  customerId: string;
  customer?: Customer;
  createdAt: string;
  updatedAt: string;
  invoiceLineItem_invoice?: InvoiceLineItem[];
  paymentAllocation_invoice?: PaymentAllocation[];
}

/** JSON record returned by the API. Decimal and date values remain strings. */
export interface InvoiceLineItem {
  id: string;
  companyId: string;
  description: string;
  quantity: string;
  rate: string;
  amount: string;
  invoiceId: string;
  invoice?: Invoice;
  loadId?: string | null;
  load?: Load | null;
  createdAt: string;
  updatedAt: string;
}

/** Request body accepted by the invoices API. */
export interface InvoiceLineInput {
  loadId?: string | null;
  description: string;
  quantity: string;
  rate: string;
}

/** Request body accepted by the invoices API. */
export interface CreateInvoiceInput {
  customerId: string;
  invoiceDate: string;
  dueDate: string;
  adjustments?: string | null;
  notes?: string | null;
  lines: InvoiceLineInput[];
}

/** Request body accepted by the invoices API. */
export interface UpdateInvoiceInput {
  customerId?: string | null;
  invoiceDate?: string | null;
  dueDate?: string | null;
  adjustments?: string | null;
  notes?: string | null;
  lines?: InvoiceLineInput[] | null;
}
