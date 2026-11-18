import type { RecordState } from '../../domain/models/record-state';
import type { DocumentRecord } from '../documents/documents.models';
import type { Driver } from '../drivers/drivers.models';
import type { Expense } from '../expenses/expenses.models';
import type { FuelTransaction } from '../fuel/fuel.models';
import type { Load } from '../loads/loads.models';
import type { PerDiemEntry } from '../per-diems/per-diems.models';
import type { FinancialSummary } from '../profitability/profitability.models';
import type { Trailer } from '../trailers/trailers.models';
import type { Truck } from '../trucks/trucks.models';

export enum TripStatus {
  PLANNED = 'PLANNED',
  IN_PROGRESS = 'IN_PROGRESS',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
}

export enum Tripscope {
  AVAILABLE = 'available',
  IN_PROGRESS = 'in-progress',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
}

export enum TripLoadStatus {
  ASSIGNED = 'ASSIGNED',
  DISPATCHED = 'DISPATCHED',
  IN_PROGRESS = 'IN_PROGRESS',
  COMPLETED = 'COMPLETED',
  REMOVED = 'REMOVED',
}

export enum TripLoadOutcome {
  DELIVERED = 'DELIVERED',
  NOT_PICKED_UP = 'NOT_PICKED_UP',
}
export interface LoadCompletionOutcome {
  loadId: string;
  outcome: TripLoadOutcome;
}
export interface TripCorrectionPreview {
  effects: string[];
  previousEarnings: { driverId: string; amount: string; description: string }[];
  earnings: { driverId: string; amount: string; description: string }[];
}

export enum TripExecutionMode {
  START = 'START',
  COMPLETE = 'COMPLETE',
}

/** JSON record returned by the API. Decimal and date values remain strings. */
export interface TripLoad {
  id: string;
  companyId: string;
  sequence: number;
  status: TripLoadStatus;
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
export interface Trip extends RecordState {
  financials?: Partial<Record<keyof FinancialSummary, string | number | null>>;
  actualMiles?: string | null;
  loadedMiles?: string | null;
  deadheadPercentage?: string | null;
  deadheadMiles?: string | null;
  id: string;
  companyId: string;
  tripNumber: string;
  startedAt?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  startOdometer?: string | null;
  endOdometer?: string | null;
  status: TripStatus;
  notes?: string | null;
  truckId: string | null;
  truck?: Truck | null;
  driverId: string | null;
  driver?: Driver | null;
  trailerId?: string | null;
  trailer?: Trailer | null;
  createdAt: string;
  updatedAt: string;
  loadCount?: number;
  tripLoad_trip?: TripLoad[];
  expense_trip?: Expense[];
  fuelTransaction_trip?: FuelTransaction[];
  perDiemEntry_trip?: PerDiemEntry[];
  document_trip?: DocumentRecord[];
}

/** Request body accepted by the trips API. */
export interface CreateTripInput {
  truckId?: string | null;
  driverId?: string | null;
  trailerId?: string;
  status?: TripStatus;
  startDate?: string;
  endDate?: string;
  startOdometer?: string;
  endOdometer?: string;
  deadheadMiles?: string | null;
  loadIds?: string[];
  confirmDelivered?: boolean;
  notes?: string;
}
export interface UpdateTripInput extends Partial<
  Omit<CreateTripInput, 'startDate' | 'endDate' | 'confirmDelivered'>
> {
  startDate?: string | null;
  endDate?: string | null;
  expectedUpdatedAt?: string;
  removeTrailer?: boolean;
}
export interface StartTripInput {
  startDate?: string;
  startOdometer?: string;
}
export interface CompleteTripInput {
  loadOutcomes: LoadCompletionOutcome[];
  expectedUpdatedAt?: string;
  endDate: string;
  endOdometer: string;
  deadheadMiles?: string | null;
}
