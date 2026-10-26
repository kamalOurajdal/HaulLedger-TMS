import type { Expense } from '../expenses/expenses.models';
import type { Trailer } from '../trailers/trailers.models';
import type { Truck } from '../trucks/trucks.models';
import type { Vendor } from '../vendors/vendors.models';
/** JSON record returned by the API. Decimal and date values remain strings. */
export interface MaintenanceSchedule {
  id: string;
  companyId: string;
  serviceType: string;
  intervalMiles?: number | null;
  intervalDays?: number | null;
  nextDueMileage?: string | null;
  nextDueDate?: string | null;
  status: 'ACTIVE' | 'INACTIVE';
  truckId?: string | null;
  truck?: Truck | null;
  trailerId?: string | null;
  trailer?: Trailer | null;
  createdAt: string;
  updatedAt: string;
}

/** JSON record returned by the API. Decimal and date values remain strings. */
export interface MaintenanceRecord {
  id: string;
  companyId: string;
  serviceType: string;
  serviceDate: string;
  odometer?: string | null;
  cost: string;
  description?: string | null;
  nextDueMiles?: string | null;
  nextDueDate?: string | null;
  deletedAt?: string | null;
  deletedBy?: string | null;
  truckId?: string | null;
  truck?: Truck | null;
  trailerId?: string | null;
  trailer?: Trailer | null;
  vendorId?: string | null;
  vendor?: Vendor | null;
  expenseId?: string | null;
  expense?: Expense | null;
  createdAt: string;
  updatedAt: string;
}

export type Maintenance = MaintenanceRecord;

/** Request body accepted by the maintenance API. */
export interface CreateMaintenanceInput {
  vendorId?: string | null;
  truckId?: string | null;
  trailerId?: string | null;
  tripId?: string | null;
  loadId?: string | null;
  driverId?: string | null;
  description?: string | null;
  paidBy?: ('COMPANY' | 'DRIVER' | 'OTHER') | null;
  allocationMethod?:
    ('ATTRIBUTABLE_MILES' | 'LOADED_MILES' | 'REVENUE' | 'EQUAL' | 'MANUAL' | 'NONE') | null;
  driverAdjustmentType?: ('NONE' | 'REIMBURSE' | 'DEDUCT') | null;
  driverAdjustmentPercent?: string | null;
  serviceType: string;
  serviceDate: string;
  cost: string;
  odometer?: string | null;
  nextDueMiles?: string | null;
  nextDueDate?: string | null;
  partsOnly?: boolean | null;
}

/** Request body accepted by the maintenance API. */
export interface UpdateMaintenanceInput {
  vendorId?: string | null;
  truckId?: string | null;
  trailerId?: string | null;
  tripId?: string | null;
  loadId?: string | null;
  driverId?: string | null;
  description?: string | null;
  paidBy?: ('COMPANY' | 'DRIVER' | 'OTHER') | null;
  allocationMethod?:
    ('ATTRIBUTABLE_MILES' | 'LOADED_MILES' | 'REVENUE' | 'EQUAL' | 'MANUAL' | 'NONE') | null;
  driverAdjustmentType?: ('NONE' | 'REIMBURSE' | 'DEDUCT') | null;
  driverAdjustmentPercent?: string | null;
  serviceType?: string | null;
  serviceDate?: string | null;
  cost?: string | null;
  odometer?: string | null;
  nextDueMiles?: string | null;
  nextDueDate?: string | null;
}
