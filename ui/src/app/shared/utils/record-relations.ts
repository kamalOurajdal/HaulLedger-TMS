import { computed } from '@angular/core';
import { AuthStore } from '../../core/auth/auth-store';
import { ApiRecord } from '../../data-access/http/api-types';
import { ResourceStore } from '../../data-access/http/resource-store';
import { locationLabel } from '../../domain/utils/route';
import type { Customer } from '../../features/customers/customers.models';
import type { DocumentRecord } from '../../features/documents/documents.models';
import type { Driver, DriverDefaults } from '../../features/drivers/drivers.models';
import type { ExpenseCategory } from '../../features/expense-categories/expense-categories.models';
import type {
  AllocationMethod,
  DriverExpenseAdjustment,
  Expense,
  ExpenseAllocation,
} from '../../features/expenses/expenses.models';
import type { FuelTransaction } from '../../features/fuel/fuel.models';
import type { InboxItem } from '../../features/inbox/inbox.models';
import type { Invoice, InvoiceLineItem } from '../../features/invoices/invoices.models';
import type { Load, LoadStop, LoadView } from '../../features/loads/loads.models';
import type {
  MaintenanceRecord,
  MaintenanceSchedule,
} from '../../features/maintenance/maintenance.models';
import type { Payment } from '../../features/payments/payments.models';
import type { PerDiemEntry } from '../../features/per-diems/per-diems.models';
import type { ProfitabilitySettings } from '../../features/profitability/profitability.models';
import type {
  DriverSettlement,
  SettlementLineItem,
} from '../../features/settlements/settlements.models';
import type { Trailer } from '../../features/trailers/trailers.models';
import type { Trip, TripLoad, TripSegment, TripStop } from '../../features/trips/trips.models';
import type { Truck } from '../../features/trucks/trucks.models';
import type { Vendor } from '../../features/vendors/vendors.models';
import { financialSummary } from './financial-summary';

