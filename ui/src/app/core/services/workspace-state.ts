import { Injectable, inject, signal } from '@angular/core';
import * as R from '../../data-access/repositories/entities';
import { Repository } from '../../data-access/repositories/repository';
import { DriverDefaults, ProfitabilitySettings, Load } from '../../domain/models/models';
import { locationLabel } from '../../domain/utils/route';
// A private command adapter. Feature components receive only readonly signals from WorkspaceService.
function collection<T extends { id: string }>(repo: Repository<T>) {
  return Object.assign(() => repo.items(), {
    update: (change: (rows: T[]) => T[]) => repo.replaceAll(change(repo.items())),
    set: (rows: T[]) => repo.replaceAll(rows),
  });
}
@Injectable({ providedIn: 'root' })
export class WorkspaceState {
  readonly loads = collection(inject(R.LoadRepository));
  readonly loadStops = collection(inject(R.LoadStopRepository));
  readonly trips = collection(inject(R.TripRepository));
  readonly tripLoadLinks = collection(inject(R.TripLoadRepository));
  readonly tripStops = collection(inject(R.TripStopRepository));
  readonly tripSegments = collection(inject(R.TripSegmentRepository));
  readonly drivers = collection(inject(R.DriverRepository));
  readonly trucks = collection(inject(R.TruckRepository));
  readonly trailers = collection(inject(R.TrailerRepository));
  readonly expenses = collection(inject(R.ExpenseRepository));
  readonly allocations = collection(inject(R.ExpenseAllocationRepository));
  readonly fuels = collection(inject(R.FuelRepository));
  readonly customers = collection(inject(R.CustomerRepository));
  readonly vendors = collection(inject(R.VendorRepository));
  readonly invoices = collection(inject(R.InvoiceRepository));
  readonly invoiceLines = collection(inject(R.InvoiceLineItemRepository));
  readonly payments = collection(inject(R.PaymentRepository));
  readonly settlements = collection(inject(R.SettlementRepository));
  readonly settlementLines = collection(inject(R.SettlementLineItemRepository));
  readonly perDiems = collection(inject(R.PerDiemRepository));
  readonly maintenance = collection(inject(R.MaintenanceRepository));
  readonly schedules = collection(inject(R.MaintenanceScheduleRepository));
  readonly documents = collection(inject(R.DocumentRecordRepository));
  readonly expenseCategories = collection(inject(R.ExpenseCategoryRepository));
  readonly iftaQuarters = collection(inject(R.IFTAQuarterRepository));
  readonly jurisdictionMiles = collection(inject(R.TripJurisdictionMileageRepository));
  readonly inbox = collection(inject(R.InboxItemRepository));
  readonly users = collection(inject(R.UserRepository));
  company = signal({
    id: 'company-summit',
    name: 'Summit Transport LLC',
    email: 'dispatch@example.com',
    dotNumber: '2841257',
    mcNumber: '948210',
    address: '1250 Commerce Blvd, Dallas, TX',
  });
  driverDefaults = signal<DriverDefaults>({
    defaultReimbursementPercent: 100,
    defaultDeductionPercent: 100,
    complianceWarningDays: 60,
  });
  profitabilitySettings = signal<ProfitabilitySettings>({
    allocationMethod: 'ATTRIBUTABLE_MILES',
    targetProfitPerMile: 1,
    operatingCostPerMile: 0,
  });
  id(prefix: string) {
    return prefix + '_' + crypto.randomUUID();
  }
  now() {
    return new Date().toISOString();
  }
  label(
    id: string | undefined,
    kind: 'truck' | 'trailer' | 'driver' | 'customer' | 'vendor' | 'category',
  ): string {
    if (!id) return 'Unassigned';
    switch (kind) {
      case 'truck':
        return this.trucks().find((r) => r.id === id)?.name || id;
      case 'trailer':
        return this.trailers().find((r) => r.id === id)?.unitNumber || id;
      case 'driver':
        return this.drivers().find((r) => r.id === id)?.fullName || id;
      case 'customer':
        return this.customers().find((r) => r.id === id)?.name || id;
      case 'vendor':
        return this.vendors().find((r) => r.id === id)?.name || id;
      case 'category':
        return this.expenseCategories().find((r) => r.id === id)?.name || id;
    }
  }
  truckId(name: string) {
    return this.trucks().find((t) => t.name === name)?.id || name;
  }
  categoryKey(id: string | undefined): string {
    const category = this.expenseCategories().find((c) => c.id === id);
    return category?.systemKey || (category?.parentId ? this.categoryKey(category.parentId) : '');
  }
  getLoadStops(id: string) {
    return this.loadStops()
      .filter((s) => s.loadId === id)
      .sort((a, b) => a.sequence - b.sequence);
  }
  activeTripLoad(id: string) {
    return this.tripLoadLinks().find(
      (a) => a.loadId === id && a.status !== 'REMOVED' && a.status !== 'COMPLETED',
    );
  }
  loadAssignment(id: string) {
    return (
      this.activeTripLoad(id) ||
      this.tripLoadLinks().find((a) => a.loadId === id && a.status === 'COMPLETED')
    );
  }
  loadTrip(id: string) {
    return this.trips().find((t) => t.id === this.loadAssignment(id)?.tripId);
  }
  tripLoads(id: string): Load[] {
    return this.tripLoadLinks()
      .filter((a) => a.tripId === id && a.status !== 'REMOVED')
      .sort((a, b) => a.sequence - b.sequence)
      .map((a) => this.loads().find((l) => l.id === a.loadId))
      .filter((l): l is Load => !!l);
  }
  tripExpenses(id: string) {
    const ids = new Set(this.tripLoads(id).map((l) => l.id));
    return this.expenses().filter((e) => (e.loadId ? ids.has(e.loadId) : e.tripId === id));
  }
  getActiveTripForDriver(id: string) {
    return this.trips().find(
      (t) => t.driverId === id && ['DISPATCHED', 'IN_PROGRESS'].includes(t.status),
    );
  }
  isDriverAvailable(id: string) {
    return (
      this.drivers().find((d) => d.id === id)?.status === 'ACTIVE' &&
      !this.trips().some(
        (t) => t.driverId === id && ['PLANNED', 'DISPATCHED', 'IN_PROGRESS'].includes(t.status),
      )
    );
  }
  locationLabel = locationLabel;
}
