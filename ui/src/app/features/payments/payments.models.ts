import type { LifecycleRecord } from '../../domain/models/lifecycle';
import type { Customer } from '../customers/customers.models';
import type { Invoice } from '../invoices/invoices.models';
/** JSON record returned by the API. Decimal and date values remain strings. */
export interface Payment extends LifecycleRecord {
  id: string;
  companyId: string;
  paymentDate: string;
  amount: string;
  method: 'ACH' | 'CHECK' | 'WIRE' | 'CASH' | 'CARD' | 'FACTORING' | 'OTHER';
  referenceNumber?: string | null;
  customerId: string;
  customer?: Customer;
  createdAt: string;
  updatedAt: string;
  invoiceId: string;
  invoice?: Invoice;
}

/** Request body accepted by the payments API. */
export interface CreatePaymentInput {
  invoiceId: string;
  paymentDate: string;
  amount: string;
  method?: ('ACH' | 'CHECK' | 'WIRE' | 'CASH' | 'CARD' | 'FACTORING' | 'OTHER') | null;
  referenceNumber?: string | null;
}

/** Request body accepted by the payments API. */
export interface InvoicePaymentInput {
  paymentDate: string;
  amount: string;
  method?: ('ACH' | 'CHECK' | 'WIRE' | 'CASH' | 'CARD' | 'FACTORING' | 'OTHER') | null;
  referenceNumber?: string | null;
}

/** Request body accepted by the payments API. */
export interface UpdatePaymentInput {
  paymentDate?: string | null;
  method?: ('ACH' | 'CHECK' | 'WIRE' | 'CASH' | 'CARD' | 'FACTORING' | 'OTHER') | null;
  referenceNumber?: string | null;
}
