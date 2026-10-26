import type { DocumentRecord } from '../documents/documents.models';
import type { Driver } from '../drivers/drivers.models';
import type { ExpenseCategory } from '../expense-categories/expense-categories.models';
import type { FuelTransaction } from '../fuel/fuel.models';
import type { Load } from '../loads/loads.models';
import type { MaintenanceRecord } from '../maintenance/maintenance.models';
import type { SettlementLineItem } from '../settlements/settlements.models';
import type { Trailer } from '../trailers/trailers.models';
import type { Trip } from '../trips/trips.models';
import type { Truck } from '../trucks/trucks.models';
import type { Vendor } from '../vendors/vendors.models';
export type DriverAdjustmentType = 'NONE' | 'REIMBURSE' | 'DEDUCT';

export type DriverAdjustmentStatus = 'PENDING' | 'PARTIALLY_SETTLED' | 'SETTLED';

export type AllocationMethod =
  'ATTRIBUTABLE_MILES' | 'LOADED_MILES' | 'REVENUE' | 'EQUAL' | 'MANUAL' | 'NONE';

/** JSON record returned by the API. Decimal and date values remain strings. */
export interface ExpenseAllocation {
  id: string;
  companyId: string;
  method: 'ATTRIBUTABLE_MILES' | 'LOADED_MILES' | 'REVENUE' | 'EQUAL' | 'MANUAL' | 'NONE';
  percentage: string;
  amount: string;
  expenseId: string;
  expense?: Expense;
  loadId: string;
  load?: Load;
  createdAt: string;
  updatedAt: string;
}

/** JSON record returned by the API. Decimal and date values remain strings. */
export interface DriverExpenseAdjustment {
  id: string;
  companyId: string;
  type: 'NONE' | 'REIMBURSE' | 'DEDUCT';
  percentage: string;
  amount: string;
  status: 'PENDING' | 'PARTIALLY_SETTLED' | 'SETTLED';
  expenseId: string;
  expense?: Expense;
  driverId: string;
  driver?: Driver;
  createdAt: string;
  updatedAt: string;
  settlementLineItem_expenseAdjustment?: SettlementLineItem[];
}

/** JSON record returned by the API. Decimal and date values remain strings. */
export interface Expense {
  id: string;
  companyId: string;
  date: string;
  amount: string;
  description?: string | null;
  paidBy: 'COMPANY' | 'DRIVER' | 'OTHER';
  allocationMethod: 'ATTRIBUTABLE_MILES' | 'LOADED_MILES' | 'REVENUE' | 'EQUAL' | 'MANUAL' | 'NONE';
  deletedAt?: string | null;
  deletedBy?: string | null;
  categoryId: string;
  category?: ExpenseCategory;
  vendorId?: string | null;
  vendor?: Vendor | null;
  truckId?: string | null;
  truck?: Truck | null;
  trailerId?: string | null;
  trailer?: Trailer | null;
  tripId?: string | null;
  trip?: Trip | null;
  loadId?: string | null;
  load?: Load | null;
  driverId?: string | null;
  driver?: Driver | null;
  createdAt: string;
  updatedAt: string;
  driverExpenseAdjustment_expense?: DriverExpenseAdjustment[];
  expenseAllocation_expense?: ExpenseAllocation[];
  fuelTransaction_expense?: FuelTransaction[];
  maintenanceRecord_expense?: MaintenanceRecord[];
  document_expense?: DocumentRecord[];
}

export interface ExpenseView extends Omit<Expense, 'category' | 'vendor' | 'truck' | 'load'> {
  /** Presentation fields resolved from category/vendor/entity IDs by the store. */
  category: string;
  vendor: string;
  truck: string;
  load: string;
  receipt: string;
}

/** Request body accepted by the expenses API. */
export interface CreateExpenseInput {
  categoryId: string;
  vendorId?: string | null;
  truckId?: string | null;
  trailerId?: string | null;
  tripId?: string | null;
  loadId?: string | null;
  driverId?: string | null;
  date: string;
  amount: string;
  description?: string | null;
  paidBy?: ('COMPANY' | 'DRIVER' | 'OTHER') | null;
  allocationMethod?:
    ('ATTRIBUTABLE_MILES' | 'LOADED_MILES' | 'REVENUE' | 'EQUAL' | 'MANUAL' | 'NONE') | null;
  driverAdjustmentType?: ('NONE' | 'REIMBURSE' | 'DEDUCT') | null;
  driverAdjustmentPercent?: string | null;
}

/** Request body accepted by the expenses API. */
export interface UpdateExpenseInput {
  categoryId?: string | null;
  vendorId?: string | null;
  truckId?: string | null;
  trailerId?: string | null;
  tripId?: string | null;
  loadId?: string | null;
  driverId?: string | null;
  date?: string | null;
  amount?: string | null;
  description?: string | null;
  paidBy?: ('COMPANY' | 'DRIVER' | 'OTHER') | null;
  allocationMethod?:
    ('ATTRIBUTABLE_MILES' | 'LOADED_MILES' | 'REVENUE' | 'EQUAL' | 'MANUAL' | 'NONE') | null;
  driverAdjustmentType?: ('NONE' | 'REIMBURSE' | 'DEDUCT') | null;
  driverAdjustmentPercent?: string | null;
}
