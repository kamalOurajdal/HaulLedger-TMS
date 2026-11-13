import {
  AppRessource,
  enumFilterOptions,
  labeledOptions,
} from '../../../core/config/domain-options';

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

export const RESOURCE_FILTERS: Record<AppRessource, ResourceFilterConfig> = {
  [AppRessource.CUSTOMERS]: {
    label: 'Customers',
    defaultFilters: [{ field: 'status', operator: 'in', value: ['ACTIVE'] }],
    filters: [
      { key: 'name', label: 'Name', type: 'text', operators: ['contains', 'equals'] },
      {
        key: 'type',
        label: 'Type',
        type: 'multi-select',
        options: enumFilterOptions('customers', 'type')?.map((o) => ({ ...o })),
        operators: ['in'],
      },
      { key: 'mcNumber', label: 'MC number', type: 'text', operators: ['contains', 'equals'] },
      {
        key: 'status',
        label: 'Status',
        type: 'multi-select',
        options: enumFilterOptions('customers', 'status')?.map((o) => ({ ...o })),
        operators: ['in'],
      },
    ],
    sorts: [
      { value: 'createdAt', label: 'Created At' },
      { value: 'name', label: 'Name' },
      { value: 'type', label: 'Type' },
      { value: 'mcNumber', label: 'MC number' },

      { value: 'status', label: 'Status' },
    ],
    defaultSort: { sortBy: 'createdAt', sortOrder: 'desc' },
  },
  [AppRessource.DOCUMENTS]: {
    label: 'Documents',
    defaultFilters: [],
    filters: [
      { key: 'fileName', label: 'File Name', type: 'text', operators: ['contains', 'equals'] },
      {
        key: 'type',
        label: 'Type',
        type: 'multi-select',
        options: enumFilterOptions('documents', 'type')?.map((o) => ({ ...o })),
        operators: ['in'],
      },
      {
        key: 'createdAt',
        label: 'Created At',
        type: 'date',
        operators: ['between', 'equals', 'gt', 'lt'],
      },
      { key: 'trip', label: 'Trip', type: 'entity-select', lookup: 'trips', operators: ['equals'] },
      { key: 'load', label: 'Load', type: 'entity-select', lookup: 'loads', operators: ['equals'] },
      {
        key: 'status',
        label: 'Status',
        type: 'multi-select',
        options: enumFilterOptions('documents', 'status')?.map((o) => ({ ...o })),
        operators: ['in'],
      },
    ],
    sorts: [
      { value: 'createdAt', label: 'Created At' },
      { value: 'fileName', label: 'File Name' },
      { value: 'type', label: 'Type' },
      { value: 'tripId', label: 'Trip Id' },
      { value: 'loadId', label: 'Load Id' },
      { value: 'status', label: 'Status' },
    ],
    defaultSort: { sortBy: 'createdAt', sortOrder: 'desc' },
  },
  [AppRessource.EXPENCE_CATEGORIES]: {
    label: 'Expense categories',
    defaultFilters: [],
    filters: [],
    sorts: [
      { value: 'createdAt', label: 'Created At' },
      { value: 'sortOrder', label: 'Category order' },
      { value: 'name', label: 'Name' },
    ],
    defaultSort: { sortBy: 'createdAt', sortOrder: 'desc' },
  },
  [AppRessource.EXPENSES]: {
    label: 'Expenses',
    defaultFilters: [],
    filters: [
      {
        key: 'trailer',
        label: 'Trailer',
        type: 'entity-select',
        lookup: 'trailers',
        operators: ['equals'],
      },
      {
        key: 'driver',
        label: 'Driver',
        type: 'entity-select',
        lookup: 'drivers',
        operators: ['equals'],
      },
      { key: 'description', label: 'Description', type: 'text', operators: ['contains', 'equals'] },
      { key: 'date', label: 'Date', type: 'date', operators: ['between', 'equals', 'gt', 'lt'] },
      {
        key: 'category',
        label: 'Category',
        type: 'entity-select',
        lookup: 'expense-categories',
        operators: ['equals'],
      },
      {
        key: 'vendor',
        label: 'Vendor',
        type: 'entity-select',
        lookup: 'vendors',
        operators: ['equals'],
      },
      { key: 'trip', label: 'Trip', type: 'entity-select', lookup: 'trips', operators: ['equals'] },
      {
        key: 'truck',
        label: 'Truck',
        type: 'entity-select',
        lookup: 'trucks',
        operators: ['equals'],
      },
      {
        key: 'amount',
        label: 'Amount',
        type: 'number',
        operators: ['between', 'equals', 'gt', 'lt'],
      },
      {
        key: 'paidBy',
        label: 'Paid By',
        type: 'multi-select',
        options: enumFilterOptions(AppRessource.EXPENSES, 'paidBy'),
        operators: ['in'],
      },
    ],
    sorts: [
      { value: 'createdAt', label: 'Created At' },
      { value: 'description', label: 'Description' },
      { value: 'date', label: 'Date' },
      { value: 'category', label: 'Category' },
      { value: 'vendor', label: 'Vendor' },
      { value: 'trip', label: 'Trip' },
      { value: 'truck', label: 'Truck' },
      { value: 'amount', label: 'Amount' },
      { value: 'paidBy', label: 'Paid By' },
    ],
    defaultSort: { sortBy: 'createdAt', sortOrder: 'desc' },
  },
  [AppRessource.DRIVERS]: {
    label: 'Drivers',
    defaultFilters: [{ field: 'status', operator: 'in', value: ['ACTIVE'] }],
    filters: [
      { key: 'name', label: 'Name', type: 'text', operators: ['contains', 'equals'] },
      {
        key: 'status',
        label: 'Status',
        type: 'multi-select',
        options: enumFilterOptions('drivers', 'status')?.map((o) => ({ ...o })),
        operators: ['in'],
      },
      {
        key: 'engagement',
        label: 'Engagement type',
        type: 'multi-select',
        options: enumFilterOptions('drivers', 'engagement')?.map((o) => ({ ...o })),
        operators: ['in'],
      },
      {
        key: 'currentTrip',
        label: 'Current Trip',
        type: 'entity-select',
        lookup: 'trips',
        operators: ['equals'],
      },
      {
        key: 'currentTruck',
        label: 'Current Truck',
        type: 'entity-select',
        lookup: 'trucks',
        operators: ['equals'],
      },
    ],
    sorts: [
      { value: 'createdAt', label: 'Created At' },
      { value: 'firstName', label: 'First Name' },
      { value: 'name', label: 'Name' },
      { value: 'status', label: 'Status' },
      { value: 'engagement', label: 'Engagement type' },

      { value: 'defaultPay', label: 'Default Pay' },
    ],
    defaultSort: { sortBy: 'createdAt', sortOrder: 'desc' },
  },
  [AppRessource.TRAILERS]: {
    label: 'Trailers',
    defaultFilters: [],
    filters: [
      { key: 'unitNumber', label: 'Unit Number', type: 'text', operators: ['contains', 'equals'] },
      { key: 'vin', label: 'VIN', type: 'text', operators: ['contains', 'equals'] },
      { key: 'plate', label: 'Plate', type: 'text', operators: ['contains', 'equals'] },
      {
        key: 'status',
        label: 'Status',
        type: 'multi-select',
        options: enumFilterOptions('trailers', 'status')?.map((o) => ({ ...o })),
        operators: ['in'],
      },
    ],
    sorts: [{ value: 'createdAt', label: 'Created At' }],
    defaultSort: { sortBy: 'createdAt', sortOrder: 'desc' },
  },
  [AppRessource.TRUCKS]: {
    label: 'Trucks',
    defaultFilters: [],
    filters: [
      { key: 'unitNumber', label: 'Unit Number', type: 'text', operators: ['contains', 'equals'] },
      { key: 'vin', label: 'VIN', type: 'text', operators: ['contains', 'equals'] },
      { key: 'plate', label: 'Plate', type: 'text', operators: ['contains', 'equals'] },
      {
        key: 'status',
        label: 'Status',
        type: 'multi-select',
        options: enumFilterOptions('trucks', 'status')?.map((o) => ({ ...o })),
        operators: ['in'],
      },
    ],
    sorts: [{ value: 'createdAt', label: 'Created At' }],
    defaultSort: { sortBy: 'createdAt', sortOrder: 'desc' },
  },
  [AppRessource.FUEL]: {
    label: 'Fuel',
    defaultFilters: [],
    filters: [
      { key: 'date', label: 'Date', type: 'date', operators: ['between', 'equals', 'gt', 'lt'] },
      {
        key: 'truck',
        label: 'Truck',
        type: 'entity-select',
        lookup: 'trucks',
        operators: ['equals'],
      },
      {
        key: 'driver',
        label: 'Driver',
        type: 'entity-select',
        lookup: 'drivers',
        operators: ['equals'],
      },
      { key: 'trip', label: 'Trip', type: 'entity-select', lookup: 'trips', operators: ['equals'] },
      { key: 'location', label: 'Location', type: 'text', operators: ['contains', 'equals'] },
      {
        key: 'vendor',
        label: 'Vendor',
        type: 'entity-select',
        lookup: 'vendors',
        operators: ['equals'],
      },
      {
        key: 'gallons',
        label: 'Gallons',
        type: 'number',
        operators: ['between', 'equals', 'gt', 'lt'],
      },
      {
        key: 'pricePerGallon',
        label: 'Price Per Gallon',
        type: 'number',
        operators: ['between', 'equals', 'gt', 'lt'],
      },
      {
        key: 'totalAmount',
        label: 'Total Amount',
        type: 'number',
        operators: ['between', 'equals', 'gt', 'lt'],
      },
      {
        key: 'odometer',
        label: 'Odometer',
        type: 'number',
        operators: ['between', 'equals', 'gt', 'lt'],
      },
    ],
    sorts: [
      { value: 'createdAt', label: 'Created At' },

      { value: 'date', label: 'Date' },
      { value: 'truck', label: 'Truck' },
      { value: 'driver', label: 'Driver' },
      { value: 'trip', label: 'Trip' },
      { value: 'location', label: 'Location' },
      { value: 'vendor', label: 'Vendor' },
      { value: 'gallons', label: 'Gallons' },
      { value: 'pricePerGallon', label: 'Price Per Gallon' },
      { value: 'totalAmount', label: 'Total Amount' },
      { value: 'odometer', label: 'Odometer' },
    ],
    defaultSort: { sortBy: 'createdAt', sortOrder: 'desc' },
  },
  [AppRessource.INBOX]: {
    label: 'Inbox',
    defaultFilters: [],
    filters: [
      { key: 'title', label: 'Text', type: 'text', operators: ['contains', 'equals'] },
      {
        key: 'status',
        label: 'Status',
        type: 'multi-select',
        options: enumFilterOptions('inbox', 'status')?.map((o) => ({ ...o })),
        operators: ['in'],
      },
      {
        key: 'source',
        label: 'Source',
        type: 'multi-select',
        options: labeledOptions(['TELEGRAM', 'EMAIL', 'UPLOAD', 'MANUAL'])?.map((o) => ({ ...o })),
        operators: ['in'],
      },
    ],
    sorts: [{ value: 'createdAt', label: 'Created At' }],
    defaultSort: { sortBy: 'createdAt', sortOrder: 'desc' },
  },
  [AppRessource.INVOICES]: {
    label: 'Invoices',
    defaultFilters: [],
    filters: [
      {
        key: 'invoiceNumber',
        label: 'Invoice Number',
        type: 'text',
        operators: ['contains', 'equals'],
      },
      {
        key: 'customer',
        label: 'Customer',
        type: 'entity-select',
        lookup: 'customers',
        operators: ['equals'],
      },
      {
        key: 'invoiceDate',
        label: 'Invoice Date',
        type: 'date',
        operators: ['between', 'equals', 'gt', 'lt'],
      },
      {
        key: 'dueDate',
        label: 'Due Date',
        type: 'date',
        operators: ['between', 'equals', 'gt', 'lt'],
      },
      {
        key: 'total',
        label: 'Total',
        type: 'number',
        operators: ['between', 'equals', 'gt', 'lt'],
      },
      {
        key: 'status',
        label: 'Status',
        type: 'multi-select',
        options: enumFilterOptions('invoices', 'status')?.map((o) => ({ ...o })),
        operators: ['in'],
      },
    ],
    sorts: [
      { value: 'createdAt', label: 'Created At' },
      { value: 'invoiceNumber', label: 'Invoice Number' },
      { value: 'customer', label: 'Customer' },
      { value: 'invoiceDate', label: 'Invoice Date' },
      { value: 'dueDate', label: 'Due Date' },
      { value: 'total', label: 'Total' },
    ],
    defaultSort: { sortBy: 'createdAt', sortOrder: 'desc' },
  },
  [AppRessource.LOADS]: {
    label: 'Loads',
    defaultFilters: [],
    filters: [
      { key: 'loadNumber', label: 'Load Number', type: 'text', operators: ['contains', 'equals'] },
      {
        key: 'customer',
        label: 'Customer',
        type: 'entity-select',
        lookup: 'customers',
        operators: ['equals'],
      },
      { key: 'origin', label: 'Origin', type: 'text', operators: ['contains', 'equals'] },
      { key: 'destination', label: 'Destination', type: 'text', operators: ['contains', 'equals'] },
      {
        key: 'pickup',
        label: 'Pickup date',
        type: 'date',
        operators: ['between', 'equals', 'gt', 'lt'],
      },
      {
        key: 'delivery',
        label: 'Delivery date',
        type: 'date',
        operators: ['between', 'equals', 'gt', 'lt'],
      },

      { key: 'rate', label: 'Rate', type: 'number', operators: ['between', 'equals', 'gt', 'lt'] },
      { key: 'rpm', label: 'RPM', type: 'number', operators: ['between', 'equals', 'gt', 'lt'] },
      {
        key: 'truck',
        label: 'Truck',
        type: 'entity-select',
        lookup: 'trucks',
        operators: ['equals'],
      },
      {
        key: 'driver',
        label: 'Driver',
        type: 'entity-select',
        lookup: 'drivers',
        operators: ['equals'],
      },
      {
        key: 'trailer',
        label: 'Trailer',
        type: 'entity-select',
        lookup: 'trailers',
        operators: ['equals'],
      },
      {
        key: 'miles',
        label: 'Estimated miles',
        type: 'number',
        operators: ['between', 'equals', 'gt', 'lt'],
      },
      {
        key: 'status',
        label: 'Status',
        type: 'multi-select',
        options: enumFilterOptions('loads', 'status')?.map((o) => ({ ...o })),
        operators: ['in'],
      },
      {
        key: 'dispatch',
        label: 'Assigned trip',
        type: 'entity-select',
        lookup: 'trips',
        operators: ['equals'],
      },
    ],
    sorts: [
      { value: 'createdAt', label: 'Created At' },
      { value: 'loadNumber', label: 'Load Number' },
      { value: 'customer', label: 'Customer' },

      { value: 'rate', label: 'Rate' },
      { value: 'rpm', label: 'RPM' },
      { value: 'miles', label: 'Estimated miles' },
      { value: 'status', label: 'Status' },
    ],
    defaultSort: { sortBy: 'createdAt', sortOrder: 'desc' },
  },
  [AppRessource.MAINTENANCE_SCHEDULES]: {
    label: 'Maintenance schedules',
    defaultFilters: [],
    filters: [],
    sorts: [
      { value: 'createdAt', label: 'Created At' },

      { value: 'serviceType', label: 'Service Type' },

      { value: 'status', label: 'Status' },
    ],
    defaultSort: { sortBy: 'createdAt', sortOrder: 'desc' },
  },
  [AppRessource.MAINTENANCE]: {
    label: 'Maintenance',
    defaultFilters: [],
    filters: [
      {
        key: 'truck',
        label: 'Truck',
        type: 'entity-select',
        lookup: 'trucks',
        operators: ['equals'],
      },
      {
        key: 'trailer',
        label: 'Trailer',
        type: 'entity-select',
        lookup: 'trailers',
        operators: ['equals'],
      },

      {
        key: 'serviceDate',
        label: 'Service Date',
        type: 'date',
        operators: ['between', 'equals', 'gt', 'lt'],
      },
      {
        key: 'serviceType',
        label: 'Service Type',
        type: 'text',
        operators: ['contains', 'equals'],
      },
      { key: 'equipment', label: 'Equipment', type: 'text', operators: ['contains', 'equals'] },
      {
        key: 'vendor',
        label: 'Vendor',
        type: 'entity-select',
        lookup: 'vendors',
        operators: ['equals'],
      },
      {
        key: 'odometer',
        label: 'Odometer',
        type: 'number',
        operators: ['between', 'equals', 'gt', 'lt'],
      },
    ],
    sorts: [
      { value: 'createdAt', label: 'Created At' },

      { value: 'serviceDate', label: 'Service Date' },
      { value: 'serviceType', label: 'Service Type' },

      { value: 'vendor', label: 'Vendor' },
      { value: 'odometer', label: 'Odometer' },
    ],
    defaultSort: { sortBy: 'createdAt', sortOrder: 'desc' },
  },
  [AppRessource.PAYMENTS]: {
    label: 'Payments',
    defaultFilters: [],
    filters: [
      {
        key: 'referenceNumber',
        label: 'Reference Number',
        type: 'text',
        operators: ['contains', 'equals'],
      },
      {
        key: 'invoice',
        label: 'Invoice',
        type: 'entity-select',
        lookup: 'invoices',
        operators: ['equals'],
      },
      {
        key: 'customer',
        label: 'Customer',
        type: 'entity-select',
        lookup: 'customers',
        operators: ['equals'],
      },
      {
        key: 'paymentDate',
        label: 'Payment Date',
        type: 'date',
        operators: ['between', 'equals', 'gt', 'lt'],
      },
      {
        key: 'amount',
        label: 'Amount',
        type: 'number',
        operators: ['between', 'equals', 'gt', 'lt'],
      },
      {
        key: 'method',
        label: 'Method',
        type: 'multi-select',
        options: enumFilterOptions('payments', 'method')?.map((o) => ({ ...o })),
        operators: ['in'],
      },
    ],
    sorts: [
      { value: 'createdAt', label: 'Created At' },
      { value: 'customer', label: 'Customer' },
      { value: 'paymentDate', label: 'Payment Date' },
      { value: 'date', label: 'Date' },
      { value: 'amount', label: 'Amount' },
      { value: 'method', label: 'Method' },
      { value: 'referenceNumber', label: 'Reference Number' },
      { value: 'invoice', label: 'Invoice' },
    ],
    defaultSort: { sortBy: 'createdAt', sortOrder: 'desc' },
  },
  [AppRessource.PER_DIEMS]: {
    label: 'Per diems',
    defaultFilters: [],
    filters: [
      {
        key: 'driver',
        label: 'Driver',
        type: 'entity-select',
        lookup: 'drivers',
        operators: ['equals'],
      },
      { key: 'date', label: 'Date', type: 'date', operators: ['between', 'equals', 'gt', 'lt'] },
      { key: 'trip', label: 'Trip', type: 'entity-select', lookup: 'trips', operators: ['equals'] },
      {
        key: 'amount',
        label: 'Amount',
        type: 'number',
        operators: ['between', 'equals', 'gt', 'lt'],
      },
      {
        key: 'settlement',
        label: 'Settlement',
        type: 'entity-select',
        lookup: 'settlements',
        operators: ['equals'],
      },
      {
        key: 'status',
        label: 'Status',
        type: 'multi-select',
        options: enumFilterOptions('per-diems', 'status')?.map((o) => ({ ...o })),
        operators: ['in'],
      },
    ],
    sorts: [
      { value: 'createdAt', label: 'Created At' },
      { value: 'date', label: 'Date' },
      { value: 'amount', label: 'Amount' },
      { value: 'status', label: 'Status' },
    ],
    defaultSort: { sortBy: 'createdAt', sortOrder: 'desc' },
  },
  [AppRessource.SETTLEMENTS]: {
    label: 'Settlements',
    defaultFilters: [],
    filters: [
      {
        key: 'settlementNumber',
        label: 'Settlement Number',
        type: 'text',
        operators: ['contains', 'equals'],
      },
      {
        key: 'driver',
        label: 'Driver',
        type: 'entity-select',
        lookup: 'drivers',
        operators: ['equals'],
      },
      {
        key: 'periodStart',
        label: 'Period Start',
        type: 'date',
        operators: ['between', 'equals', 'gt', 'lt'],
      },
      {
        key: 'periodEnd',
        label: 'Period End',
        type: 'date',
        operators: ['between', 'equals', 'gt', 'lt'],
      },
      {
        key: 'grossPay',
        label: 'Gross Pay',
        type: 'number',
        operators: ['between', 'equals', 'gt', 'lt'],
      },
      {
        key: 'reimbursements',
        label: 'Reimbursements',
        type: 'number',
        operators: ['between', 'equals', 'gt', 'lt'],
      },
      {
        key: 'perDiem',
        label: 'Per Diem',
        type: 'number',
        operators: ['between', 'equals', 'gt', 'lt'],
      },
      {
        key: 'deductions',
        label: 'Deductions',
        type: 'number',
        operators: ['between', 'equals', 'gt', 'lt'],
      },
      {
        key: 'netPay',
        label: 'Net Pay',
        type: 'number',
        operators: ['between', 'equals', 'gt', 'lt'],
      },
      {
        key: 'status',
        label: 'Status',
        type: 'multi-select',
        options: enumFilterOptions('settlements', 'status')?.map((o) => ({ ...o })),
        operators: ['in'],
      },
    ],
    sorts: [
      { value: 'createdAt', label: 'Created At' },
      { value: 'settlementNumber', label: 'Settlement Number' },
      { value: 'driver', label: 'Driver' },
      { value: 'period', label: 'Period' },
      { value: 'periodStart', label: 'Period Start' },
      { value: 'periodEnd', label: 'Period End' },
      { value: 'grossPay', label: 'Gross Pay' },
      { value: 'reimbursements', label: 'Reimbursements' },
      { value: 'perDiem', label: 'Per Diem' },
      { value: 'deductions', label: 'Deductions' },
      { value: 'netPay', label: 'Net Pay' },
      { value: 'status', label: 'Status' },
      { value: 'paidDate', label: 'Paid Date' },
    ],
    defaultSort: { sortBy: 'createdAt', sortOrder: 'desc' },
  },
  [AppRessource.TRIPS]: {
    label: 'Trips',
    defaultFilters: [],
    filters: [
      { key: 'tripNumber', label: 'Trip Number', type: 'text', operators: ['contains', 'equals'] },
      {
        key: 'startDate',
        label: 'Start Date',
        type: 'date',
        operators: ['between', 'equals', 'gt', 'lt'],
      },
      {
        key: 'endDate',
        label: 'End Date',
        type: 'date',
        operators: ['between', 'equals', 'gt', 'lt'],
      },
      {
        key: 'truck',
        label: 'Truck',
        type: 'entity-select',
        lookup: 'trucks',
        operators: ['equals'],
      },
      {
        key: 'trailer',
        label: 'Trailer',
        type: 'entity-select',
        lookup: 'trailers',
        operators: ['equals'],
      },
      {
        key: 'driver',
        label: 'Driver',
        type: 'entity-select',
        lookup: 'drivers',
        operators: ['equals'],
      },

      {
        key: 'status',
        label: 'Status',
        type: 'multi-select',
        options: enumFilterOptions('trips', 'status')?.map((o) => ({ ...o })),
        operators: ['in'],
      },
    ],
    sorts: [
      { value: 'createdAt', label: 'Created At' },
      { value: 'tripNumber', label: 'Trip Number' },
      { value: 'startDate', label: 'Start Date' },
      { value: 'endDate', label: 'End Date' },
      { value: 'truck', label: 'Truck' },
      { value: 'trailer', label: 'Trailer' },
      { value: 'driver', label: 'Driver' },

      { value: 'status', label: 'Status' },
    ],
    defaultSort: { sortBy: 'createdAt', sortOrder: 'desc' },
  },
  [AppRessource.VENDORS]: {
    label: 'Vendors',
    defaultFilters: [{ field: 'status', operator: 'in', value: ['ACTIVE'] }],
    filters: [
      { key: 'name', label: 'Name', type: 'text', operators: ['contains', 'equals'] },
      {
        key: 'type',
        label: 'Type',
        type: 'multi-select',
        options: enumFilterOptions('vendors', 'type')?.map((o) => ({ ...o })),
        operators: ['in'],
      },
      { key: 'phone', label: 'Phone', type: 'text', operators: ['contains', 'equals'] },
      {
        key: 'status',
        label: 'Status',
        type: 'multi-select',
        options: enumFilterOptions('vendors', 'status')?.map((o) => ({ ...o })),
        operators: ['in'],
      },
    ],
    sorts: [
      { value: 'createdAt', label: 'Created At' },
      { value: 'name', label: 'Name' },
      { value: 'type', label: 'Type' },
      { value: 'phone', label: 'Phone' },

      { value: 'status', label: 'Status' },
    ],
    defaultSort: { sortBy: 'createdAt', sortOrder: 'desc' },
  },
};
