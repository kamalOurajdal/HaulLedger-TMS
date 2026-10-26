import type { Invoice } from '../invoices/invoices.models';
import type { Load } from '../loads/loads.models';
import type { Payment } from '../payments/payments.models';
export const CustomerType = {
  BROKER: 'BROKER',
  SHIPPER: 'SHIPPER',
  FREIGHT_FORWARDER: 'FREIGHT_FORWARDER',
  DIRECT_CUSTOMER: 'DIRECT_CUSTOMER',
  OTHER: 'OTHER',
} as const;

export type CustomerType = (typeof CustomerType)[keyof typeof CustomerType];

export const CustomerStatus = {
  ACTIVE: 'ACTIVE',
  INACTIVE: 'INACTIVE',
  PENDING: 'PENDING',
  ACTIVE_LABEL: 'Active',
  ON_HOLD: 'On Hold',
} as const;

export type CustomerStatus = (typeof CustomerStatus)[keyof typeof CustomerStatus];

/** JSON record returned by the API. Decimal and date values remain strings. */
export interface Customer {
  id: string;
  companyId: string;
  name: string;
  type: 'BROKER' | 'SHIPPER' | 'DIRECT_CUSTOMER' | 'FREIGHT_FORWARDER' | 'OTHER';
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
  status: 'ACTIVE' | 'INACTIVE';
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
  type?: ('BROKER' | 'SHIPPER' | 'DIRECT_CUSTOMER' | 'FREIGHT_FORWARDER' | 'OTHER') | null;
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
  status?: ('ACTIVE' | 'INACTIVE') | null;
  notes?: string | null;
}

/** Request body accepted by the customers API. */
export interface UpdateCustomerInput {
  name?: string | null;
  type?: ('BROKER' | 'SHIPPER' | 'DIRECT_CUSTOMER' | 'FREIGHT_FORWARDER' | 'OTHER') | null;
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
  status?: ('ACTIVE' | 'INACTIVE') | null;
  notes?: string | null;
}
