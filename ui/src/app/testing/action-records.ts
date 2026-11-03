import { Load, LoadStatus } from '../features/loads/loads.models';
import { Trip, TripLoad, TripLoadStatus, TripStatus } from '../features/trips/trips.models';

export const actionLoad = (overrides: Partial<Load> = {}): Load => ({
  id: 'load-1', companyId: 'company-1', loadNumber: 'L-1', customerId: 'customer-1',
  rate: '1200', status: LoadStatus.DRAFT, createdAt: '', updatedAt: '',
  lifecycle: { cancel: { allowed: true, reasons: [] } }, ...overrides,
});
export const actionTrip = (overrides: Partial<Trip> = {}): Trip => ({
  id: 'trip-1', companyId: 'company-1', tripNumber: 'T-1', truckId: 'truck-1', driverId: 'driver-1',
  truck: { id: 'truck-1', companyId: 'company-1', unitNumber: '101', status: 'AVAILABLE', createdAt: '', updatedAt: '' },
  driver: { id: 'driver-1', companyId: 'company-1', firstName: 'Test', lastName: 'Driver', status: 'ACTIVE', engagementType: 'EMPLOYEE', defaultPayMethod: 'PER_MILE', defaultPayRate: '0.65', createdAt: '', updatedAt: '' },
  status: TripStatus.PLANNED, createdAt: '', updatedAt: '', tripLoad_trip: [],
  lifecycle: { cancel: { allowed: true, reasons: [] } }, ...overrides,
});
export const actionLink = (overrides: Partial<TripLoad> = {}): TripLoad => ({
  id: 'link-1', companyId: 'company-1', sequence: 1, status: TripLoadStatus.DISPATCHED,
  dispatchedAt: '', tripId: 'trip-1', loadId: 'load-1', createdAt: '', updatedAt: '',
  trip: actionTrip(), load: actionLoad({ status: LoadStatus.DISPATCHED }), ...overrides,
});
