import { WorkspaceService } from '../../core/services/workspace.service';
import { Trip, FuelTransaction, Invoice, MaintenanceRecord } from '../../core/models/models';
export const tripRow = (data: WorkspaceService, t: Trip) => {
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
export const fuelRow = (data: WorkspaceService, f: FuelTransaction) => ({
  ...f,
  truck: data.label(f.truckId, 'truck'),
  driver: data.label(f.driverId, 'driver'),
  location: f.city + ', ' + (f.state || 'State missing'),
  vendor: data.label(f.vendorId, 'vendor'),
});
export const invoiceRow = (data: WorkspaceService, i: Invoice) => ({
  ...i,
  customer: data.label(i.customerId, 'customer'),
  paid: data.paidAmount(i.id),
  balance: data.balance(i.id),
});
export const maintenanceRow = (data: WorkspaceService, m: MaintenanceRecord) => ({
  ...m,
  equipment: m.truckId ? data.label(m.truckId, 'truck') : data.label(m.trailerId, 'trailer'),
});
