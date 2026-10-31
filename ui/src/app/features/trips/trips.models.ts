import type { LifecycleRecord } from '../../domain/models/lifecycle';
import type { DocumentRecord } from '../documents/documents.models';
import type { Driver } from '../drivers/drivers.models';
import type { Expense } from '../expenses/expenses.models';
import type { FuelTransaction } from '../fuel/fuel.models';
import type { Load } from '../loads/loads.models';
import type { PerDiemEntry } from '../per-diems/per-diems.models';
import type { Trailer } from '../trailers/trailers.models';
import type { Truck } from '../trucks/trucks.models';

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

/** JSON record returned by the API. Decimal and date values remain strings. */
export interface TripLoad {
  id: string;
  companyId: string;
  sequence: number;
  status: 'ASSIGNED' | 'DISPATCHED' | 'IN_PROGRESS' | 'COMPLETED' | 'REMOVED';
  dispatchedAt: string;
  executionStartedAt?: string | null;
  tripId: string;
  trip?: Trip;
  loadId: string;
  load?: Load;
  createdAt: string;
  updatedAt: string;
}

/** JSON record returned by the API. Decimal and date values remain strings. */
export interface Trip extends LifecycleRecord {
  financials?: Record<string, any>;
  actualMiles?: string | null;
  id: string;
  companyId: string;
  tripNumber: string;
  startDate?: string | null;
  endDate?: string | null;
  startOdometer?: string | null;
  endOdometer?: string | null;
  status: 'PLANNED' | 'DISPATCHED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
  notes?: string | null;
  truckId: string;
  truck?: Truck;
  driverId: string;
  driver?: Driver;
  trailerId?: string | null;
  trailer?: Trailer | null;
  createdAt: string;
  updatedAt: string;
  tripLoad_trip?: TripLoad[];
  expense_trip?: Expense[];
  fuelTransaction_trip?: FuelTransaction[];
  perDiemEntry_trip?: PerDiemEntry[];
  document_trip?: DocumentRecord[];
}

/** Request body accepted by the trips API. */
export interface CreateTripInput {
  truckId: string;
  driverId: string;
  trailerId?: string;
  startDate?: string;
  notes?: string;
}
export interface UpdateTripInput extends Partial<CreateTripInput> {
  status?: 'PLANNED' | 'DISPATCHED' | 'CANCELLED';
}
export interface StartTripInput {
  startDate?: string;
  startOdometer?: string;
}
export interface CompleteTripInput {
  endDate: string;
  endOdometer: string;
}
