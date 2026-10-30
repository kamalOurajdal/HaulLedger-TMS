import { enumFilterOptions, labeledOptions } from '../../../core/config/domain-options';

export type FilterOperator = 'contains' | 'equals' | 'gt' | 'lt' | 'between' | 'in';
export type FilterValue = string | number | boolean | string[] | null;
export interface AppliedFilter {
  field: string;
  operator: FilterOperator;
  value: FilterValue;
  end?: string | number | null;
}
export interface ResourceFilterValue {
  filters: AppliedFilter[];
  sortBy: string;
  sortOrder: 'asc' | 'desc';
}
export interface FilterOption {
  label: string;
  value: string;
}
export type LookupResource =
  | 'customers'
  | 'vendors'
  | 'drivers'
  | 'trucks'
  | 'trailers'
  | 'trips'
  | 'loads'
  | 'expense-categories'
  | 'settlements'
  | 'invoices';
export interface FilterDefinition {
  key: string;
  label: string;
  type: 'text' | 'number' | 'date' | 'multi-select' | 'entity-select';
  operators: readonly FilterOperator[];
  options?: FilterOption[];
  lookup?: LookupResource;
}
export interface ResourceFilterConfig {
  label: string;
  defaultFilters: readonly AppliedFilter[];
  filters: readonly FilterDefinition[];
  sorts: readonly FilterOption[];
  defaultSort: { sortBy: string; sortOrder: 'asc' | 'desc' };
}
const labels: Record<string, string> = {
  rpm: 'RPM',
  miles: 'Estimated miles',
  pickup: 'Pickup date',
  delivery: 'Delivery date',
  dispatch: 'Assigned trip',
  mcNumber: 'MC number',
  vin: 'VIN',
  date: 'Date',
  totalMiles: 'Actual miles',
  engagement: 'Engagement type',
  title: 'Text',
};
export const fieldLabel = (key: string) =>
  labels[key] ?? key.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());
const lookups: Partial<Record<string, LookupResource>> = {
  customer: 'customers',
  vendor: 'vendors',
  driver: 'drivers',
  truck: 'trucks',
  trailer: 'trailers',
  trip: 'trips',
  dispatch: 'trips',
  category: 'expense-categories',
  settlement: 'settlements',
  invoice: 'invoices',
  load: 'loads',
  currentTruck: 'trucks',
  currentTrip: 'trips',
};
function filter(
  resource: string,
  key: string,
  kind: 'text' | 'number' | 'date' | 'enum',
): FilterDefinition {
  const options =
    resource === 'inbox' && key === 'source'
      ? labeledOptions(['TELEGRAM', 'EMAIL', 'UPLOAD', 'MANUAL'])
      : enumFilterOptions(resource, key);
  const lookup = lookups[key];
  const type = kind === 'enum' ? 'multi-select' : lookup ? 'entity-select' : kind;
  return {
    key,
    label: fieldLabel(key),
    type,
    lookup,
    options: options?.map((o) => ({ ...o })),
    operators:
      type === 'multi-select'
        ? ['in']
        : type === 'entity-select'
          ? ['equals']
          : type === 'number' || type === 'date'
            ? ['between', 'equals', 'gt', 'lt']
            : ['contains', 'equals'],
  };
}
function config(
  resource: string,
  fields: readonly (readonly [string, 'text' | 'number' | 'date' | 'enum'])[],
  sorts: readonly string[],
): ResourceFilterConfig {
  return {
    label: fieldLabel(resource.replaceAll('-', ' ')),
    defaultFilters: ['customers', 'vendors', 'drivers'].includes(resource)
      ? [{ field: 'status', operator: 'in', value: ['ACTIVE'] }]
      : [],
    filters: fields.map(([key, kind]) => filter(resource, key, kind)),
    sorts: ['createdAt', ...sorts].map((value) => ({ value, label: fieldLabel(value) })),
    defaultSort: { sortBy: 'createdAt', sortOrder: 'desc' },
  };
}

