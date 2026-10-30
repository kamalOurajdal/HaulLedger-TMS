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
  deletedAt?: string | null;
  deletedByUserId?: string | null;
  customerId: string;
  customer?: Customer;
  createdAt: string;
  updatedAt: string;
  paymentAllocation_payment?: PaymentAllocation[];
}

/** JSON record returned by the API. Decimal and date values remain strings. */
export interface PaymentAllocation {
  id: string;
  companyId: string;
  amount: string;
  paymentId: string;
  payment?: Payment;
  invoiceId: string;
  invoice?: Invoice;
  createdAt: string;
  updatedAt: string;
}

/** Request body accepted by the payments API. */
export interface PaymentAllocationInput {
  invoiceId: string;
  amount: string;
}

/** Request body accepted by the payments API. */
export interface CreatePaymentInput {
  customerId: string;
  paymentDate: string;
  amount: string;
  method?: ('ACH' | 'CHECK' | 'WIRE' | 'CASH' | 'CARD' | 'FACTORING' | 'OTHER') | null;
  referenceNumber?: string | null;
  allocations: PaymentAllocationInput[];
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
