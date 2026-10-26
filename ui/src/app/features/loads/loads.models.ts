import type { Customer } from '../customers/customers.models';
import type { DocumentRecord } from '../documents/documents.models';
import type { Expense, ExpenseAllocation } from '../expenses/expenses.models';
import type { FuelTransaction } from '../fuel/fuel.models';
import type { InvoiceLineItem } from '../invoices/invoices.models';
import type { SettlementLineItem } from '../settlements/settlements.models';
import type { Trip, TripLoad, TripSegment, TripSegmentLoad, TripStop } from '../trips/trips.models';

export const LoadStatus = {
  DRAFT: 'DRAFT',
  AVAILABLE: 'AVAILABLE',
  DISPATCHED: 'DISPATCHED',
  PICKED_UP: 'PICKED_UP',
  IN_TRANSIT: 'IN_TRANSIT',
  DELIVERED: 'DELIVERED',
  INVOICED: 'INVOICED',
  PAID: 'PAID',
  CANCELLED: 'CANCELLED',
} as const;

export type LoadStatus = (typeof LoadStatus)[keyof typeof LoadStatus];

export const LoadStopType = {
  PICKUP: 'PICKUP',
  DELIVERY: 'DELIVERY',
  STOP: 'STOP',
} as const;

export type LoadStopType = (typeof LoadStopType)[keyof typeof LoadStopType];

/** JSON record returned by the API. Decimal and date values remain strings. */
export interface Load {
  id: string;
  companyId: string;
  loadNumber: string;
  customerLoadNumber?: string | null;
  poNumber?: string | null;
  rate: string;
  commodity?: string | null;
  weightLb?: string | null;
  equipmentRequired?:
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
    | null;
  estimatedRouteMiles?: string | null;
  status:
    | 'DRAFT'
    | 'AVAILABLE'
    | 'DISPATCHED'
    | 'PICKED_UP'
    | 'IN_TRANSIT'
    | 'DELIVERED'
    | 'INVOICED'
    | 'PAID'
    | 'CANCELLED';
  notes?: string | null;
  deletedAt?: string | null;
  deletedBy?: string | null;
  customerId: string;
  customer?: Customer;
  createdAt: string;
  updatedAt: string;
  loadStop_load?: LoadStop[];
  tripLoad_load?: TripLoad[];
  tripSegment_positioningForLoad?: TripSegment[];
  tripSegmentLoad_load?: TripSegmentLoad[];
  expense_load?: Expense[];
  expenseAllocation_load?: ExpenseAllocation[];
  fuelTransaction_load?: FuelTransaction[];
  invoiceLineItem_load?: InvoiceLineItem[];
  settlementLineItem_load?: SettlementLineItem[];
  document_load?: DocumentRecord[];
}

/** JSON record returned by the API. Decimal and date values remain strings. */
export interface LoadStop {
  id: string;
  companyId: string;
  sequence: number;
  type: 'PICKUP' | 'DELIVERY' | 'STOP';
  facilityName?: string | null;
  address?: string | null;
  city: string;
  state: string;
  zip?: string | null;
  appointmentStart?: string | null;
  appointmentEnd?: string | null;
  contactName?: string | null;
  contactPhone?: string | null;
  referenceNumber?: string | null;
  notes?: string | null;
  loadId: string;
  load?: Load;
  createdAt: string;
  updatedAt: string;
  tripStop_loadStop?: TripStop[];
}

export type CreateLoadStopInput = Omit<LoadStop, 'id' | 'loadId' | 'sequence'>;

export interface DispatchLoadInput {
  loadId: string;
  tripId: string;
}

export interface LoadView extends Omit<Load, 'customer'> {
  customer: string;
  broker: string;
  origin: string;
  destination: string;
  route: string;
  stopCount: number;
  pickup: string;
  delivery: string;
  equipment: string;
  miles: number;
  profit: number;
  tripId?: string;
  tripLoad?: TripLoad;
  trip?: Trip;
  truckId?: string;
  trailerId?: string | null;
  driverId?: string;
  truck: string;
  trailer: string;
  driver: string;
  dispatch: string;
  stops: LoadStop[];
  roundTrip: boolean;
}

/** Request body accepted by the loads API. */
export interface LoadStopInput {
  type: 'PICKUP' | 'DELIVERY' | 'STOP';
  facilityName?: string | null;
  address?: string | null;
  city: string;
  state: string;
  zip?: string | null;
  appointmentStart?: string | null;
  appointmentEnd?: string | null;
  contactName?: string | null;
  contactPhone?: string | null;
  referenceNumber?: string | null;
  notes?: string | null;
}

/** Request body accepted by the loads API. */
export interface CreateLoadInput {
  customerId: string;
  customerLoadNumber?: string | null;
  poNumber?: string | null;
  rate: string;
  commodity?: string | null;
  weightLb?: string | null;
  equipmentRequired?:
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
  estimatedRouteMiles?: string | null;
  status?:
    | (
        | 'DRAFT'
        | 'AVAILABLE'
        | 'DISPATCHED'
        | 'PICKED_UP'
        | 'IN_TRANSIT'
        | 'DELIVERED'
        | 'INVOICED'
        | 'PAID'
        | 'CANCELLED'
      )
    | null;
  notes?: string | null;
  stops: LoadStopInput[];
}

/** Request body accepted by the loads API. */
export interface UpdateLoadInput {
  customerId?: string | null;
  customerLoadNumber?: string | null;
  poNumber?: string | null;
  rate?: string | null;
  commodity?: string | null;
  weightLb?: string | null;
  equipmentRequired?:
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
  estimatedRouteMiles?: string | null;
  status?:
    | (
        | 'DRAFT'
        | 'AVAILABLE'
        | 'DISPATCHED'
        | 'PICKED_UP'
        | 'IN_TRANSIT'
        | 'DELIVERED'
        | 'INVOICED'
        | 'PAID'
        | 'CANCELLED'
      )
    | null;
  notes?: string | null;
  stops?: LoadStopInput[] | null;
}

export interface LoadEstimate {
  rate: string;
  loadedMiles: string;
  deadheadMiles: string;
  totalMiles: string;
  fuel: string;
  driver: string;
  other: string;
  operating: string;
  costs: string;
  profit: string;
  profitPerMile: string;
  revenuePerMile: string;
  targetProfitPerMile: string;
  minimumRate: string;
}
export interface EstimateLoadInput {
  rate: string;
  loadedMiles: string;
  deadheadMiles: string;
  fuelCostPerMile: string;
  driverCostPerMile: string;
  otherCostPerMile: string;
}
