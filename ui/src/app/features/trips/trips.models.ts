import type { DocumentRecord } from '../documents/documents.models';
import type { Driver } from '../drivers/drivers.models';
import type { Expense } from '../expenses/expenses.models';
import type { FuelTransaction } from '../fuel/fuel.models';
import type { Load, LoadStop } from '../loads/loads.models';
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
  tripId: string;
  trip?: Trip;
  loadId: string;
  load?: Load;
  createdAt: string;
  updatedAt: string;
}

/** JSON record returned by the API. Decimal and date values remain strings. */
export interface Trip {
  actualStartDate?: string | null;
  actualEndDate?: string | null;
  id: string;
  companyId: string;
  tripNumber: string;
  startLocation?: string | null;
  endLocation?: string | null;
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
  tripStop_trip?: TripStop[];
  tripSegment_trip?: TripSegment[];
  expense_trip?: Expense[];
  fuelTransaction_trip?: FuelTransaction[];
  perDiemEntry_trip?: PerDiemEntry[];
  document_trip?: DocumentRecord[];
}

/** JSON record returned by the API. Decimal and date values remain strings. */
export interface TripStop {
  id: string;
  companyId: string;
  type: 'TRIP_START' | 'LOAD_STOP' | 'TRIP_END' | 'FUEL' | 'BREAK' | 'OTHER';
  plannedSequence: number;
  actualSequence?: number | null;
  location: string;
  plannedArrival?: string | null;
  plannedDeparture?: string | null;
  actualArrival?: string | null;
  actualDeparture?: string | null;
  status?: string | null;
  tripId: string;
  trip?: Trip;
  loadStopId?: string | null;
  loadStop?: LoadStop | null;
  createdAt: string;
  updatedAt: string;
  tripSegment_fromTripStop?: TripSegment[];
  tripSegment_toTripStop?: TripSegment[];
}

/** JSON record returned by the API. Decimal and date values remain strings. */
export interface TripSegment {
  id: string;
  companyId: string;
  plannedMiles: string;
  actualMiles?: string | null;
  plannedMilesSource: 'ROUTE_ESTIMATE' | 'MANUAL' | 'ECU_ODOMETER' | 'ELD_GPS' | 'DRIVER_ODOMETER';
  actualMilesSource?:
    'ROUTE_ESTIMATE' | 'MANUAL' | 'ECU_ODOMETER' | 'ELD_GPS' | 'DRIVER_ODOMETER' | null;
  movementType: 'EMPTY' | 'LOADED' | 'BOBTAIL' | 'PERSONAL' | 'OTHER';
  tripId: string;
  trip?: Trip;
  fromTripStopId: string;
  fromTripStop?: TripStop;
  toTripStopId: string;
  toTripStop?: TripStop;
  positioningForLoadId?: string | null;
  positioningForLoad?: Load | null;
  createdAt: string;
  updatedAt: string;
  tripSegmentLoad_tripSegment?: TripSegmentLoad[];
}

/** JSON record returned by the API. Decimal and date values remain strings. */
export interface TripSegmentLoad {
  id: string;
  companyId: string;
  allocationPercent?: string | null;
  tripSegmentId: string;
  tripSegment?: TripSegment;
  loadId: string;
  load?: Load;
  createdAt: string;
  updatedAt: string;
}

/** Request body accepted by the trips API. */
export interface CreateTripInput {
  truckId: string;
  driverId: string;
  trailerId?: string | null;
  startLocation: string;
  endLocation?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  startOdometer?: string | null;
  endOdometer?: string | null;
  notes?: string | null;
}

/** Request body accepted by the trips API. */
export interface UpdateTripInput {
  truckId?: string | null;
  driverId?: string | null;
  trailerId?: string | null;
  startLocation?: string | null;
  endLocation?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  startOdometer?: string | null;
  endOdometer?: string | null;
  notes?: string | null;
  status?: ('PLANNED' | 'DISPATCHED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED') | null;
  actualStartDate?: string | null;
  actualEndDate?: string | null;
}
