import type { LifecycleRecord } from '../../domain/models/lifecycle';
import type { Expense, CreateExpenseInput } from '../expenses/expenses.models';
import type { Trailer } from '../trailers/trailers.models';
import type { Truck } from '../trucks/trucks.models';
import type { Vendor } from '../vendors/vendors.models';
export type MaintenanceIntervalUnit = 'DAYS' | 'MONTHS' | 'YEARS';
/** JSON record returned by the API. Decimal and date values remain strings. */
export interface MaintenanceSchedule extends LifecycleRecord {
  id: string;
  companyId: string;
  serviceType: string;
  intervalMiles?: number | null;
  intervalValue?: number | null;
  intervalUnit: MaintenanceIntervalUnit;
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
export interface MaintenanceRecord extends LifecycleRecord {
  id: string;
  companyId: string;
  serviceType: string;
  serviceDate: string;
  odometer?: string | null;
  cost: string;
  description?: string | null;
  nextDueMiles?: string | null;
  nextDueDate?: string | null;
  scheduleId?: string | null;
  intervalMiles?: number | null;
  intervalValue?: number | null;
  intervalUnit?: MaintenanceIntervalUnit;
  schedule?: Pick<MaintenanceSchedule, 'id' | 'status' | 'deletedAt'> | null;
  deletedAt?: string | null;
  deletedByUserId?: string | null;
  truckId?: string | null;
  truck?: Truck | null;
  trailerId?: string | null;
  trailer?: Trailer | null;
  vendorId?: string | null;
  vendor?: Vendor | null;
  expenses: Expense[];
  createdAt: string;
  updatedAt: string;
}

export type Maintenance = MaintenanceRecord;

/** Individual charges inherit equipment from the maintenance record. */
export type MaintenanceExpenseInput = Omit<
  CreateExpenseInput,
  'sourceInboxId' | 'maintenanceRecordId' | 'truckId' | 'trailerId'
>;
export type MaintenanceExpenseChange = Partial<MaintenanceExpenseInput> & { id?: string };

export interface CreateMaintenanceInput {
  scheduleEnabled?: boolean;
  sourceInboxId?: string;
  scheduleId?: string;
  vendorId?: string | null;
  truckId?: string | null;
  trailerId?: string | null;
  serviceType: string;
  serviceDate: string;
  description?: string | null;
  odometer?: string | null;
  nextDueMiles?: string | null;
  nextDueDate?: string | null;
  intervalMiles?: number | null;
  intervalValue?: number | null;
  intervalUnit?: MaintenanceIntervalUnit;
  expenses?: MaintenanceExpenseInput[];
}
export interface MaintenanceScheduleInput {
  serviceType: string;
  truckId?: string | null;
  trailerId?: string | null;
  nextDueMileage?: string | null;
  nextDueDate?: string | null;
  intervalMiles?: number | null;
  intervalValue?: number | null;
  intervalUnit?: MaintenanceIntervalUnit;
  status?: 'ACTIVE' | 'INACTIVE';
}
export interface UpdateMaintenanceInput extends Partial<
  Omit<CreateMaintenanceInput, 'sourceInboxId' | 'scheduleId' | 'expenses'>
> {
  expenses?: MaintenanceExpenseChange[];
}
