import type { Expense } from '../expenses/expenses.models';
import type { FuelTransaction } from '../fuel/fuel.models';
import type { MaintenanceRecord, MaintenanceSchedule } from '../maintenance/maintenance.models';
import type { Trip } from '../trips/trips.models';
/** JSON record returned by the API. Decimal and date values remain strings. */
export interface Truck {
  id: string;
  companyId: string;
  unitNumber: string;
  vin?: string | null;
  plate?: string | null;
  year?: number | null;
  make?: string | null;
  model?: string | null;
  status: 'AVAILABLE' | 'IN_TRANSIT' | 'MAINTENANCE' | 'OUT_OF_SERVICE';
  odometer?: string | null;
  averageMpg?: string | null;
  state?: string | null;
  registrationExpiration?: string | null;
  inspectionExpiration?: string | null;
  insuranceExpiration?: string | null;
  currentLocation?: string | null;
  createdAt: string;
  updatedAt: string;
  trip_truck?: Trip[];
  expense_truck?: Expense[];
  fuelTransaction_truck?: FuelTransaction[];
  maintenanceRecord_truck?: MaintenanceRecord[];
  maintenanceSchedule_truck?: MaintenanceSchedule[];
}

export interface TruckView extends Truck {
  driver: string;
  revenue: number;
  expenses: number;
  profit: number;
  miles: number;
}

/** Request body accepted by the trucks API. */
export interface CreateTruckInput {
  unitNumber: string;
  vin?: string | null;
  plate?: string | null;
  year?: number | null;
  make?: string | null;
  model?: string | null;
  status?: ('AVAILABLE' | 'IN_TRANSIT' | 'MAINTENANCE' | 'OUT_OF_SERVICE') | null;
  odometer?: string | null;
  averageMpg?: string | null;
  state?: string | null;
  registrationExpiration?: string | null;
  inspectionExpiration?: string | null;
  insuranceExpiration?: string | null;
  currentLocation?: string | null;
}

/** Request body accepted by the trucks API. */
export interface UpdateTruckInput {
  unitNumber?: string | null;
  vin?: string | null;
  plate?: string | null;
  year?: number | null;
  make?: string | null;
  model?: string | null;
  status?: ('AVAILABLE' | 'IN_TRANSIT' | 'MAINTENANCE' | 'OUT_OF_SERVICE') | null;
  odometer?: string | null;
  averageMpg?: string | null;
  state?: string | null;
  registrationExpiration?: string | null;
  inspectionExpiration?: string | null;
  insuranceExpiration?: string | null;
  currentLocation?: string | null;
}
