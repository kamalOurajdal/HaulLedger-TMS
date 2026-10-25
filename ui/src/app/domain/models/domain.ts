import type { PerDiemEntry, DriverPerDiemConfig } from './per-diem';
export type { PerDiemEntry, DriverPerDiemConfig } from './per-diem';
export const COMPANY_ID = 'company-summit';

export const UserRole = {
  OWNER: 'Owner',
  DISPATCHER_LABEL: 'Dispatcher',
  SUPER_ADMIN: 'SUPER_ADMIN',
  ADMIN: 'ADMIN',
  DISPATCHER: 'DISPATCHER',
  DRIVER: 'DRIVER',
  FLEET_OWNER: 'FLEET_OWNER',
  ACCOUNTANT: 'ACCOUNTANT',
} as const;
export type UserRole = (typeof UserRole)[keyof typeof UserRole];

export const TrailerStatus = {
  ACTIVE: 'ACTIVE',
  INACTIVE: 'INACTIVE',
  MAINTENANCE: 'MAINTENANCE',
  AVAILABLE: 'Available',
  ASSIGNED: 'Assigned',
  MAINTENANCE_LABEL: 'Maintenance',
  OUT_OF_SERVICE: 'OUT_OF_SERVICE',
} as const;
export type TrailerStatus = (typeof TrailerStatus)[keyof typeof TrailerStatus];

export const LoadStatus = {
  DRAFT: 'DRAFT',
  AVAILABLE: 'AVAILABLE',
  DISPATCHED: 'DISPATCHED',
  PICKED_UP: 'PICKED_UP',
  IN_TRANSIT: 'IN_TRANSIT',
  DELIVERED: 'DELIVERED',
  INVOICED: 'INVOICED',
  PAID: 'PAID',
  CANCELLED: 'CANCELLED',
} as const;
export type LoadStatus = (typeof LoadStatus)[keyof typeof LoadStatus];

export const LoadStopType = {
  PICKUP: 'PICKUP',
  DELIVERY: 'DELIVERY',
  STOP: 'STOP',
} as const;
export type LoadStopType = (typeof LoadStopType)[keyof typeof LoadStopType];

export interface Company {
  id: string;
  name: string;
  email: string;
  phone?: string;
  dotNumber: string;
  mcNumber: string;
  address: string;
  address2?: string;
  city?: string;
  state?: string;
  zip?: string;
}
export interface User {
  id: string;
  companyId: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  role: UserRole;
  isActive: boolean;
}
export interface Trailer {
  id: string;
  companyId: string;
  unitNumber: string;
  type: string;
  vin: string;
  plateNumber: string;
  year: number;
  make: string;
  model: string;
  status: TrailerStatus;
  registrationExpiration: string;
  inspectionExpiration: string;
}

export const EquipmentType = {
  DRY_VAN: 'DRY_VAN',
  REEFER: 'REEFER',
  FLATBED: 'FLATBED',
  STEP_DECK: 'STEP_DECK',
  POWER_ONLY: 'POWER_ONLY',
  CONESTOGA: 'CONESTOGA',
  LOWBOY_RGN: 'LOWBOY_RGN',
  HOTSHOT: 'HOTSHOT',
  BOX_TRUCK: 'BOX_TRUCK',
  CONTAINER_CHASSIS: 'CONTAINER_CHASSIS',
  TANKER: 'TANKER',
  OTHER: 'OTHER',
  DRY_VAN_LABEL: 'Dry Van',
  REEFER_LABEL: 'Reefer',
  FLATBED_LABEL: 'Flatbed',
  STEP_DECK_LABEL: 'Step Deck',
  POWER_ONLY_LABEL: 'Power Only',
  OTHER_LABEL: 'Other',
} as const;
export type EquipmentType = (typeof EquipmentType)[keyof typeof EquipmentType];

