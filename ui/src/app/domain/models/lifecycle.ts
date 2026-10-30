export interface LifecycleReason {
  code: string;
  message: string;
  href?: string;
}
export interface LifecycleEligibility {
  allowed: boolean;
  reasons: LifecycleReason[];
}
export type LifecycleAction =
  | 'delete'
  | 'cancel'
  | 'deactivate'
  | 'activate'
  | 'void'
  | 'reverse'
  | 'archive'
  | 'dismiss'
  | 'remove-adjustment';
export type LifecycleResource =
  | 'loads'
  | 'trips'
  | 'trucks'
  | 'trailers'
  | 'drivers'
  | 'customers'
  | 'vendors'
  | 'invoices'
  | 'payments'
  | 'expenses'
  | 'fuel'
  | 'maintenance'
  | 'settlements'
  | 'per-diems'
  | 'documents'
  | 'inbox'
  | 'expense-categories';
export interface LifecycleRecord {
  id: string;
  lifecycle?: Partial<Record<LifecycleAction, LifecycleEligibility>>;
  status?: string;
  startedAt?: string | null;
  startDate?: string | null;
  startOdometer?: string | number | null;
  voidedAt?: string | null;
  voidReason?: string | null;
  reversedAt?: string | null;
  reversalReason?: string | null;
  cancelledAt?: string | null;
  cancellationReason?: string | null;
  deletedAt?: string | null;
  _count?: Record<string, number>;
  tripLoad_trip?: { status: string }[];
}
export interface LifecycleInput {
  reason?: string;
  endDate?: string;
  endOdometer?: string;
}
export const lifecycleResources: Record<
  LifecycleResource,
  { label: string; area: 'dispatch' | 'accounting' | 'documents' }
> = {
  loads: { label: 'Load', area: 'dispatch' },
  trips: { label: 'Trip', area: 'dispatch' },
  trucks: { label: 'Truck', area: 'dispatch' },
  trailers: { label: 'Trailer', area: 'dispatch' },
  drivers: { label: 'Driver', area: 'dispatch' },
  customers: { label: 'Customer', area: 'dispatch' },
  vendors: { label: 'Vendor', area: 'accounting' },
  invoices: { label: 'Invoice', area: 'accounting' },
  payments: { label: 'Payment', area: 'accounting' },
  expenses: { label: 'Expense', area: 'accounting' },
  fuel: { label: 'Fuel Purchase', area: 'accounting' },
  maintenance: { label: 'Maintenance Record', area: 'accounting' },
  settlements: { label: 'Settlement', area: 'accounting' },
  'per-diems': { label: 'Per Diem', area: 'accounting' },
  documents: { label: 'Document', area: 'documents' },
  inbox: { label: 'Inbox Item', area: 'documents' },
  'expense-categories': { label: 'Category', area: 'accounting' },
};
export function lifecycleResource(value: string): LifecycleResource | undefined {
  return Object.hasOwn(lifecycleResources, value) ? (value as LifecycleResource) : undefined;
}
export const lifecycleLabels: Record<LifecycleAction, string> = {
  delete: 'Delete',
  cancel: 'Cancel',
  deactivate: 'Deactivate',
  activate: 'Reactivate',
  void: 'Void',
  reverse: 'Reverse',
  archive: 'Archive',
  dismiss: 'Dismiss',
  'remove-adjustment': 'Remove driver adjustment',
};
export const lifecycleProgress: Record<LifecycleAction, string> = {
  delete: 'Deleting…',
  cancel: 'Cancelling…',
  deactivate: 'Deactivating…',
  activate: 'Reactivating…',
  void: 'Voiding…',
  reverse: 'Reversing…',
  archive: 'Archiving…',
  dismiss: 'Dismissing…',
  'remove-adjustment': 'Removing adjustment…',
};
