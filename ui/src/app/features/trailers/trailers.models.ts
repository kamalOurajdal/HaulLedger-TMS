import type { Expense } from '../expenses/expenses.models';
import type { MaintenanceRecord, MaintenanceSchedule } from '../maintenance/maintenance.models';
import type { Trip } from '../trips/trips.models';
export const TrailerStatus = {
  AVAILABLE: 'AVAILABLE',
  IN_TRANSIT: 'IN_TRANSIT',
  MAINTENANCE: 'MAINTENANCE',
  OUT_OF_SERVICE: 'OUT_OF_SERVICE',
} as const;

export type TrailerStatus = (typeof TrailerStatus)[keyof typeof TrailerStatus];

/** JSON record returned by the API. Decimal and date values remain strings. */
export interface Trailer {
  id: string;
  companyId: string;
  unitNumber: string;
  type:
    | 'CONESTOGA'
    | 'LOWBOY_RGN'
    | 'HOTSHOT'
    | 'BOX_TRUCK'
    | 'CONTAINER_CHASSIS'
    | 'TANKER'
    | 'DRY_VAN'
    | 'REEFER'
    | 'FLATBED'
    | 'STEP_DECK'
    | 'POWER_ONLY'
    | 'OTHER';
  vin?: string | null;
  plate?: string | null;
  year?: number | null;
  make?: string | null;
  model?: string | null;
  status: 'AVAILABLE' | 'IN_TRANSIT' | 'MAINTENANCE' | 'OUT_OF_SERVICE';
  registrationExpiration?: string | null;
  inspectionExpiration?: string | null;
  createdAt: string;
  updatedAt: string;
  trip_trailer?: Trip[];
  expense_trailer?: Expense[];
  maintenanceRecord_trailer?: MaintenanceRecord[];
  maintenanceSchedule_trailer?: MaintenanceSchedule[];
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
} as const;

export type EquipmentType = (typeof EquipmentType)[keyof typeof EquipmentType];

/** Request body accepted by the trailers API. */
export interface CreateTrailerInput {
  unitNumber: string;
  type?:
    | (
        | 'CONESTOGA'
        | 'LOWBOY_RGN'
        | 'HOTSHOT'
        | 'BOX_TRUCK'
        | 'CONTAINER_CHASSIS'
        | 'TANKER'
        | 'DRY_VAN'
        | 'REEFER'
        | 'FLATBED'
        | 'STEP_DECK'
        | 'POWER_ONLY'
        | 'OTHER'
      )
    | null;
  vin?: string | null;
  plate?: string | null;
  year?: number | null;
  make?: string | null;
  model?: string | null;
  status?: ('AVAILABLE' | 'IN_TRANSIT' | 'MAINTENANCE' | 'OUT_OF_SERVICE') | null;
  registrationExpiration?: string | null;
  inspectionExpiration?: string | null;
}

/** Request body accepted by the trailers API. */
export interface UpdateTrailerInput {
  unitNumber?: string | null;
  type?:
    | (
        | 'CONESTOGA'
        | 'LOWBOY_RGN'
        | 'HOTSHOT'
        | 'BOX_TRUCK'
        | 'CONTAINER_CHASSIS'
        | 'TANKER'
        | 'DRY_VAN'
        | 'REEFER'
        | 'FLATBED'
        | 'STEP_DECK'
        | 'POWER_ONLY'
        | 'OTHER'
      )
    | null;
  vin?: string | null;
  plate?: string | null;
  year?: number | null;
  make?: string | null;
  model?: string | null;
  status?: ('AVAILABLE' | 'IN_TRANSIT' | 'MAINTENANCE' | 'OUT_OF_SERVICE') | null;
  registrationExpiration?: string | null;
  inspectionExpiration?: string | null;
}
