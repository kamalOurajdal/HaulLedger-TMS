import { FuelTransaction } from '../../features/fuel/fuel.models';
import { Invoice } from '../../features/invoices/invoices.models';
import { MaintenanceRecord } from '../../features/maintenance/maintenance.models';
import { Trip } from '../../features/trips/trips.models';
import { RecordRelations } from './record-relations';
export const tripRow = (data: RecordRelations, t: Trip) => {
  const f = data.tripFinance(t.id);
  return {
    ...t,
    startLocation: data.locationLabel(t.startLocation),
    endLocation: data.locationLabel(t.endLocation),
    ...f,
    truck: data.label(t.truckId, 'truck'),
    trailer: data.label(t.trailerId, 'trailer'),
    driver: data.label(t.driverId, 'driver'),
    loadCount: data.tripLoads(t.id).length,
    cost: f.expenses + f.operatingCost + f.driverCost,
  };
};
export const fuelRow = (data: RecordRelations, f: FuelTransaction) => ({
  ...f,
  trip: data.tripLabel(f.tripId),
  load: data.loadLabel(f.loadId),
  truck: data.label(f.truckId, 'truck'),
  driver: data.label(f.driverId, 'driver'),
  location: f.city + ', ' + (f.state || 'State missing'),
  vendor: data.label(f.vendorId, 'vendor'),
});
export const invoiceRow = (data: RecordRelations, i: Invoice) => ({
  ...i,
  customer: data.label(i.customerId, 'customer'),
  paid: data.paidAmount(i.id),
  balance: data.balance(i.id),
});
export const maintenanceRow = (data: RecordRelations, m: MaintenanceRecord) => ({
  ...m,
  vendor: data.label(m.vendorId, 'vendor'),
  expense: m.expenseId ? 'View expense' : '',
  equipment: m.truckId ? data.label(m.truckId, 'truck') : data.label(m.trailerId, 'trailer'),
});
