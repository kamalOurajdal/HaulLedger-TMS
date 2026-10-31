import type { LifecycleRecord } from '../../domain/models/lifecycle';
import type { Expense } from '../expenses/expenses.models';
import type { FuelTransaction } from '../fuel/fuel.models';
import type { MaintenanceRecord } from '../maintenance/maintenance.models';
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

/** JSON record returned by the API. Decimal and date values remain strings. */
export interface Vendor extends LifecycleRecord {
  financials?: Record<string, any>;
  id: string;
  companyId: string;
  name: string;
  type:
    | 'MAINTENANCE_REPAIR'
    | 'PARTS_SUPPLIES'
    | 'EQUIPMENT_LEASING'
    | 'FACTORING'
    | 'TOLLS_SCALES'
    | 'TELEMATICS_ELD'
    | 'SAFETY_COMPLIANCE'
    | 'LUMPER_FACILITY'
    | 'PROFESSIONAL_SERVICES'
    | 'FUEL'
    | 'MAINTENANCE'
    | 'INSURANCE'
    | 'TOLL'
    | 'OTHER';
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  status: 'ACTIVE' | 'INACTIVE';
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
  expense_vendor?: Expense[];
  fuelTransaction_vendor?: FuelTransaction[];
  maintenanceRecord_vendor?: MaintenanceRecord[];
}

/** Request body accepted by the vendors API. */
export interface CreateVendorInput {
  name: string;
  type?:
    | (
        | 'MAINTENANCE_REPAIR'
        | 'PARTS_SUPPLIES'
        | 'EQUIPMENT_LEASING'
        | 'FACTORING'
        | 'TOLLS_SCALES'
        | 'TELEMATICS_ELD'
        | 'SAFETY_COMPLIANCE'
        | 'LUMPER_FACILITY'
        | 'PROFESSIONAL_SERVICES'
        | 'FUEL'
        | 'MAINTENANCE'
        | 'INSURANCE'
        | 'TOLL'
        | 'OTHER'
      )
    | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  status?: ('ACTIVE' | 'INACTIVE') | null;
  notes?: string | null;
}

/** Request body accepted by the vendors API. */
export interface UpdateVendorInput {
  name?: string | null;
  type?:
    | (
        | 'MAINTENANCE_REPAIR'
        | 'PARTS_SUPPLIES'
        | 'EQUIPMENT_LEASING'
        | 'FACTORING'
        | 'TOLLS_SCALES'
        | 'TELEMATICS_ELD'
        | 'SAFETY_COMPLIANCE'
        | 'LUMPER_FACILITY'
        | 'PROFESSIONAL_SERVICES'
        | 'FUEL'
        | 'MAINTENANCE'
        | 'INSURANCE'
        | 'TOLL'
        | 'OTHER'
      )
    | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  status?: ('ACTIVE' | 'INACTIVE') | null;
  notes?: string | null;
}
