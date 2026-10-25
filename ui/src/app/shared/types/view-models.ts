import { Load, LoadStop, Trip, TripLoad, Expense, Truck } from '../../domain/models/models';
export interface LoadView extends Load {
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
  trailerId?: string;
  driverId?: string;
  truck: string;
  trailer: string;
  driver: string;
  dispatch: string;
  stops: LoadStop[];
  roundTrip: boolean;
}
export interface TruckView extends Truck {
  driver: string;
  revenue: number;
  expenses: number;
  profit: number;
  miles: number;
}
export interface ExpenseView extends Expense {
  /** Presentation fields resolved from category/vendor/entity IDs by the store. */
  category: string;
  vendor: string;
  truck: string;
  load: string;
  receipt: string;
}
