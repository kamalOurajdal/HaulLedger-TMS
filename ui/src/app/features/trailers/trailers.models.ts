import type { LifecycleRecord } from '../../domain/models/lifecycle';
import type { Expense } from '../expenses/expenses.models';
import type { MaintenanceRecord, MaintenanceSchedule } from '../maintenance/maintenance.models';
import type { Trip } from '../trips/trips.models';

export enum TrailerStatus {
  AVAILABLE = 'AVAILABLE',
  IN_TRANSIT = 'IN_TRANSIT',
  MAINTENANCE = 'MAINTENANCE',
  OUT_OF_SERVICE = 'OUT_OF_SERVICE',
}

interface TrailerFinancials {
    dieselGallons: number,
    mpgMiles: number,
    averageMpg: number | null,
    lastCompletedTrip?: Trip,
    trips: number,
    revenue: number,
    expenses: number,
    driverCost: number,
    margin: number,
    totalMiles: number
  
}

/** JSON record returned by the API. Decimal and date values remain strings. */
export interface Trailer extends LifecycleRecord {
  financials?: TrailerFinancials;
  id: string;
  companyId: string;
  unitNumber: string;
  type: EquipmentType;

  vin?: string | null;
  plate?: string | null;
  year?: number | null;
  make?: string | null;
  model?: string | null;
  status: TrailerStatus;
  registrationExpiration?: string | null;
  inspectionExpiration?: string | null;
  createdAt: string;
  updatedAt: string;
  currentTrip?: Trip | null;
  expense_trailer?: Expense[];
  maintenanceRecord_trailer?: MaintenanceRecord[];
  maintenanceSchedule_trailer?: MaintenanceSchedule[];
}

export enum EquipmentType {
  DRY_VAN = 'DRY_VAN',
  REEFER = 'REEFER',
  FLATBED = 'FLATBED',
  STEP_DECK = 'STEP_DECK',
  POWER_ONLY = 'POWER_ONLY',
  CONESTOGA = 'CONESTOGA',
  LOWBOY_RGN = 'LOWBOY_RGN',
  HOTSHOT = 'HOTSHOT',
  BOX_TRUCK = 'BOX_TRUCK',
  CONTAINER_CHASSIS = 'CONTAINER_CHASSIS',
  TANKER = 'TANKER',
  OTHER = 'OTHER',
}

/** Request body accepted by the trailers API. */
export interface CreateTrailerInput {
  unitNumber: string;
  type?: EquipmentType | null;
  vin?: string | null;
  plate?: string | null;
  year?: number | null;
  make?: string | null;
  model?: string | null;
  status?: TrailerStatus | null;
  registrationExpiration?: string | null;
  inspectionExpiration?: string | null;
}

/** Request body accepted by the trailers API. */
export interface UpdateTrailerInput {
  unitNumber?: string | null;
  type?: EquipmentType | null;
  vin?: string | null;
  plate?: string | null;
  year?: number | null;
  make?: string | null;
  model?: string | null;
  status?: TrailerStatus | null;
  registrationExpiration?: string | null;
  inspectionExpiration?: string | null;
}
