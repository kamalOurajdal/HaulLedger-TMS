import type { RecordState } from '../../domain/models/record-state';
import type { Driver } from '../drivers/drivers.models';
import type { Expense } from '../expenses/expenses.models';
import type { Trip } from '../trips/trips.models';
import type { Truck } from '../trucks/trucks.models';
import type { Vendor } from '../vendors/vendors.models';
/** JSON record returned by the API. Decimal and date values remain strings. */
export interface FuelTransaction extends RecordState {
  id: string;
  companyId: string;
  date: string;
  city?: string | null;
  state?: string | null;
  fuelType: 'DIESEL' | 'DEF' | 'REEFER_FUEL' | 'OTHER';
  gallons: string;
  pricePerGallon: string;
  totalAmount: string;
  odometer?: string | null;
  deletedAt?: string | null;
  deletedByUserId?: string | null;
  expenseId: string;
  expense?: Expense;
  truckId: string;
  truck?: Truck;
  driverId?: string | null;
  driver?: Driver | null;
  tripId?: string | null;
  loadId?: string | null;
  trip?: Trip | null;
  vendorId?: string | null;
  vendor?: Vendor | null;
  createdAt: string;
  updatedAt: string;
}

export type CreateFuelTransactionInput = Omit<
  FuelTransaction,
  'id' | 'companyId' | 'expenseId' | 'totalAmount'
> & { totalAmount?: number };

/** Request body accepted by the fuel API. */
export interface CreateFuelInput {
  sourceInboxId?: string;
  truckId: string;
  driverId?: string | null;
  tripId?: string | null;
  loadId?: string | null;
  vendorId?: string | null;
  date: string;
  city?: string | null;
  state?: string | null;
  fuelType?: ('DIESEL' | 'DEF' | 'REEFER_FUEL' | 'OTHER') | null;
  gallons: string;
  pricePerGallon: string;
  totalAmount?: string | null;
  odometer?: string | null;
  paidBy?: ('COMPANY' | 'DRIVER' | 'OTHER') | null;
  driverAdjustmentType?: ('NONE' | 'REIMBURSE' | 'DEDUCT') | null;
  driverAdjustmentPercent?: string | null;
}

/** Request body accepted by the fuel API. */
export interface UpdateFuelInput {
  expectedUpdatedAt?: string;
  truckId?: string | null;
  driverId?: string | null;
  tripId?: string | null;
  loadId?: string | null;
  vendorId?: string | null;
  date?: string | null;
  city?: string | null;
  state?: string | null;
  fuelType?: ('DIESEL' | 'DEF' | 'REEFER_FUEL' | 'OTHER') | null;
  gallons?: string | null;
  pricePerGallon?: string | null;
  totalAmount?: string | null;
  odometer?: string | null;
  paidBy?: ('COMPANY' | 'DRIVER' | 'OTHER') | null;
  driverAdjustmentType?: ('NONE' | 'REIMBURSE' | 'DEDUCT') | null;
  driverAdjustmentPercent?: string | null;
}
