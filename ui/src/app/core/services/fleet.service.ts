import { Injectable, inject } from '@angular/core';
import { WorkspaceState } from './workspace-state';
import { money } from '../../domain/utils/money';
import {
  Load,
  LoadStop,
  LoadStatus,
  LoadView,
  Expense,
  FuelTransaction,
  MaintenanceRecord,
  Trip,
  TripLoad,
  TripSegment,
  ExpenseAllocation,
  AllocationMethod,
  Invoice,
  InvoiceLineItem,
  Payment,
  COMPANY_ID,
  Driver,
  DriverDefaults,
  FinancialSummary,
  PerDiemEntry,
  ExpenseCategory,
} from '../../domain/models/models';
import { DEMO_AS_OF, hydrateDriver } from '../utils/driver';
import { ProfitabilityService } from './profitability.service';

@Injectable({ providedIn: 'root' })
export class FleetService {
  private data = inject(WorkspaceState);
  private profitability = inject(ProfitabilityService);
  getDriver(id: string) {
    return this.data.drivers().find((driver) => driver.id === id);
  }
  createDriver(draft: Driver) {
    const row = hydrateDriver({
      ...draft,
      id: draft.id || this.data.id('DR'),
      companyId: draft.companyId || COMPANY_ID,
      createdAt: draft.createdAt || this.data.now(),
      updatedAt: this.data.now(),
    });
    this.data.drivers.update((rows) => [row, ...rows]);
    return row;
  }
  updateDriver(draft: Driver) {
    const row = hydrateDriver({ ...draft, updatedAt: this.data.now() });
    this.data.drivers.update((rows) => rows.map((driver) => (driver.id === row.id ? row : driver)));
    return row;
  }
  activeTripStatuses() {
    return ['DISPATCHED', 'IN_PROGRESS'] as const;
  }
  getCurrentTruckForDriver(driverId: string) {
    return this.data.getActiveTripForDriver(driverId)?.truckId;
  }
  getCurrentTrailerForDriver(driverId: string) {
    return this.data.getActiveTripForDriver(driverId)?.trailerId;
  }
  getDriverTrips(driverId: string) {
    return this.data.trips().filter((trip) => trip.driverId === driverId);
  }
  getDriverLoads(driverId: string) {
    return this.data.loads().filter((load) => this.data.loadTrip(load.id)?.driverId === driverId);
  }
  getDriverExpenses(driverId: string) {
    return this.data
      .expenses()
      .filter((expense) => expense.driverId === driverId || expense.paidByDriverId === driverId);
  }
  getDriverSettlements(driverId: string) {
    return this.data.settlements().filter((settlement) => settlement.driverId === driverId);
  }
  getDriverPerDiems(driverId: string) {
    return this.data.perDiems().filter((entry) => entry.driverId === driverId);
  }
  getDriverDocuments(driverId: string) {
    return this.data.documents().filter((document) => document.driverId === driverId);
  }
  driverMonthStats(driverId: string) {
    const month = DEMO_AS_OF.slice(0, 7);
    const trips = this.getDriverTrips(driverId).filter((trip) =>
      (trip.startDate || trip.createdAt || '').startsWith(month),
    );
    const loads = this.getDriverLoads(driverId).filter((load) =>
      (load.updatedAt || load.createdAt || '').startsWith(month),
    );
    const finance = this.profitability.entityFinance('driver', driverId);
    const settlements = this.getDriverSettlements(driverId);
    return {
      trips: trips.length,
      loads: loads.length,
      miles: finance.totalMiles,
      grossPay: settlements.reduce((sum, row) => sum + row.grossPay, 0),
      reimbursements: settlements.reduce((sum, row) => sum + row.reimbursements, 0),
      deductions: settlements.reduce((sum, row) => sum + row.deductions, 0),
      perDiem: settlements.reduce((sum, row) => sum + row.perDiem, 0),
    };
  }
  driverCurrentPeriod(driverId: string) {
    const open = this.getDriverSettlements(driverId).find((row) => row.status !== 'PAID');
    if (open) {
      return {
        loadPay: open.grossPay,
        reimbursements: open.reimbursements,
        perDiem: open.perDiem,
        bonuses: open.bonus,
        deductions: open.deductions,
        estimatedNet: open.netPay,
      };
    }
    const expenses = this.getDriverExpenses(driverId).filter(
      (expense) => expense.driverAdjustmentStatus !== 'SETTLED',
    );
    const reimbursements = expenses
      .filter((expense) => expense.driverAdjustmentType === 'REIMBURSE')
      .reduce((sum, expense) => sum + expense.driverAdjustmentAmount, 0);
    const deductions = expenses
      .filter((expense) => expense.driverAdjustmentType === 'DEDUCT')
      .reduce((sum, expense) => sum + expense.driverAdjustmentAmount, 0);
    const perDiem = this.getDriverPerDiems(driverId)
      .filter((entry) => entry.status !== 'SETTLED')
      .reduce((sum, entry) => sum + entry.amount, 0);
    const finance = this.profitability.entityFinance('driver', driverId);
    const loadPay = Math.round(finance.loadedMiles * 0.65);
    return {
      loadPay,
      reimbursements,
      perDiem,
      bonuses: 0,
      deductions,
      estimatedNet: loadPay + reimbursements + perDiem - deductions,
    };
  }
  driverActivity(driverId: string) {
    const driver = this.getDriver(driverId);
    const events: { date: string; title: string; detail: string; icon: string }[] = [];
    if (driver)
      events.push({
        date: driver.createdAt,
        title: 'Driver created',
        detail: `${driver.fullName} added to the workspace.`,
        icon: 'pi-user-plus',
      });
    for (const trip of this.getDriverTrips(driverId))
      events.push({
        date: trip.createdAt || trip.startDate || DEMO_AS_OF,
        title: `Assigned to Trip ${trip.tripNumber}`,
        detail: `${this.data.label(trip.truckId, 'truck')} · ${this.data.label(trip.trailerId, 'trailer')}`,
        icon: 'pi-directions',
      });
    for (const fuel of this.data
      .fuels()
      .filter((row) => row.driverId === driverId)
      .slice(0, 3))
      events.push({
        date: fuel.date,
        title: 'Fuel receipt submitted',
        detail: `${fuel.gallons} gal · ${this.data.label(fuel.vendorId, 'vendor')}`,
        icon: 'pi-filter',
      });
    for (const expense of this.getDriverExpenses(driverId).slice(0, 4))
      events.push({
        date: expense.date,
        title:
          expense.driverAdjustmentType === 'REIMBURSE'
            ? 'Expense reimbursement created'
            : expense.driverAdjustmentType === 'DEDUCT'
              ? 'Driver deduction created'
              : 'Expense recorded',
        detail: `${this.data.label(expense.categoryId, 'category')} · $${expense.amount.toFixed(2)}`,
        icon: 'pi-wallet',
      });
    for (const load of this.getDriverLoads(driverId).filter((row) =>
      ['DELIVERED', 'INVOICED', 'PAID'].includes(row.status),
    ))
      events.push({
        date: load.updatedAt,
        title: `Load ${load.loadNumber} delivered`,
        detail: 'Driver assignment came from the trip, not the load.',
        icon: 'pi-box',
      });
    for (const settlement of this.getDriverSettlements(driverId).filter(
      (row) => row.status === 'PAID',
    ))
      events.push({
        date: settlement.paidDate || settlement.periodEnd,
        title: `Settlement ${settlement.settlementNumber || settlement.id} paid`,
        detail: `Net ${settlement.netPay.toLocaleString('en-US', { style: 'currency', currency: 'USD' })}`,
        icon: 'pi-check-circle',
      });
    return events.sort((a, b) => Date.parse(b.date) - Date.parse(a.date)).slice(0, 12);
  }
}
