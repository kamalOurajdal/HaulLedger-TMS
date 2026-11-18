import type { Load } from '../loads/loads.models';
import type { RecordState } from '../../domain/models/record-state';
import type { DocumentRecord } from '../documents/documents.models';
import type { Driver } from '../drivers/drivers.models';
import type { ExpenseCategory } from '../expense-categories/expense-categories.models';
import type { FuelTransaction } from '../fuel/fuel.models';
import type { MaintenanceRecord } from '../maintenance/maintenance.models';
import type { SettlementLineItem } from '../settlements/settlements.models';
import type { Trailer } from '../trailers/trailers.models';
import type { Trip } from '../trips/trips.models';
import type { Truck } from '../trucks/trucks.models';
import type { Vendor } from '../vendors/vendors.models';
export type DriverAdjustmentType = 'NONE' | 'REIMBURSE' | 'DEDUCT';

export type DriverAdjustmentStatus = 'PENDING' | 'PARTIALLY_SETTLED' | 'SETTLED';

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
export interface Expense extends RecordState {
  id: string;
  companyId: string;
  date: string;
  amount: string;
  description?: string | null;
  paidBy: 'COMPANY' | 'DRIVER' | 'OTHER';
  categoryId: string;
  category?: ExpenseCategory;
  vendorId?: string | null;
  vendor?: Vendor | null;
  truckId?: string | null;
  truck?: Truck | null;
  trailerId?: string | null;
  trailer?: Trailer | null;
  loadId?: string | null;
  tripId?: string | null;
  trip?: Trip | null;
  load?: Load | null;
  driverId?: string | null;
  driver?: Driver | null;
  createdAt: string;
  updatedAt: string;
  driverExpenseAdjustment_expense?: DriverExpenseAdjustment[];
  fuelTransaction_expense?: FuelTransaction[];
  maintenanceRecordId?: string | null;
  maintenanceRecord?: MaintenanceRecord | null;
  document_expense?: DocumentRecord[];
}

export interface ExpenseView extends Omit<Expense, 'category' | 'vendor' | 'truck'> {
  /** Presentation fields resolved from category/vendor/entity IDs by the store. */
  category: string;
  vendor: string;
  truck: string;
  receipt: string;
}

/** Request body accepted by the expenses API. */
export interface CreateExpenseInput {
  maintenanceRecordId?: string;
  sourceInboxId?: string;
  categoryId: string;
  vendorId?: string | null;
  truckId?: string | null;
  trailerId?: string | null;
  loadId?: string | null;
  tripId?: string | null;
  driverId?: string | null;
  date: string;
  amount: string;
  description?: string | null;
  paidBy?: ('COMPANY' | 'DRIVER' | 'OTHER') | null;
  driverAdjustmentType?: ('NONE' | 'REIMBURSE' | 'DEDUCT') | null;
  driverAdjustmentPercent?: string | null;
}

/** Request body accepted by the expenses API. */
export interface UpdateExpenseInput {
  expectedUpdatedAt?: string;
  maintenanceRecordId?: string;
  categoryId?: string | null;
  vendorId?: string | null;
  truckId?: string | null;
  trailerId?: string | null;
  loadId?: string | null;
  tripId?: string | null;
  driverId?: string | null;
  date?: string | null;
  amount?: string | null;
  description?: string | null;
  paidBy?: ('COMPANY' | 'DRIVER' | 'OTHER') | null;
  driverAdjustmentType?: ('NONE' | 'REIMBURSE' | 'DEDUCT') | null;
  driverAdjustmentPercent?: string | null;
}
