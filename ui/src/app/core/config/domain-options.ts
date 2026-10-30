import { CustomerType } from '../../features/customers/customers.models';
import { LoadStatus } from '../../features/loads/loads.models';
import { EquipmentType } from '../../features/trailers/trailers.models';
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
  { value: LoadStatus.DRAFT, label: 'Draft' },
  { value: LoadStatus.AVAILABLE, label: 'Available' },
  { value: LoadStatus.DISPATCHED, label: 'Dispatched' },
  { value: LoadStatus.PICKED_UP, label: 'Picked up' },
  { value: LoadStatus.IN_TRANSIT, label: 'In transit' },
  { value: LoadStatus.DELIVERED, label: 'Delivered' },
  { value: LoadStatus.INVOICED, label: 'Invoiced' },
  { value: LoadStatus.PAID, label: 'Paid' },
  { value: LoadStatus.CANCELLED, label: 'Cancelled' },
] as const;
export const TRIP_STATUSES = [
  { value: 'PLANNED', label: 'Planned' },
  { value: 'DISPATCHED', label: 'Dispatched' },
  { value: 'IN_PROGRESS', label: 'In progress' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'CANCELLED', label: 'Cancelled' },
] as const;
export const INVOICE_STATUSES = [
  { value: 'DRAFT', label: 'Draft' },
  { value: 'SENT', label: 'Sent' },
  { value: 'DUE_SOON', label: 'Due soon' },
  { value: 'OVERDUE', label: 'Overdue' },
  { value: 'PARTIALLY_PAID', label: 'Partially paid' },
  { value: 'PAID', label: 'Paid' },
  { value: 'VOID', label: 'Void' },
] as const;
export const ASSET_STATUSES = [
  { value: 'AVAILABLE', label: 'Available' },
  { value: 'IN_TRANSIT', label: 'In transit' },
  { value: 'MAINTENANCE', label: 'Maintenance' },
  { value: 'OUT_OF_SERVICE', label: 'Out of service' },
] as const;
export const DRIVER_STATUSES = [
  { value: 'ACTIVE', label: 'Active' },
  { value: 'INACTIVE', label: 'Inactive' },
  { value: 'ON_LEAVE', label: 'On leave' },
] as const;
export const ENTITY_STATUSES = [
  { value: 'ACTIVE', label: 'Active' },
  { value: 'INACTIVE', label: 'Inactive' },
] as const;
export const SETTLEMENT_STATUSES = [
  { value: 'DRAFT', label: 'Draft' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'PAID', label: 'Paid' },
  { value: 'VOID', label: 'Void' },
] as const;
export const PER_DIEM_STATUSES = [
  { value: 'SUGGESTED', label: 'Suggested' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'SETTLED', label: 'Settled' },
] as const;
export const DOCUMENT_STATUSES = [
  { value: 'UPLOADED', label: 'Uploaded' },
  { value: 'VERIFIED', label: 'Verified' },
  { value: 'ARCHIVED', label: 'Archived' },
] as const;
export const INBOX_STATUSES = [
  { value: 'NEW', label: 'New' },
  { value: 'PROCESSING', label: 'Processing' },
  { value: 'NEEDS_REVIEW', label: 'Needs review' },
  { value: 'PROCESSED', label: 'Processed' },
  { value: 'IGNORED', label: 'Ignored' },
] as const;
export const EXPENSE_STATUSES = [
  { value: 'RECORDED', label: 'Recorded' },
  { value: 'VOID', label: 'Void' },
] as const;
export const PAYMENT_STATUSES = [
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'REVERSED', label: 'Reversed' },
] as const;

export const EQUIPMENT_TYPES = [
  { value: EquipmentType.DRY_VAN, label: 'Dry van' },
  { value: EquipmentType.REEFER, label: 'Reefer' },
  { value: EquipmentType.FLATBED, label: 'Flatbed' },
  { value: EquipmentType.STEP_DECK, label: 'Step deck' },
  { value: EquipmentType.POWER_ONLY, label: 'Power only' },
  { value: EquipmentType.LOWBOY_RGN, label: 'Lowboy RGN' },
  { value: EquipmentType.CONESTOGA, label: 'Conestoga' },
  { value: EquipmentType.HOTSHOT, label: 'Hotshot' },
  { value: EquipmentType.BOX_TRUCK, label: 'Box truck' },
  { value: EquipmentType.CONTAINER_CHASSIS, label: 'Container chassis' },
  { value: EquipmentType.TANKER, label: 'Tanker' },
  { value: EquipmentType.OTHER, label: 'Other' },
];

export const CUSTOMER_TYPES = [
  { value: CustomerType.BROKER, label: 'Broker' },
  { value: CustomerType.SHIPPER, label: 'Shipper' },
  { value: CustomerType.DIRECT_CUSTOMER, label: 'Direct customer' },
  { value: CustomerType.FREIGHT_FORWARDER, label: 'Freight forwarder' },
  { value: CustomerType.OTHER, label: 'Other' },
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

const resourceStatuses = {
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
  fuel: EXPENSE_STATUSES,
  maintenance: EXPENSE_STATUSES,
  payments: PAYMENT_STATUSES,
  'maintenance-schedules': ENTITY_STATUSES,
};

const fieldEnums: Record<string, readonly string[]> = {
  equipment: EQUIPMENT_TYPES.map((type) => type.value),
  equipmentRequired: EQUIPMENT_TYPES.map((type) => type.value),
  paidBy: PAID_BY,
  method: PAYMENT_METHODS,
  engagement: ENGAGEMENT_TYPES,
  engagementType: ENGAGEMENT_TYPES,
  fuelType: FUEL_TYPES,
};

const resourceTypes: Record<string, readonly string[]> = {
  customers: CUSTOMER_TYPES.map((type) => type.value),
  vendors: VENDOR_TYPES,
  documents: DOCUMENT_TYPES,
  trailers: EQUIPMENT_TYPES.map((type) => type.value),
};

export function enumFilterOptions(resource: string, field: string) {
  if (field === 'status')
    return [...(resourceStatuses[resource as keyof typeof resourceStatuses] ?? [])];
  if (field === 'type') return labeledOptions(resourceTypes[resource] ?? []);
  const values = fieldEnums[field];
  return values ? labeledOptions(values) : undefined;
}