/** Read-only projections of a response and its included relationships. No shared record state. */
export class RecordRelations {
  constructor(
    readonly repository: ResourceStore,
    readonly auth: AuthStore,
  ) {}
  private rows<T>(key: string) {
    return computed(() => this.repository.view<T>(key));
  }
  readonly loads = this.rows<Load>('loads');
  readonly loadStops = this.rows<LoadStop>('loadStops');
  readonly trips = this.rows<Trip>('trips');
  readonly tripLoadLinks = this.rows<TripLoad>('tripLoadLinks');
  readonly tripStops = this.rows<TripStop>('tripStops');
  readonly tripSegments = this.rows<TripSegment>('tripSegments');
  readonly drivers = this.rows<Driver>('drivers');
  readonly trailers = this.rows<Trailer>('trailers');
  readonly customers = this.rows<Customer>('customers');
  readonly vendors = this.rows<Vendor>('vendors');
  readonly allocations = this.rows<ExpenseAllocation>('allocations');
  readonly fuels = this.rows<FuelTransaction>('fuels');
  readonly invoices = this.rows<Invoice>('invoices');
  readonly invoiceLines = this.rows<InvoiceLineItem>('invoiceLines');
  readonly payments = this.rows<Payment>('payments');
  readonly settlements = this.rows<DriverSettlement>('settlements');
  readonly settlementLines = this.rows<SettlementLineItem>('settlementLines');
  readonly perDiems = this.rows<PerDiemEntry>('perDiems');
  readonly maintenance = this.rows<MaintenanceRecord>('maintenance');
  readonly schedules = this.rows<MaintenanceSchedule>('schedules');
  readonly documents = this.rows<DocumentRecord>('documents');
  readonly expenseCategories = this.rows<ExpenseCategory>('expenseCategories');
  readonly inbox = this.rows<InboxItem>('inbox');
  readonly driverExpenseAdjustments = this.rows<DriverExpenseAdjustment>(
    'driverExpenseAdjustments',
  );
  readonly expenses = computed(() =>
    this.repository.view<Expense>('expenses').map((e) => ({
      ...e,
      category: this.label(e.categoryId, 'category'),
      vendor: this.label(e.vendorId, 'vendor'),
      truck: this.label(e.truckId, 'truck'),
      load: this.loadLabel(e.loadId),
      trip: this.tripLabel(e.tripId),
      receipt:
        e.document_expense?.length || this.documents().some((d) => d.expenseId === e.id)
          ? 'Available'
          : 'Missing',
      status: e.deletedAt ? 'ARCHIVED' : 'RECORDED',
    })),
  );
  readonly trucks = computed(() =>
    this.repository.view<Truck>('trucks').map((t) => {
      const f = this.entityFinance('truck', t.id);
      return {
        ...t,
        revenue: f.revenue,
        expenses: f.expenses + f.driverCost + f.operatingCost,
        profit: f.profit,
        miles: f.totalMiles,
        driver: this.label(
          this.trips().find(
            (x) =>
              x.truckId === t.id && this.activeTripStatuses().includes(x.status as 'DISPATCHED'),
          )?.driverId,
          'driver',
        ),
      };
    }),
  );
  readonly company = computed(() => ({
    id: '',
    name: '',
    email: '',
    dotNumber: '',
    mcNumber: '',
    address: '',
    ...this.auth.company(),
  }));
  readonly driverDefaults = computed<DriverDefaults>(() => ({
    defaultReimbursementPercent: this.auth.company()?.defaultReimbursementPercent ?? '100',
    defaultDeductionPercent: this.auth.company()?.defaultDeductionPercent ?? '100',
    complianceWarningDays: this.auth.company()?.complianceWarningDays ?? 60,
  }));
  readonly profitabilitySettings = computed<ProfitabilitySettings>(() => ({
    defaultAllocationMethod: (this.auth.company()?.defaultAllocationMethod ??
      'ATTRIBUTABLE_MILES') as AllocationMethod,
    targetProfitPerMile: this.auth.company()?.targetProfitPerMile ?? '1',
    operatingCostPerMile: this.auth.company()?.operatingCostPerMile ?? '0',
  }));
  locationLabel = locationLabel;
  loadLabel(id?: string | null) {
    return !id
      ? '—'
      : (this.repository.all<Load>('loads').find((l) => l.id === id)?.loadNumber ?? '—');
  }
  tripLabel(id?: string | null) {
    return !id
      ? '—'
      : (this.repository.all<Trip>('trips').find((t) => t.id === id)?.tripNumber ?? '—');
  }
  invoiceLabel(id?: string | null) {
    return !id
      ? '—'
      : (this.repository.all<Invoice>('invoices').find((i) => i.id === id)?.invoiceNumber ?? '—');
  }
  settlementLabel(id?: string | null) {
    return !id
      ? '—'
      : (this.repository.all<DriverSettlement>('settlements').find((s) => s.id === id)
          ?.settlementNumber ?? '—');
  }
  id(prefix: string) {
    return prefix + '_' + crypto.randomUUID();
  }
  label(
    id: string | null | undefined,
    kind: 'truck' | 'trailer' | 'driver' | 'customer' | 'vendor' | 'category',
  ): string {
    if (!id) return 'Unassigned';
    const keys = {
      truck: ['trucks', 'unitNumber'],
      trailer: ['trailers', 'unitNumber'],
      driver: ['drivers', 'firstName'],
      customer: ['customers', 'name'],
      vendor: ['vendors', 'name'],
      category: ['expenseCategories', 'name'],
    } as const;
    const [key, field] = keys[kind];
    const row = this.repository.all<ApiRecord>(key).find((r) => r['id'] === id);
    return kind === 'driver' && row
      ? [row['firstName'], row['lastName']].join(' ')
      : (row?.[field] ?? '—');
  }
  truckId(value: string) {
    return this.trucks().find((t) => t.unitNumber === value)?.id ?? value;
  }
  categoryKey(id: string | null | undefined): string {
    const c = this.expenseCategories().find((c) => c.id === id);
    return c?.systemKey ?? (c?.parentId ? this.categoryKey(c.parentId) : '');
  }
  getLoadStops(id: string) {
    return this.loadStops()
      .filter((s) => s.loadId === id)
      .sort((a, b) => a.sequence - b.sequence);
  }
  activeTripLoad(id: string) {
    return this.tripLoadLinks().find(
      (l) => l.loadId === id && !['REMOVED', 'COMPLETED'].includes(l.status),
    );
  }
  loadAssignment(id: string) {
    return (
      this.activeTripLoad(id) ??
      this.tripLoadLinks().find((l) => l.loadId === id && l.status === 'COMPLETED')
    );
  }
  loadTrip(id: string) {
    return this.trips().find((t) => t.id === this.loadAssignment(id)?.tripId);
  }
  tripLoads(id: string) {
    return this.tripLoadLinks()
      .filter((l) => l.tripId === id && l.status !== 'REMOVED')
      .sort((a, b) => a.sequence - b.sequence)
      .flatMap((l) => this.repository.all<Load>('loads').filter((r) => r.id === l.loadId));
  }
  tripExpenses(id: string) {
    const ids = this.tripLoads(id).map((l) => l.id);
    return this.expenses().filter((e) => e.tripId === id || (!!e.loadId && ids.includes(e.loadId)));
  }
  getActiveTripForDriver(id: string) {
    return this.trips().find(
      (t) => t.driverId === id && ['PLANNED', 'DISPATCHED', 'IN_PROGRESS'].includes(t.status),
    );
  }
  isDriverAvailable(id: string) {
    return (
      this.drivers().find((d) => d.id === id)?.status === 'ACTIVE' &&
      !this.getActiveTripForDriver(id)
    );
  }
  estimatedDeadhead(_origin: string, _destination: string) {
    return 0;
  }
  estimatedDeadheadToLoad(_tripId: string, _loadId: string) {
    return 0;
  }
  paidAmount(id: string) {
    return Number(
      this.repository.all<ApiRecord>('invoices').find((i) => i['id'] === id)?.['paidAmount'] ?? 0,
    );
  }
  balance(id: string) {
    return Number(
      this.repository.all<ApiRecord>('invoices').find((i) => i['id'] === id)?.['balance'] ?? 0,
    );
  }
  getDriver(id: string) {
    return this.repository.all<Driver>('drivers').find((d) => d.id === id);
  }
  activeTripStatuses() {
    return ['PLANNED', 'DISPATCHED', 'IN_PROGRESS'] as const;
  }
  getCurrentTruckForDriver(id: string) {
    return this.getActiveTripForDriver(id)?.truckId;
  }
  getCurrentTrailerForDriver(id: string) {
    return this.getActiveTripForDriver(id)?.trailerId;
  }
  getDriverTrips(id: string) {
    return this.trips().filter((t) => t.driverId === id);
  }
  getDriverLoads(id: string) {
    return this.loads().filter((l) => this.loadTrip(l.id)?.driverId === id);
  }
  expenseAdjustment(expense: { id: string }) {
    return this.driverExpenseAdjustments().find(
      (a) => a.expenseId === expense.id && a.type !== 'NONE',
    );
  }
  paymentInvoices(paymentId: string) {
    return this.repository
      .all<import('../../features/payments/payments.models').PaymentAllocation>(
        'paymentAllocations',
      )
      .filter((a) => a.paymentId === paymentId);
  }
  getDriverExpenses(id: string) {
    return this.expenses().filter((e) => e.driverId === id);
  }
  getDriverSettlements(id: string) {
    return this.settlements().filter((s) => s.driverId === id);
  }
  getDriverPerDiems(id: string) {
    return this.perDiems().filter((p) => p.driverId === id);
  }
  getDriverDocuments(id: string) {
    return this.documents().filter(
      (d) =>
        this.getDriverTrips(id).some((t) => t.id === d.tripId) ||
        this.getDriverLoads(id).some((l) => l.id === d.loadId),
    );
  }
  driverMonthStats(id: string) {
    const row = this.repository.financials()['driver-stats:' + id] ?? {};
    return {
      trips: Number(row['trips'] ?? 0),
      loads: Number(row['loads'] ?? 0),
      miles: Number(row['miles'] ?? 0),
      grossPay: Number(row['grossPay'] ?? 0),
      reimbursements: Number(row['reimbursements'] ?? 0),
      deductions: Number(row['deductions'] ?? 0),
      perDiem: Number(row['perDiem'] ?? 0),
    };
  }
  driverCurrentPeriod(id: string) {
    const row = this.repository.financials()['driver-period:' + id] ?? {};
    return {
      loadPay: Number(row['loadPay'] ?? 0),
      reimbursements: Number(row['reimbursements'] ?? 0),
      perDiem: Number(row['perDiem'] ?? 0),
      bonuses: Number(row['bonuses'] ?? 0),
      deductions: Number(row['deductions'] ?? 0),
      estimatedNet: Number(row['estimatedNet'] ?? 0),
    };
  }
  driverActivity(id: string) {
    return this.getDriverTrips(id).map((t) => ({
      date: t.createdAt,
      title: 'Trip ' + t.tripNumber,
      detail: this.label(t.truckId, 'truck'),
      icon: 'pi-directions',
    }));
  }
  loadFinance(id: string) {
    return financialSummary(this.repository.financials()['load:' + id]);
  }
  tripFinance(id: string) {
    return financialSummary(this.repository.financials()['trip:' + id]);
  }
  companyFinance() {
    return financialSummary(this.repository.financials()['company']);
  }
  entityFinance(kind: 'truck' | 'trailer' | 'driver', id: string) {
    return financialSummary(this.repository.financials()[kind + ':' + id]);
  }
  reconciliation(id: string) {
    const f = this.tripFinance(id);
    return {
      loadProfit: Number(f['loadProfit'] ?? 0),
      tripProfit: f.profit,
      unallocatedCost: f.unallocatedCost ?? 0,
      difference: Number(f['reconciliationDifference'] ?? 0),
    };
  }
  getLoads() {
    return this.loads();
  }
  getTrips() {
    return this.trips();
  }
  loadView(load: Load): LoadView {
    const stops = this.getLoadStops(load.id);
    const first = stops[0];
    const last = stops.at(-1);
    const locations = stops.map((stop) => `${stop.city}, ${stop.state}`);
    const route =
      locations.length > 4
        ? `${locations[0]} → ${locations.length - 2} stops → ${locations.at(-1)}`
        : locations.join(' → ');
    const assignment = this.loadAssignment(load.id);
    const trip = this.trips().find((candidate) => candidate.id === assignment?.tripId);
    const finance = this.loadFinance(load.id);
    return {
      ...load,
      customer: this.label(load.customerId, 'customer'),
      broker: this.label(load.customerId, 'customer'),
      origin: first ? `${first.city}, ${first.state}` : 'Route not set',
      destination: last ? `${last.city}, ${last.state}` : 'Route not set',
      route,
      stopCount: stops.length,
      pickup: first?.appointmentStart || '',
      delivery: last?.appointmentStart || '',
      equipment: load.equipmentRequired || 'Other',
      miles: Number(load.estimatedRouteMiles ?? 0),
      profit: finance.profit,
      tripId: trip?.id,
      tripLoad: assignment,
      trip,
      truckId: trip?.truckId,
      trailerId: trip?.trailerId,
      driverId: trip?.driverId,
      truck: this.label(trip?.truckId, 'truck'),
      trailer: this.label(trip?.trailerId, 'trailer'),
      driver: this.label(trip?.driverId, 'driver'),
      dispatch: trip ? `${trip.tripNumber} · ${this.label(trip.truckId, 'truck')}` : '',
      stops,
      roundTrip: !!first && !!last && first.city === last.city && first.state === last.state,
    };
  }
  loadRows() {
    return this.loads().map((load) => this.loadView(load));
  }
}
