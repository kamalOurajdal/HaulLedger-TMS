import { TripStatus } from '../../features/trips/trips.models';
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



export interface Option {
  label: string;
  value: string;
}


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
];


export const TRIP_STATUSES = [
  { value: TripStatus.PLANNED, label: 'Planned' },
  { value: TripStatus.DISPATCHED, label: 'Dispatched' },
  { value: TripStatus.IN_PROGRESS, label: 'In progress' },
  { value: TripStatus.COMPLETED, label: 'Completed' },
  { value: TripStatus.CANCELLED, label: 'Cancelled' },
];

export const INVOICE_STATUSES = [
  { value: 'DRAFT', label: 'Draft' },
  { value: 'SENT', label: 'Sent' },
  { value: 'DUE_SOON', label: 'Due soon' },
  { value: 'OVERDUE', label: 'Overdue' },
  { value: 'PARTIALLY_PAID', label: 'Partially paid' },
  { value: 'PAID', label: 'Paid' },
  { value: 'VOID', label: 'Void' },
];

export const ASSET_STATUSES = [
  { value: 'AVAILABLE', label: 'Available' },
  { value: 'IN_TRANSIT', label: 'In transit' },
  { value: 'MAINTENANCE', label: 'Maintenance' },
  { value: 'OUT_OF_SERVICE', label: 'Out of service' },
];

export const DRIVER_STATUSES = [
  { value: 'ACTIVE', label: 'Active' },
  { value: 'INACTIVE', label: 'Inactive' },
  { value: 'ON_LEAVE', label: 'On leave' },
];

export const ENTITY_STATUSES = [
  { value: 'ACTIVE', label: 'Active' },
  { value: 'INACTIVE', label: 'Inactive' },
];

export const SETTLEMENT_STATUSES = [
  { value: 'DRAFT', label: 'Draft' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'PAID', label: 'Paid' },
];

export const PER_DIEM_STATUSES = [
  { value: 'SUGGESTED', label: 'Suggested' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'SETTLED', label: 'Settled' },
];

export const DOCUMENT_STATUSES = [
  { value: 'UPLOADED', label: 'Uploaded' },
  { value: 'VERIFIED', label: 'Verified' },
  { value: 'ARCHIVED', label: 'Archived' },
];

export const INBOX_STATUSES = [
  { value: 'NEW', label: 'New' },
  { value: 'PROCESSING', label: 'Processing' },
  { value: 'NEEDS_REVIEW', label: 'Needs review' },
  { value: 'PROCESSED', label: 'Processed' },
  { value: 'IGNORED', label: 'Ignored' },
];

export const EXPENSE_STATUSES = [
  { value: 'RECORDED', label: 'Recorded' },
  { value: 'VOID', label: 'Void' },
];

export const PAYMENT_STATUSES = [
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'REVERSED', label: 'Reversed' },
];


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
];

export const VENDOR_TYPES = [
  'FUEL',
  'MAINTENANCE',
  'PARTS_SUPPLIES',
  'INSURANCE',
  'TOLL',
  'FACTORING',
  'OTHER',
];

export const PAID_BY = ['COMPANY', 'DRIVER', 'OTHER'];

export const PAYMENT_METHODS = [
  'ACH',
  'CHECK',
  'WIRE',
  'CASH',
  'CARD',
  'FACTORING',
  'OTHER',
];

export const ENGAGEMENT_TYPES = ['EMPLOYEE', 'OWNER_OPERATOR', 'CONTRACTOR'];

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
];

export const FUEL_TYPES = ['DIESEL', 'DEF', 'REEFER_FUEL', 'OTHER'];

export const LOAD_STOP_TYPES = ['PICKUP', 'DELIVERY', 'STOP'];

export const SALARY_PERIODS = ['WEEKLY', 'BIWEEKLY', 'MONTHLY', 'YEARLY'];



export enum AppRessource {
  LOADS = 'LOADS',
  TRIPS = 'TRIPS',
  TRUCKS = 'TRUCKS',
  TRAILERS = 'TRAILERS',
  DRIVERS = 'DRIVERS',
  CUSTOMERS = 'CUSTOMERS',
  VENDORS = 'VENDORS',
  INVOICES = 'INVOICES',
  SETTLEMENTS = 'SETTLEMENTS',
  PER_DIEMS = 'PER_DIEMS',
  DOCUMENTS = 'DOCUMENTS',
  INBOX = 'INBOX',
  EXPENSES = 'EXPENSES',
  FUEL = 'FUEL',
  MAINTENANCE = 'MAINTENANCE',
  PAYMENTS = 'PAYMENTS',
  MAINTENANCE_SCHEDULES = 'MAINTENANCE_SCHEDULES',
  EXPENCE_CATEGORIES = "EXPENCE_CATEGORIES"
}


const resourceStatuses: Record<AppRessource, Option[]> = {
  [AppRessource.LOADS]: LOAD_STATUSES,
  [AppRessource.TRIPS]: TRIP_STATUSES,
  [AppRessource.TRUCKS]: ASSET_STATUSES,
  [AppRessource.TRAILERS]: ASSET_STATUSES,
  [AppRessource.DRIVERS]: DRIVER_STATUSES,
  [AppRessource.CUSTOMERS]: ENTITY_STATUSES,
  [AppRessource.VENDORS]: ENTITY_STATUSES,
  [AppRessource.INVOICES]: INVOICE_STATUSES,
  [AppRessource.SETTLEMENTS]: SETTLEMENT_STATUSES,
  [AppRessource.PER_DIEMS]: PER_DIEM_STATUSES,
  [AppRessource.DOCUMENTS]: DOCUMENT_STATUSES,
  [AppRessource.INBOX]: INBOX_STATUSES,
  [AppRessource.EXPENSES]: EXPENSE_STATUSES,
  [AppRessource.FUEL]: EXPENSE_STATUSES,
  [AppRessource.MAINTENANCE]: EXPENSE_STATUSES,
  [AppRessource.PAYMENTS]: PAYMENT_STATUSES,
  [AppRessource.MAINTENANCE_SCHEDULES]: ENTITY_STATUSES,
  [AppRessource.EXPENCE_CATEGORIES]: []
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