export interface Load {
  id: string;
  companyId: string;
  loadNumber: string;
  customerId: string;
  customerLoadNumber?: string;
  poNumber?: string;
  rate: number;
  commodity?: string;
  weight?: number;
  equipmentRequired?: EquipmentType;
  estimatedRouteMiles?: number;
  status: LoadStatus;
  notes?: string;
  createdAt: string;
  updatedAt: string;
  attention?: boolean;
}
export interface LoadStop extends LocationValue {
  id: string;
  loadId: string;
  sequence: number;
  type: LoadStopType;
  contactName?: string;
  contactPhone?: string;
  referenceNumber?: string;
  appointmentStart?: string;
  appointmentEnd?: string;
  notes?: string;
}
export const TripStatus = {
  PLANNED: 'PLANNED',
  DISPATCHED: 'DISPATCHED',
  IN_PROGRESS: 'IN_PROGRESS',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
} as const;
export type TripStatus = (typeof TripStatus)[keyof typeof TripStatus];

export const TripLoadStatus = {
  ASSIGNED: 'ASSIGNED',
  DISPATCHED: 'DISPATCHED',
  IN_PROGRESS: 'IN_PROGRESS',
  COMPLETED: 'COMPLETED',
  REMOVED: 'REMOVED',
} as const;
export type TripLoadStatus = (typeof TripLoadStatus)[keyof typeof TripLoadStatus];

export interface TripLoad {
  id: string;
  tripId: string;
  loadId: string;
  sequence: number;
  status: TripLoadStatus;
  dispatchedAt?: string;
}
export interface Trip {
  actualStartDate?: string;
  actualEndDate?: string;
  id: string;
  companyId: string;
  tripNumber: string;
  truckId: string;
  driverId: string;
  trailerId?: string;
  startDate?: string;
  endDate?: string;
  startLocation?: LocationValue;
  endLocation?: LocationValue;
  startOdometer?: number;
  endOdometer?: number;
  status: TripStatus;
  createdAt: string;
  updatedAt: string;
  notes?: string;
}

/**
 * CustomerType represents the different kinds of customers that can exist in the system.
 *
 * - BROKER: A third-party individual or company that arranges transportation of loads between shippers and carriers, but does not take ownership of the freight.
 * - SHIPPER: The entity that originates the shipment and is responsible for sending goods to a destination.
 * - FREIGHT_FORWARDER: A company that organizes shipments for individuals or other companies to get goods from the manufacturer or producer to a market, customer, or final point of distribution. They often handle international shipping and complex logistics.
 * - OTHER: Any other type of customer that doesn't fit into the categories above; a catch-all for miscellaneous or undefined customer types.
 */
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

export interface Customer {
  id: string;
  companyId: string;
  type: CustomerType;
  name: string;
  phone: string;
  email: string;
  mcNumber?: string;
  dotNumber?: string;
  contactName?: string;
  billingEmail?: string;
  billingAddress: string;
  city?: string;
  state?: string;
  zip?: string;
  paymentTermsDays: number;
  creditLimit: number;
  status: CustomerStatus;
  createdAt?: string;
  updatedAt?: string;
  notes?: string;
}

export const VendorType = {
  FUEL: 'FUEL',
  MAINTENANCE_REPAIR: 'MAINTENANCE_REPAIR',
  PARTS_SUPPLIES: 'PARTS_SUPPLIES',
  EQUIPMENT_LEASING: 'EQUIPMENT_LEASING',
  INSURANCE: 'INSURANCE',
  FACTORING: 'FACTORING',
  TOLLS_SCALES: 'TOLLS_SCALES',
  TELEMATICS_ELD: 'TELEMATICS_ELD',
  SAFETY_COMPLIANCE: 'SAFETY_COMPLIANCE',
  LUMPER_FACILITY: 'LUMPER_FACILITY',
  PROFESSIONAL_SERVICES: 'PROFESSIONAL_SERVICES',
  OTHER: 'OTHER',
} as const;
export type VendorType = (typeof VendorType)[keyof typeof VendorType];

export const VendorStatus = {
  ACTIVE: 'ACTIVE',
  INACTIVE: 'INACTIVE',
  ACTIVE_LABEL: 'Active',
} as const;
export type VendorStatus = (typeof VendorStatus)[keyof typeof VendorStatus];

export interface Vendor {
  id: string;
  companyId: string;
  name: string;
  type: string;
  address?: string;
  phone: string;
  email: string;
  status: VendorStatus;
  createdAt?: string;
  updatedAt?: string;
  notes?: string;
}

