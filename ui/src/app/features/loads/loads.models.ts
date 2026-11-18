import type { RecordState } from '../../domain/models/record-state';
import type { Customer } from '../customers/customers.models';
import type { DocumentRecord } from '../documents/documents.models';
import type { InvoiceLineItem } from '../invoices/invoices.models';
import type { SettlementLineItem } from '../settlements/settlements.models';
import type { EquipmentType } from '../trailers/trailers.models';
import type { Trip, TripLoad } from '../trips/trips.models';

export enum LoadStatus {
  DRAFT = 'DRAFT',
  AVAILABLE = 'AVAILABLE',
  DISPATCHED = 'DISPATCHED',
  PICKED_UP = 'PICKED_UP',
  IN_TRANSIT = 'IN_TRANSIT',
  DELIVERED = 'DELIVERED',
  INVOICED = 'INVOICED',
  PAID = 'PAID',
  CANCELLED = 'CANCELLED',
}

export enum LoadStopType {
  PICKUP = 'PICKUP',
  DELIVERY = 'DELIVERY',
  STOP = 'STOP',
}

export enum Loadscope {
  AVAILABLE = 'available',
  HISTORICAL_ASSIGNABLE = 'historical-assignable',
  INVOICE_ELIGIBLE = 'invoice-eligible',
}

/** JSON record returned by the API. Decimal and date values remain strings. */
export interface Load extends RecordState {
  id: string;
  companyId: string;
  loadNumber: string;
  customerLoadNumber?: string | null;
  poNumber?: string | null;
  rate: string;
  commodity?: string | null;
  weightLb?: string | null;
  equipmentRequired?: EquipmentType | null;
  estimatedRouteMiles?: string | null;
  readonly rpm?: string | null;
  status: LoadStatus;
  deliveredAt?: string | null;
  notes?: string | null;
  customerId: string;
  customer?: Customer;
  createdAt: string;
  updatedAt: string;
  loadStop_load?: LoadStop[];
  assignment?: TripLoad | null;
  canInvoice?: boolean;
  invoiceLineItem_load?: InvoiceLineItem[];
  settlementLineItem_load?: SettlementLineItem[];
  document_load?: DocumentRecord[];
}

/** JSON record returned by the API. Decimal and date values remain strings. */
export interface LoadStop {
  id: string;
  companyId: string;
  sequence: number;
  type: LoadStopType;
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
  tripId?: string;
  tripLoad?: TripLoad;
  trip?: Trip;
  truckId?: string | null;
  trailerId?: string | null;
  driverId?: string | null;
  truck: string;
  trailer: string;
  driver: string;
  dispatch: string;
  stops: LoadStop[];
  roundTrip: boolean;
}

/** Request body accepted by the loads API. */
export interface LoadStopInput {
  type: LoadStopType;
  facilityName?: string | null;
  address?: string | null;
  city: string;
  state: string;
  zip?: string | null;
  appointmentStart?: Date | null;
  appointmentEnd?: Date | null;
  contactName?: string | null;
  contactPhone?: string | null;
  referenceNumber?: string | null;
  notes?: string | null;
}

/** Request body accepted by the loads API. */
export interface CreateLoadInput {
  sourceInboxId?: string;
  customerId: string;
  customerLoadNumber?: string | null;
  poNumber?: string | null;
  rate: number;
  commodity?: string | null;
  weightLb?: number | null;
  equipmentRequired?: EquipmentType | null;
  estimatedRouteMiles?: number | null;
  status?: LoadStatus | null;
  deliveredAt?: string;
  notes?: string | null;
  stops: LoadStopInput[];
}

/** Request body accepted by the loads API. */
export interface UpdateLoadInput {
  expectedUpdatedAt?: string;
  customerId?: string | null;
  customerLoadNumber?: string | null;
  poNumber?: string | null;
  rate?: number | null;
  commodity?: string | null;
  weightLb?: number | null;
  equipmentRequired?: EquipmentType | null;
  estimatedRouteMiles?: number | null;
  status?: LoadStatus | null;
  deliveredAt?: string;
  notes?: string | null;
  stops?: LoadStopInput[] | null;
}
