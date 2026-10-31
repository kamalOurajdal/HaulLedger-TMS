import type { LifecycleRecord } from '../../domain/models/lifecycle';
import type { Invoice } from '../invoices/invoices.models';
import type { Load } from '../loads/loads.models';
import type { Payment } from '../payments/payments.models';
export enum CustomerType {
  BROKER = 'BROKER',
  SHIPPER = 'SHIPPER',
  FREIGHT_FORWARDER = 'FREIGHT_FORWARDER',
  DIRECT_CUSTOMER = 'DIRECT_CUSTOMER',
  OTHER = 'OTHER',
}

export enum CustomerStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
}

/** JSON record returned by the API. Decimal and date values remain strings. */
export interface Customer extends LifecycleRecord {
  financials?: Record<string, any>;
  id: string;
  companyId: string;
  name: string;
  type: CustomerType;
  mcNumber?: string | null;
  dotNumber?: string | null;
  contactName?: string | null;
  phone?: string | null;
  email?: string | null;
  billingEmail?: string | null;
  city?: string | null;
  state?: string | null;
  zip?: string | null;
  billingAddress?: string | null;
  paymentTermsDays: number;
  creditLimit?: string | null;
  status: CustomerStatus;
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
  load_customer?: Load[];
  invoice_customer?: Invoice[];
  payment_customer?: Payment[];
}

/** Request body accepted by the customers API. */
export interface CreateCustomerInput {
  name: string;
  type?: CustomerType | null;
  mcNumber?: string | null;
  dotNumber?: string | null;
  contactName?: string | null;
  phone?: string | null;
  email?: string | null;
  billingEmail?: string | null;
  city?: string | null;
  state?: string | null;
  zip?: string | null;
  billingAddress?: string | null;
  paymentTermsDays?: number | null;
  creditLimit?: string | null;
  status?: CustomerStatus | null;
  notes?: string | null;
}

/** Request body accepted by the customers API. */
export interface UpdateCustomerInput {
  name?: string | null;
  type?: CustomerType | null;
  mcNumber?: string | null;
  dotNumber?: string | null;
  contactName?: string | null;
  phone?: string | null;
  email?: string | null;
  billingEmail?: string | null;
  city?: string | null;
  state?: string | null;
  zip?: string | null;
  billingAddress?: string | null;
  paymentTermsDays?: number | null;
  creditLimit?: string | null;
  status?: CustomerStatus | null;
  notes?: string | null;
}