export interface ExpenseCategory {
  id: string;
  companyId: string;
  parentId?: string;
  name: string;
  systemKey?: string;
  isSystem: boolean;
  isActive: boolean;
  sortOrder: number;
}
export type DriverAdjustmentType = 'NONE' | 'REIMBURSE' | 'DEDUCT';
export type DriverAdjustmentStatus = 'PENDING' | 'PARTIALLY_SETTLED' | 'SETTLED';
export type AllocationMethod =
  'ATTRIBUTABLE_MILES' | 'LOADED_MILES' | 'REVENUE' | 'EQUAL' | 'MANUAL' | 'NONE';
export interface ExpenseAllocation {
  id: string;
  expenseId: string;
  loadId: string;
  method: AllocationMethod;
  percent: number;
  amount: number;
}
export interface FuelTransaction {
  id: string;
  companyId: string;
  truckId: string;
  trailerId?: string;
  driverId: string;
  tripId?: string;
  loadId?: string;
  vendorId: string;
  date: string;
  city: string;
  state: string;
  gallons: number;
  pricePerGallon: number;
  totalAmount: number;
  fuelType: string;
  odometer: number;
  receiptDocumentId?: string;
  expenseId: string;
}
export interface MaintenanceSchedule {
  id: string;
  truckId?: string;
  trailerId?: string;
  serviceType: string;
  lastServiceDate: string;
  nextDueMiles?: number;
  nextDueDate?: string;
  remaining: string;
  status: string;
}
export type InvoiceStatus =
  'DRAFT' | 'SENT' | 'DUE_SOON' | 'OVERDUE' | 'PARTIALLY_PAID' | 'PAID' | 'VOID';
export interface Invoice {
  id: string;
  companyId: string;
  customerId: string;
  invoiceNumber: string;
  invoiceDate: string;
  dueDate: string;
  subtotal: number;
  adjustments: number;
  total: number;
  status: InvoiceStatus;
  notes: string;
}
export interface InvoiceLineItem {
  id: string;
  invoiceId: string;
  loadId?: string;
  description: string;
  quantity: number;
  rate: number;
  amount: number;
}
export interface Payment {
  id: string;
  invoiceId: string;
  amount: number;
  paymentDate: string;
  paymentMethod: string;
  factoringFee: number;
  referenceNumber: string;
  invoice?: string;
  status: 'COMPLETED' | 'PENDING' | 'FAILED';
}
export interface DriverSettlement {
  id: string;
  companyId: string;
  driverId: string;
  periodStart: string;
  periodEnd: string;
  grossPay: number;
  reimbursements: number;
  deductions: number;
  perDiem: number;
  bonus: number;
  advance: number;
  settlementNumber?: string;
  netPay: number;
  status: 'DRAFT' | 'APPROVED' | 'PAID';
  paidDate?: string;
}
export type SettlementLineType =
  'LOAD_PAY' | 'REIMBURSEMENT' | 'DEDUCTION' | 'PER_DIEM' | 'BONUS' | 'ADVANCE' | 'OTHER';
export interface SettlementLineItem {
  id: string;
  settlementId: string;
  type: SettlementLineType;
  loadId?: string;
  expenseId?: string;
  driverExpenseAdjustmentId?: string;
  perDiemId?: string;
  description: string;
  amount: number;
}

export interface IFTAQuarter {
  id: string;
  companyId: string;
  year: number;
  quarter: number;
  status: string;
}
export interface IFTAJurisdictionSummary {
  quarterId: string;
  jurisdiction: string;
  totalMiles: number;
  taxableMiles: number;
  fuelGallonsPurchased: number;
  taxPaid: number;
  estimatedTaxDue: number;
  credit: number;
}
export interface TripJurisdictionMileage {
  id: string;
  quarterId: string;
  tripId: string;
  truckId: string;
  jurisdiction: string;
  miles: number;
  source: 'Manual' | 'Route Estimate' | 'ELD' | 'GPS';
}
export interface Integration {
  id: string;
  name: string;
  status: string;
}
export interface Report {
  id: string;
  name: string;
  description: string;
}
export type DriverStatus = 'ACTIVE' | 'INACTIVE' | 'ON_LEAVE';
export type DriverEndorsement =
  'HAZMAT' | 'TANKER' | 'DOUBLE_TRIPLE' | 'PASSENGER' | 'SCHOOL_BUS' | 'OTHER';
