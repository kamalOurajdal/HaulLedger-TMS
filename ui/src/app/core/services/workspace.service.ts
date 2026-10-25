import { Injectable, inject, computed } from '@angular/core';
import { WorkspaceRepository } from '../../data-access/http/workspace.repository';
import {
  ApiRecord,
  financialSummary,
  decimalString,
  compact,
  iso,
  mapRecord,
} from '../../data-access/http/dto-mappers';
import * as D from '../../data-access/http/command-mappers';
import { AuthStore } from '../auth/auth-store';
import * as M from '../../domain/models/models';
import type { Load, LoadView } from '../../domain/models/models';
import { CreateTripInput } from '../../domain/models/commands';
import { locationLabel } from '../../domain/utils/route';
export { money } from '../../domain/utils/money';
@Injectable({ providedIn: 'root' })
export class WorkspaceService {
  readonly repository = inject(WorkspaceRepository);
  readonly auth = inject(AuthStore);
  private rows<T>(key: string) {
    return computed(() => this.repository.view<T>(key));
  }
  readonly loads = this.rows<M.Load>('loads');
  readonly loadStops = this.rows<M.LoadStop>('loadStops');
  readonly trips = this.rows<M.Trip>('trips');
  readonly tripLoadLinks = this.rows<M.TripLoad>('tripLoadLinks');
  readonly tripStops = this.rows<M.TripStop>('tripStops');
  readonly tripSegments = this.rows<M.TripSegment>('tripSegments');
  readonly drivers = this.rows<M.Driver>('drivers');
  readonly trailers = this.rows<M.Trailer>('trailers');
  readonly customers = this.rows<M.Customer>('customers');
  readonly vendors = this.rows<M.Vendor>('vendors');
  readonly allocations = this.rows<M.ExpenseAllocation>('allocations');
  readonly fuels = this.rows<M.FuelTransaction>('fuels');
  readonly invoices = this.rows<M.Invoice & { paidAmount: number; balance: number }>('invoices');
  readonly invoiceLines = this.rows<M.InvoiceLineItem>('invoiceLines');
  readonly payments = this.rows<M.Payment>('payments');
  readonly settlements = this.rows<M.DriverSettlement>('settlements');
  readonly settlementLines = this.rows<M.SettlementLineItem>('settlementLines');
  readonly perDiems = this.rows<M.PerDiemEntry>('perDiems');
  readonly maintenance = this.rows<M.MaintenanceRecord>('maintenance');
  readonly schedules = this.rows<M.MaintenanceSchedule>('schedules');
  readonly documents = this.rows<M.DocumentRecord>('documents');
  readonly expenseCategories = this.rows<M.ExpenseCategory>('expenseCategories');
  readonly iftaQuarters = this.rows<M.IFTAQuarter>('iftaQuarters');
  readonly jurisdictionMiles = this.rows<M.TripJurisdictionMileage>('jurisdictionMiles');
  readonly inbox = this.rows<M.InboxItem>('inbox');
  readonly users = computed(() =>
    this.auth.user()
      ? [{ ...this.auth.user()!, phone: '', isActive: true } as unknown as M.User]
      : [],
  );
  readonly driverExpenseAdjustments = this.rows<M.DriverExpenseAdjustment>(
    'driverExpenseAdjustments',
  );
  readonly expenses = computed(() =>
    this.repository.view<M.Expense>('expenses').map((e) => ({
      ...e,
      category: this.label(e.categoryId, 'category'),
      vendor: this.label(e.vendorId, 'vendor'),
      truck: this.label(e.truckId, 'truck'),
      load: this.loadLabel(e.loadId),
      trip: this.tripLabel(e.tripId),
      receipt: e.receiptDocumentId ? 'Available' : 'Missing',
    })),
  );
  readonly trucks = computed(() =>
    this.repository.view<M.Truck>('trucks').map((t) => {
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
  readonly driverDefaults = computed<M.DriverDefaults>(() => ({
    defaultReimbursementPercent: Number(this.auth.company()?.defaultReimbursementPercent ?? 100),
    defaultDeductionPercent: Number(this.auth.company()?.defaultDeductionPercent ?? 100),
    complianceWarningDays: this.auth.company()?.complianceWarningDays ?? 60,
  }));
  readonly profitabilitySettings = computed<M.ProfitabilitySettings>(() => ({
    allocationMethod: (this.auth.company()?.defaultAllocationMethod ??
      'ATTRIBUTABLE_MILES') as M.AllocationMethod,
    targetProfitPerMile: Number(this.auth.company()?.targetProfitPerMile ?? 1),
    operatingCostPerMile: Number(this.auth.company()?.operatingCostPerMile ?? 0),
  }));
  readonly jurisdictions = computed<M.IFTAJurisdictionSummary[]>(() =>
    (this.repository.dashboard()['ifta']?.jurisdictions ?? []).map((r: ApiRecord) => ({
      ...r,
      quarterId: '',
      totalMiles: Number(r['totalMiles']),
      taxableMiles: Number(r['taxableMiles']),
      fuelGallonsPurchased: Number(r['taxPaidGallons'] ?? 0),
      taxPaid: 0,
      estimatedTaxDue: 0,
      credit: 0,
    })),
  );
  locationLabel = locationLabel;
  loadLabel(id?: string) {
    return !id
      ? '—'
      : (this.repository.all<M.Load>('loads').find((l) => l.id === id)?.loadNumber ?? '—');
  }
  tripLabel(id?: string) {
    return !id
      ? '—'
      : (this.repository.all<M.Trip>('trips').find((t) => t.id === id)?.tripNumber ?? '—');
  }
  invoiceLabel(id?: string) {
    return !id
      ? '—'
      : (this.repository.all<M.Invoice>('invoices').find((i) => i.id === id)?.invoiceNumber ?? '—');
  }
  settlementLabel(id?: string) {
    return !id
      ? '—'
      : (this.repository.all<M.DriverSettlement>('settlements').find((s) => s.id === id)
          ?.settlementNumber ?? '—');
  }
  id(prefix: string) {
    return prefix + '_' + crypto.randomUUID();
  } // Local unsaved form keys only; command DTOs omit these.
  async setDriverDefaults(value: M.DriverDefaults) {
    await this.auth.updateCompany({
      ...value,
      defaultReimbursementPercent: decimalString(value.defaultReimbursementPercent),
      defaultDeductionPercent: decimalString(value.defaultDeductionPercent),
    });
  }
  async setProfitabilitySettings(value: M.ProfitabilitySettings) {
    await this.auth.updateCompany({
      defaultAllocationMethod: value.allocationMethod,
      targetProfitPerMile: decimalString(value.targetProfitPerMile, 4),
      operatingCostPerMile: decimalString(value.operatingCostPerMile, 4),
    });
    await this.repository.refresh();
  }
  label(
    id: string | undefined,
    kind: 'truck' | 'trailer' | 'driver' | 'customer' | 'vendor' | 'category',
  ): string {
    if (!id) return 'Unassigned';
    const keys = {
      truck: ['trucks', 'name'],
      trailer: ['trailers', 'unitNumber'],
      driver: ['drivers', 'fullName'],
      customer: ['customers', 'name'],
      vendor: ['vendors', 'name'],
      category: ['expenseCategories', 'name'],
    } as const;
    const [key, field] = keys[kind];
    return this.repository.all<ApiRecord>(key).find((r) => r['id'] === id)?.[field] ?? '—';
  }
  truckId(value: string) {
    return this.trucks().find((t) => t.name === value)?.id ?? value;
  }
  categoryKey(id: string | undefined): string {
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
      .flatMap((l) => this.repository.all<M.Load>('loads').filter((r) => r.id === l.loadId));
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
  async createLoad(draft: Partial<M.Load>, stops: Partial<M.LoadStop>[] = []) {
    const raw = await this.repository.command('POST', 'loads', D.loadDto(draft, stops));
    return mapRecord('loads', raw) as M.Load;
  }
  async saveLoad(draft: Partial<M.Load>, id?: string, stops?: Partial<M.LoadStop>[]) {
    if (!id) return this.createLoad(draft, stops);
    return mapRecord(
      'loads',
      await this.repository.command('PATCH', 'loads/' + id, D.loadDto(draft, stops)),
    ) as M.Load;
  }
  async updateLoad(id: string, status: M.LoadStatus) {
    if (['DELIVERED'].includes(status)) {
      const trip = this.loadTrip(id);
      if (!trip) throw Error('Dispatch this load before recording delivery.');
      return this.repository.command('POST', `trips/${trip.id}/loads/${id}/deliver`, {});
    }
    return this.repository.command('PATCH', 'loads/' + id, { status });
  }
  async createTrip(input: CreateTripInput) {
    return mapRecord(
      'trips',
      await this.repository.command('POST', 'trips', D.tripDto(input)),
    ) as M.Trip;
  }
  dispatchLoadToTrip(loadId: string, tripId: string) {
    return this.repository.command('POST', `loads/${loadId}/dispatch`, { tripId });
  }
  reassignLoad(loadId: string, tripId: string) {
    return this.dispatchLoadToTrip(loadId, tripId);
  }
  createTripAndDispatchLoad(loadId: string, input: CreateTripInput) {
    return this.repository.command('POST', `loads/${loadId}/dispatch`, {
      newTrip: D.tripDto(input),
    });
  }
  removeLoadFromTrip(loadId: string) {
    const trip = this.loadTrip(loadId);
    if (!trip) return Promise.resolve();
    return this.repository.command('DELETE', `trips/${trip.id}/loads/${loadId}`);
  }
  setTripStatus(id: string, status: M.TripStatus) {
    return this.repository.command('PATCH', 'trips/' + id, { status });
  }
  reorderTripStops(id: string, stopIds: string[]) {
    return this.repository.command('PATCH', `trips/${id}/stops/reorder`, { stopIds });
  }
  setSegmentMiles(id: string, miles: number, actual = false) {
    const segment = this.tripSegments().find((s) => s.id === id);
    if (!segment) throw Error('Reload the trip before updating its mileage.');
    return this.repository.command('PATCH', `trips/${segment.tripId}/segments/${id}`, {
      [actual ? 'actualMiles' : 'plannedMiles']: decimalString(miles),
      [actual ? 'actualMilesSource' : 'plannedMilesSource']: 'MANUAL',
    });
  }
  estimatedDeadhead(_origin: string, _destination: string) {
    return 0;
  }
  estimatedDeadheadToLoad(_tripId: string, _loadId: string) {
    return 0;
  }
  async addExpense(draft: Partial<M.Expense>) {
    return mapRecord(
      'expenses',
      await this.repository.command('POST', 'expenses', D.expenseDto(draft)),
    ) as M.Expense;
  }
  async addFuel(draft: Partial<M.FuelTransaction>, expense: Partial<M.Expense> = {}) {
    return mapRecord(
      'fuels',
      await this.repository.command('POST', 'fuel', D.fuelDto(draft, expense)),
    ) as M.FuelTransaction;
  }
  async addMaintenance(draft: Partial<M.MaintenanceRecord>, _expense: Partial<M.Expense> = {}) {
    return mapRecord(
      'maintenance',
      await this.repository.command('POST', 'maintenance', D.maintenanceDto(draft, _expense)),
    ) as M.MaintenanceRecord;
  }
  allocateExpense(
    id: string,
    method: M.AllocationMethod,
    manual?: { loadId: string; amount: number }[],
  ) {
    return this.repository.command(
      'POST',
      `expenses/${id}/allocations`,
      compact({
        method,
        allocations: manual?.map((x) => ({ loadId: x.loadId, amount: decimalString(x.amount) })),
      }),
    );
  }
  saveCategory(c: M.ExpenseCategory) {
    const exists = this.expenseCategories().some((x) => x.id === c.id);
    return this.repository.command(
      exists ? 'PATCH' : 'POST',
      'expense-categories' + (exists ? '/' + c.id : ''),
      compact({ name: c.name, parentId: c.parentId, active: c.isActive, sortOrder: c.sortOrder }),
    );
  }
  deleteExpense(id: string) {
    return this.repository.command('DELETE', 'expenses/' + id);
  }
  paidAmount(id: string) {
    return (
      this.repository.all<ApiRecord>('invoices').find((i) => i['id'] === id)?.['paidAmount'] ?? 0
    );
  }
  balance(id: string) {
    return this.repository.all<ApiRecord>('invoices').find((i) => i['id'] === id)?.['balance'] ?? 0;
  }
  refreshInvoices() {
    return this.repository.refresh();
  }
  async recordPayment(invoiceId: string, amount: number, method = 'ACH', fee = 0, reference = '') {
    if (fee) throw Error('Record factoring fees separately as an expense.');
    await this.repository.command('POST', `invoices/${invoiceId}/payments`, {
      amount: decimalString(amount),
      method: method.toUpperCase().replaceAll(' ', '_'),
      referenceNumber: reference,
      paymentDate: iso(new Date().toISOString()),
    });
    return true;
  }
  async saveInvoice(
    customerId: string,
    lines: Omit<M.InvoiceLineItem, 'id' | 'invoiceId'>[],
    adjustments = 0,
    notes = '',
    id?: string,
    invoiceDate = new Date().toISOString(),
    dueDate = new Date(Date.now() + 30 * 86400000).toISOString(),
  ) {
    return mapRecord(
      'invoices',
      await this.repository.command(id ? 'PATCH' : 'POST', 'invoices' + (id ? '/' + id : ''), {
        customerId,
        invoiceDate: iso(invoiceDate),
        dueDate: iso(dueDate),
        adjustments: decimalString(adjustments),
        notes,
        lines: lines.map((l) =>
          compact({
            loadId: l.loadId,
            description: l.description,
            quantity: decimalString(l.quantity, 3),
            rate: decimalString(l.rate),
          }),
        ),
      }),
    ) as M.Invoice;
  }
  setInvoiceDates(id: string, invoiceDate: string, dueDate: string) {
    return this.repository.command('PATCH', 'invoices/' + id, {
      invoiceDate: iso(invoiceDate),
      dueDate: iso(dueDate),
    });
  }
  setInvoiceStatus(id: string, status: M.InvoiceStatus) {
    if (!['SENT', 'VOID'].includes(status))
      throw Error('Invoice payment status is calculated from recorded payments.');
    return this.repository.command(
      'POST',
      `invoices/${id}/${status === 'VOID' ? 'void' : 'send'}`,
      {},
    );
  }
  approveSettlement(id: string) {
    return this.repository.command('POST', `settlements/${id}/approve`, {});
  }
  paySettlement(id: string) {
    return this.repository.command('POST', `settlements/${id}/pay`, {
      paidDate: iso(new Date().toISOString()),
    });
  }
  getDriver(id: string) {
    return this.drivers().find((d) => d.id === id);
  }
  async createDriver(draft: M.Driver) {
    return mapRecord(
      'drivers',
      await this.repository.command('POST', 'drivers', D.driverDto(draft)),
    ) as M.Driver;
  }
  async updateDriver(draft: M.Driver) {
    return mapRecord(
      'drivers',
      await this.repository.command('PATCH', 'drivers/' + draft.id, D.driverDto(draft)),
    ) as M.Driver;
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
  getDriverExpenses(id: string) {
    return this.expenses().filter((e) => e.driverId === id || e.paidByDriverId === id);
  }
  getDriverSettlements(id: string) {
    return this.settlements().filter((s) => s.driverId === id);
  }
  getDriverPerDiems(id: string) {
    return this.perDiems().filter((p) => p.driverId === id);
  }
  getDriverDocuments(id: string) {
    return this.documents().filter((d) => d.driverId === id);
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
      miles: load.estimatedRouteMiles || 0,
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
  addTruck(row: Pick<M.Truck, 'name'> & Partial<M.Truck>) {
    return this.repository.command('POST', 'trucks', D.truckDto(row));
  }
  saveTruck(id: string, row: Partial<M.Truck>) {
    return this.repository.command('PATCH', 'trucks/' + id, D.truckDto(row));
  }
  addTrailer(row: Pick<M.Trailer, 'unitNumber'> & Partial<M.Trailer>) {
    return this.repository.command('POST', 'trailers', D.trailerDto(row));
  }
  saveTrailer(id: string, row: Partial<M.Trailer>) {
    return this.repository.command('PATCH', 'trailers/' + id, D.trailerDto(row));
  }
  addCustomer(row: M.Customer) {
    return this.repository.command('POST', 'customers', D.customerDto(row));
  }
  addVendor(row: M.Vendor) {
    return this.repository.command('POST', 'vendors', D.vendorDto(row));
  }
  addDocument(_row: M.DocumentRecord): Promise<never> {
    return Promise.reject(
      Error(
        'File storage is not configured. Document metadata can be reviewed, but uploads are unavailable.',
      ),
    );
  }
  updateDocument(id: string, patch: Partial<M.DocumentRecord>) {
    return this.repository.command(
      'PATCH',
      'documents/' + id,
      compact({
        type: patch.type,
        loadId: patch.loadId,
        tripId: patch.tripId,
        status: patch.status,
      }),
    );
  }
  confirmExtraction(id: string, field: string) {
    const item = this.repository.all<ApiRecord>('inbox').find((i) => i['id'] === id);
    const value = item?.['extraction']?.find((f: ApiRecord) => f['field'] === field);
    if (!value) throw Error('Extraction field was not found.');
    return this.repository.command('PATCH', `inbox/${id}/extractions/${value.id}`, {
      value: String(value['value']),
      confirmed: true,
    });
  }
  setInboxStatus(id: string, status: string) {
    return this.repository.command('PATCH', 'inbox/' + id, {
      status:
        status === 'Processed' ? 'PROCESSED' : status === 'Dismissed' ? 'IGNORED' : 'NEEDS_REVIEW',
    });
  }
  removeInbox(id: string) {
    return this.setInboxStatus(id, 'Dismissed');
  }
  approveExpense(_id: string): Promise<never> {
    return Promise.reject(
      Error('Expenses are recorded when saved. There is no separate approval workflow.'),
    );
  }
  saveCustomerNotes(id: string, notes: string) {
    return this.repository.command('PATCH', 'customers/' + id, { notes });
  }
  async swapCategories(a: string, b: string) {
    const first = this.expenseCategories().find((c) => c.id === a),
      second = this.expenseCategories().find((c) => c.id === b);
    if (!first || !second) return;
    await this.repository.command('POST', 'expense-categories/reorder', {
      categoryIds: this.expenseCategories().map((c) => (c.id === a ? b : c.id === b ? a : c.id)),
    });
  }
  settlementPreview(
    _driverId: string,
    _start: string,
    _end: string,
  ): { loadId: string; description: string; amount: number }[] {
    return [];
  }
  async createPreparedSettlement(
    driverId: string,
    start: string,
    end: string,
    bonus = 0,
    advance = 0,
    otherEarnings = 0,
  ) {
    const preview = await this.repository.read<ApiRecord>('settlements/preview', {
      driverId,
      dateFrom: iso(start),
      dateTo: iso(end),
    });
    return this.repository.command('POST', 'settlements', {
      driverId,
      periodStart: iso(start),
      periodEnd: iso(end),
      lines: [
        ...preview['lines'],
        ...(bonus ? [{ type: 'BONUS', description: 'Bonus', amount: decimalString(bonus) }] : []),
        ...(advance
          ? [{ type: 'ADVANCE', description: 'Advance recovery', amount: decimalString(advance) }]
          : []),
        ...(otherEarnings
          ? [
              {
                type: 'OTHER',
                description: 'Confirmed period earnings',
                amount: decimalString(otherEarnings),
              },
            ]
          : []),
      ],
    });
  }
}