// These keys mirror each API read-model's explicit filter and sort allowlists.
export const RESOURCE_FILTERS = {
  customers: config(
    'customers',
    [
      ['name', 'text'],
      ['type', 'enum'],
      ['mcNumber', 'text'],
      ['status', 'enum'],
    ],
    ['name', 'type', 'mcNumber', 'loads', 'revenue', 'outstanding', 'status'],
  ),
  documents: config(
    'documents',
    [
      ['fileName', 'text'],
      ['type', 'enum'],
      ['createdAt', 'date'],
      ['trip', 'text'],
      ['load', 'text'],
      ['status', 'enum'],
    ],
    ['fileName', 'type', 'tripId', 'loadId', 'status'],
  ),
  'expense-categories': config('expense-categories', [], []),
  expenses: config(
    'expenses',
    [
      ['trailer', 'text'],
      ['driver', 'text'],
      ['description', 'text'],
      ['date', 'date'],
      ['category', 'text'],
      ['vendor', 'text'],
      ['trip', 'text'],
      ['truck', 'text'],
      ['amount', 'number'],
      ['paidBy', 'enum'],
      ['status', 'enum'],
    ],
    [
      'description',
      'date',
      'category',
      'vendor',
      'trip',
      'truck',
      'amount',
      'paidBy',
      'status',
      'adjustment',
    ],
  ),
  drivers: config(
    'drivers',
    [
      ['name', 'text'],
      ['status', 'enum'],
      ['engagement', 'enum'],
      ['currentTrip', 'text'],
      ['currentTruck', 'text'],
    ],
    [
      'firstName',
      'name',
      'status',
      'engagement',
      'currentTruck',
      'currentTrip',
      'loadsThisMonth',
      'milesThisMonth',
      'defaultPay',
      'compliance',
    ],
  ),
  trailers: config(
    'trailers',
    [
      ['unitNumber', 'text'],
      ['vin', 'text'],
      ['plate', 'text'],
      ['status', 'enum'],
    ],
    [],
  ),
  trucks: config(
    'trucks',
    [
      ['unitNumber', 'text'],
      ['vin', 'text'],
      ['plate', 'text'],
      ['status', 'enum'],
    ],
    [],
  ),
  fuel: config(
    'fuel',
    [
      ['status', 'enum'],
      ['date', 'date'],
      ['truck', 'text'],
      ['driver', 'text'],
      ['trip', 'text'],
      ['location', 'text'],
      ['vendor', 'text'],
      ['gallons', 'number'],
      ['pricePerGallon', 'number'],
      ['totalAmount', 'number'],
      ['odometer', 'number'],
    ],
    [
      'status',
      'date',
      'truck',
      'driver',
      'trip',
      'location',
      'vendor',
      'gallons',
      'pricePerGallon',
      'totalAmount',
      'odometer',
    ],
  ),
  inbox: config(
    'inbox',
    [
      ['title', 'text'],
      ['status', 'enum'],
      ['source', 'enum'],
    ],
    [],
  ),
  invoices: config(
    'invoices',
    [
      ['invoiceNumber', 'text'],
      ['customer', 'text'],
      ['invoiceDate', 'date'],
      ['dueDate', 'date'],
      ['total', 'number'],
      ['status', 'enum'],
    ],
    ['invoiceNumber', 'customer', 'invoiceDate', 'dueDate', 'total', 'paid', 'balance', 'status'],
  ),
  loads: config(
    'loads',
    [
      ['loadNumber', 'text'],
      ['customer', 'text'],
      ['origin', 'text'],
      ['destination', 'text'],
      ['pickup', 'date'],
      ['delivery', 'date'],
      ['stopCount', 'number'],
      ['rate', 'number'],
      ['rpm', 'number'],
      ['truck', 'text'],
      ['driver', 'text'],
      ['trailer', 'text'],
      ['miles', 'number'],
      ['status', 'enum'],
      ['dispatch', 'text'],
    ],
    [
      'loadNumber',
      'customer',
      'origin',
      'destination',
      'pickup',
      'delivery',
      'stopCount',
      'rate',
      'rpm',
      'miles',
      'status',
      'dispatch',
    ],
  ),
  'maintenance-schedules': config(
    'maintenance-schedules',
    [],
    ['equipment', 'serviceType', 'due', 'status'],
  ),
  maintenance: config(
    'maintenance',
    [
      ['truck', 'text'],
      ['trailer', 'text'],
      ['status', 'enum'],
      ['serviceDate', 'date'],
      ['serviceType', 'text'],
      ['equipment', 'text'],
      ['vendor', 'text'],
      ['odometer', 'number'],
      ['cost', 'number'],
    ],
    ['status', 'serviceDate', 'serviceType', 'equipment', 'vendor', 'odometer', 'cost', 'expense'],
  ),
  payments: config(
    'payments',
    [
      ['referenceNumber', 'text'],
      ['invoice', 'text'],
      ['customer', 'text'],
      ['paymentDate', 'date'],
      ['amount', 'number'],
      ['method', 'enum'],
      ['status', 'enum'],
    ],
    [
      'customer',
      'paymentDate',
      'date',
      'amount',
      'method',
      'referenceNumber',
      'reversedAt',
      'invoices',
      'invoice',
      'status',
    ],
  ),
  'per-diems': config(
    'per-diems',
    [
      ['driver', 'text'],
      ['date', 'date'],
      ['trip', 'text'],
      ['amount', 'number'],
      ['settlement', 'text'],
      ['status', 'enum'],
    ],
    ['date', 'amount', 'status'],
  ),
  settlements: config(
    'settlements',
    [
      ['settlementNumber', 'text'],
      ['driver', 'text'],
      ['periodStart', 'date'],
      ['periodEnd', 'date'],
      ['grossPay', 'number'],
      ['reimbursements', 'number'],
      ['perDiem', 'number'],
      ['deductions', 'number'],
      ['netPay', 'number'],
      ['status', 'enum'],
    ],
    [
      'settlementNumber',
      'driver',
      'period',
      'periodStart',
      'periodEnd',
      'grossPay',
      'reimbursements',
      'perDiem',
      'deductions',
      'netPay',
      'status',
      'paidDate',
    ],
  ),
  trips: config(
    'trips',
    [
      ['tripNumber', 'text'],
      ['startDate', 'date'],
      ['endDate', 'date'],
      ['truck', 'text'],
      ['trailer', 'text'],
      ['driver', 'text'],
      ['loadCount', 'number'],
      ['status', 'enum'],
    ],
    [
      'tripNumber',
      'startDate',
      'endDate',
      'truck',
      'trailer',
      'driver',
      'loadCount',
      'totalMiles',
      'margin',
      'status',
    ],
  ),
  vendors: config(
    'vendors',
    [
      ['name', 'text'],
      ['type', 'enum'],
      ['phone', 'text'],
      ['status', 'enum'],
    ],
    ['name', 'type', 'phone', 'transactions', 'spend', 'status'],
  ),
} satisfies Record<string, ResourceFilterConfig>;
export type ResourceName = keyof typeof RESOURCE_FILTERS;