export type DriverPayMethod =
  'PER_MILE' | 'PERCENTAGE_OF_LOAD' | 'FLAT_PER_LOAD' | 'HOURLY' | 'SALARY' | 'CUSTOM';
export type SalaryPeriod = 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY' | 'YEARLY';
export type ExpirationStatus = 'VALID' | 'EXPIRING_SOON' | 'EXPIRED' | 'MISSING';
export interface DriverLicense {
  class?: string;
  licenseNumber?: string;
  state?: string;
  expirationDate?: string;
  endorsements?: DriverEndorsement[];
  medicalCardExpiration?: string;
}
export interface DriverPayConfig {
  method: DriverPayMethod;
  rate?: number;
  currency?: string;
  notes?: string;
  salaryPeriod?: SalaryPeriod;
  customDescription?: string;
}

export interface DriverExpensePolicy {
  defaultReimbursementPercent: number;
  defaultDeductionPercent: number;
}
export interface EmergencyContact {
  name?: string;
  relationship?: string;
  phone?: string;
}
export interface DriverHomeLocation {
  address?: string;
  city?: string;
  state?: string;
  zip?: string;
}
export interface Driver {
  id: string;
  companyId: string;
  firstName?: string;
  lastName?: string;
  engagementType?: 'COMPANY_DRIVER' | 'OWNER_OPERATOR' | 'CONTRACTOR';
  fullName: string;
  initials: string;
  phone?: string;
  email?: string;
  employeeNumber?: string;
  status: DriverStatus;
  hireDate?: string;
  homeLocation?: DriverHomeLocation;
  notes?: string;
  license?: DriverLicense;
  payConfig?: DriverPayConfig;
  perDiemConfig?: DriverPerDiemConfig;
  expensePolicy?: DriverExpensePolicy;
  emergencyContact?: EmergencyContact;
  createdAt: string;
  updatedAt: string;
}
export interface DriverDefaults {
  defaultReimbursementPercent: number;
  defaultDeductionPercent: number;
  complianceWarningDays: number;
}
export interface FinancialSummary {
  revenue: number;
  expenses: number;
  operatingCost: number;
  driverCost: number;
  profit: number;
  loadedMiles: number;
  deadheadMiles: number;
  totalMiles: number;
  unallocatedCost?: number;
}

/** ISO 8601 strings cross the repository boundary without timezone-dependent serialization. */
export interface LocationValue {
  facilityName?: string;
  address?: string;
  city: string;
  state: string;
  zip?: string;
  latitude?: number;
  longitude?: number;
}
export interface TripStop {
  id: string;
  tripId: string;
  loadStopId?: string;
  type: 'TRIP_START' | 'LOAD_STOP' | 'TRIP_END' | 'FUEL' | 'BREAK' | 'OTHER';
  plannedSequence: number;
  actualSequence?: number;
  location: LocationValue;
  plannedArrival?: string;
  plannedDeparture?: string;
  actualArrival?: string;
  actualDeparture?: string;
  status?: 'PLANNED' | 'ARRIVED' | 'COMPLETED' | 'SKIPPED';
}
/** Physical distance belongs to a leg. A loaded leg may carry several customers' loads. */
export interface TripSegment {
  id: string;
  tripId: string;
  fromTripStopId: string;
  toTripStopId: string;
  plannedMiles: number;
  actualMiles?: number;
  plannedMilesSource: 'ROUTE_ESTIMATE' | 'MANUAL';
  actualMilesSource?: 'ELD_GPS' | 'MANUAL';
  movementType: 'EMPTY' | 'LOADED' | 'BOBTAIL' | 'PERSONAL' | 'OTHER';
  activeLoadIds: string[];
  positioningForLoadId?: string;
}
export interface DriverExpenseAdjustment {
  id: string;
  expenseId: string;
  driverId: string;
  type: DriverAdjustmentType;
  percent: number;
  amount: number;
  status: DriverAdjustmentStatus;
}
export interface ProfitabilitySettings {
  allocationMethod: AllocationMethod;
  targetProfitPerMile: number;
  operatingCostPerMile: number;
}
export interface ExtractionField {
  field: string;
  value: string;
  confidence: number;
  confirmed: boolean;
}
