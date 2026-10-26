import { statusMetadata } from './domain-metadata';

const titleCase = (value: string) =>
  value
    .toLowerCase()
    .replaceAll('_', ' ')
    .replace(/(^|\s)\S/g, (letter) => letter.toUpperCase());

export const labeledOptions = (values: readonly string[]) =>
  values.map((value) => {
    const label = statusMetadata(value).label;
    return {
      value,
      label: label === value && /^[A-Z0-9]+(_[A-Z0-9]+)*$/.test(value) ? titleCase(value) : label,
    };
  });

export const LOAD_STATUSES = [
  'DRAFT',
  'AVAILABLE',
  'DISPATCHED',
  'PICKED_UP',
  'IN_TRANSIT',
  'DELIVERED',
  'INVOICED',
  'PAID',
  'CANCELLED',
] as const;
export const TRIP_STATUSES = [
  'PLANNED',
  'DISPATCHED',
  'IN_PROGRESS',
  'COMPLETED',
  'CANCELLED',
] as const;
export const INVOICE_STATUSES = [
  'DRAFT',
  'SENT',
  'DUE_SOON',
  'OVERDUE',
  'PARTIALLY_PAID',
  'PAID',
  'VOID',
] as const;
export const ASSET_STATUSES = ['AVAILABLE', 'IN_TRANSIT', 'MAINTENANCE', 'OUT_OF_SERVICE'] as const;
export const DRIVER_STATUSES = ['ACTIVE', 'INACTIVE', 'ON_LEAVE'] as const;
export const ENTITY_STATUSES = ['ACTIVE', 'INACTIVE'] as const;
export const SETTLEMENT_STATUSES = ['DRAFT', 'APPROVED', 'PAID', 'VOID'] as const;
export const PER_DIEM_STATUSES = ['SUGGESTED', 'APPROVED', 'REJECTED', 'SETTLED'] as const;
export const DOCUMENT_STATUSES = ['UPLOADED', 'VERIFIED', 'ARCHIVED'] as const;
export const INBOX_STATUSES = [
  'NEW',
  'PROCESSING',
  'NEEDS_REVIEW',
  'PROCESSED',
  'IGNORED',
] as const;
export const EXPENSE_STATUSES = ['RECORDED', 'ARCHIVED'] as const;
export const PAYMENT_STATUSES = ['COMPLETED', 'REVERSED'] as const;

export const EQUIPMENT_TYPES = [
  'DRY_VAN',
  'REEFER',
  'FLATBED',
  'STEP_DECK',
  'POWER_ONLY',
  'LOWBOY_RGN',
  'CONESTOGA',
  'HOTSHOT',
  'BOX_TRUCK',
  'CONTAINER_CHASSIS',
  'TANKER',
  'OTHER',
] as const;
export const CUSTOMER_TYPES = [
  'BROKER',
  'SHIPPER',
  'DIRECT_CUSTOMER',
  'FREIGHT_FORWARDER',
  'OTHER',
] as const;
export const VENDOR_TYPES = [
  'FUEL',
  'MAINTENANCE',
  'PARTS_SUPPLIES',
  'INSURANCE',
  'TOLL',
  'FACTORING',
  'OTHER',
] as const;
export const PAID_BY = ['COMPANY', 'DRIVER', 'OTHER'] as const;
export const PAYMENT_METHODS = [
  'ACH',
  'CHECK',
  'WIRE',
  'CASH',
  'CARD',
  'FACTORING',
  'OTHER',
] as const;
export const ENGAGEMENT_TYPES = ['EMPLOYEE', 'OWNER_OPERATOR', 'CONTRACTOR'] as const;
export const DOCUMENT_TYPES = [
  'RATE_CONFIRMATION',
  'BOL',
  'POD',
  'FUEL_RECEIPT',
  'SCALE_TICKET',
  'LUMPER_RECEIPT',
  'MAINTENANCE_INVOICE',
  'INVOICE',
  'LOAD_OFFER',
  'OTHER',
] as const;
export const FUEL_TYPES = ['DIESEL', 'DEF', 'REEFER_FUEL', 'OTHER'] as const;
export const LOAD_STOP_TYPES = ['PICKUP', 'DELIVERY', 'STOP'] as const;
export const SALARY_PERIODS = ['WEEKLY', 'BIWEEKLY', 'MONTHLY', 'YEARLY'] as const;

const resourceStatuses: Record<string, readonly string[]> = {
  loads: LOAD_STATUSES,
  trips: TRIP_STATUSES,
  trucks: ASSET_STATUSES,
  trailers: ASSET_STATUSES,
  drivers: DRIVER_STATUSES,
  customers: ENTITY_STATUSES,
  vendors: ENTITY_STATUSES,
  invoices: INVOICE_STATUSES,
  settlements: SETTLEMENT_STATUSES,
  'per-diems': PER_DIEM_STATUSES,
  documents: DOCUMENT_STATUSES,
  inbox: INBOX_STATUSES,
  expenses: EXPENSE_STATUSES,
  payments: PAYMENT_STATUSES,
  'maintenance-schedules': ENTITY_STATUSES,
};

const fieldEnums: Record<string, readonly string[]> = {
  equipment: EQUIPMENT_TYPES,
  equipmentRequired: EQUIPMENT_TYPES,
  paidBy: PAID_BY,
  method: PAYMENT_METHODS,
  engagement: ENGAGEMENT_TYPES,
  engagementType: ENGAGEMENT_TYPES,
  fuelType: FUEL_TYPES,
};

const resourceTypes: Record<string, readonly string[]> = {
  customers: CUSTOMER_TYPES,
  vendors: VENDOR_TYPES,
  documents: DOCUMENT_TYPES,
  trailers: EQUIPMENT_TYPES,
};

export function enumFilterOptions(resource: string, field: string) {
  if (field === 'status') return labeledOptions(resourceStatuses[resource] ?? []);
  if (field === 'type') return labeledOptions(resourceTypes[resource] ?? []);
  const values = fieldEnums[field];
  return values ? labeledOptions(values) : undefined;
}
