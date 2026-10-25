import { Injectable, inject } from '@angular/core';
import { WorkspaceState } from './workspace-state';
import { calculateReimbursement } from '../../domain/utils/money';
import { allocateExpense as allocate } from '../../domain/utils/finance';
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

@Injectable({ providedIn: 'root' })
export class CostService {
  private data = inject(WorkspaceState);
  addExpense(draft: Partial<Expense>): Expense {
    if (!Number.isFinite(draft.amount) || draft.amount! <= 0)
      throw Error('Enter a positive expense amount.');
    if (
      !draft.date ||
      !this.data.expenseCategories().some((c) => c.id === draft.categoryId && c.isActive)
    )
      throw Error('Choose a date and active category.');
    if (draft.vendorId && !this.data.vendors().some((v) => v.id === draft.vendorId))
      throw Error('Vendor not found.');
    if (draft.tripId && !this.data.trips().some((t) => t.id === draft.tripId))
      throw Error('Trip not found.');
    if (draft.loadId && !this.data.loads().some((l) => l.id === draft.loadId))
      throw Error('Load not found.');
    if (
      draft.tripId &&
      draft.loadId &&
      !this.data.tripLoads(draft.tripId).some((l) => l.id === draft.loadId)
    )
      throw Error('The load must belong to the selected trip.');
    if (
      (draft.paidByType === 'DRIVER' ||
        (draft.driverAdjustmentType && draft.driverAdjustmentType !== 'NONE')) &&
      !this.data.drivers().some((d) => d.id === (draft.paidByDriverId || draft.driverId))
    )
      throw Error('Choose a driver for this adjustment.');
    if (draft.driverAdjustmentType === 'REIMBURSE' && draft.paidByType !== 'DRIVER')
      throw Error('Reimbursements require a driver-paid expense.');
    const amount = money(Number(draft.amount));
    const type = draft.driverAdjustmentType || 'NONE';
    const percent = Number(draft.driverAdjustmentPercent ?? 100);
    const e: Expense = {
      id: this.data.id('EX'),
      companyId: COMPANY_ID,
      categoryId: 'CAT-OTHER',
      date: '2026-10-17',
      description: '',
      paidByType: 'COMPANY',
      driverAdjustmentType: type,
      driverAdjustmentPercent: percent,
      driverAdjustmentStatus: 'PENDING',
      status: 'Approved',
      ...draft,
      driverAdjustmentAmount: type === 'NONE' ? 0 : calculateReimbursement(amount, percent),
      amount,
    };
    this.data.expenses.update((rows) => [e, ...rows]);
    if (e.tripId && !e.loadId)
      this.allocateExpense(e.id, this.data.profitabilitySettings().allocationMethod);

    return e;
  }
  addFuel(
    draft: Omit<FuelTransaction, 'id' | 'companyId' | 'expenseId' | 'totalAmount'>,
    expenseDraft: Partial<Expense> = {},
  ): FuelTransaction {
    if (
      !this.data.trucks().some((t) => t.id === draft.truckId) ||
      draft.gallons <= 0 ||
      draft.pricePerGallon <= 0 ||
      !Number.isFinite(draft.gallons) ||
      !Number.isFinite(draft.pricePerGallon) ||
      !/^[A-Z]{2}$/.test(draft.state)
    )
      throw Error('Fuel needs a truck, state, positive gallons, and price.');
    const total = money(draft.gallons * draft.pricePerGallon);
    const e = this.addExpense({
      ...expenseDraft,
      categoryId: 'CAT-FUEL',
      subcategoryId: 'CAT-FUEL-0',
      amount: total,
      date: draft.date,
      truckId: draft.truckId,
      trailerId: draft.trailerId,
      driverId: draft.driverId,
      tripId: draft.tripId,
      loadId: draft.loadId,
      vendorId: draft.vendorId,
      receiptDocumentId: draft.receiptDocumentId,
      description: expenseDraft.description || draft.fuelType + ' purchase',
    });
    const record: FuelTransaction = {
      ...draft,
      id: this.data.id('FT'),
      companyId: COMPANY_ID,
      totalAmount: e.amount,
      expenseId: e.id,
    };
    this.data.fuels.update((rows) => [record, ...rows]);
    return record;
  }
  addMaintenance(
    draft: Partial<MaintenanceRecord>,
    expenseDraft: Partial<Expense> = {},
  ): MaintenanceRecord {
    if (!!draft.truckId === !!draft.trailerId) throw Error('Choose exactly one truck or trailer.');
    if (!draft.serviceType || !draft.vendorId) throw Error('Choose a service type and vendor.');
    const expense = this.addExpense({
      ...expenseDraft,
      categoryId: 'CAT-MAINTENANCE',
      amount: draft.cost || 0,
      date: draft.serviceDate || '2026-10-17',
      truckId: draft.truckId,
      trailerId: draft.trailerId,
      vendorId: draft.vendorId,
      description: draft.description || draft.serviceType || 'Maintenance',
    });
    const row: MaintenanceRecord = {
      id: this.data.id('MT'),
      companyId: COMPANY_ID,
      serviceType: 'Service',
      description: '',
      serviceDate: '2026-10-17',
      odometer: 0,
      cost: expense.amount,
      vendorId: 'V-003',
      expenseId: expense.id,
      date: expense.date,
      truck: this.data.label(draft.truckId, 'truck'),
      service: draft.serviceType || 'Service',
      vendor: this.data.label(draft.vendorId, 'vendor'),
      due: draft.nextDueDate || String(draft.nextDueMiles || 'Not scheduled'),
      remaining: 'Scheduled',
      status: 'Completed',
      ...draft,
    };
    this.data.maintenance.update((rows) => [row, ...rows]);
    this.data.schedules.update((rows) =>
      rows.map((s) =>
        ((s.truckId && s.truckId === row.truckId) ||
          (s.trailerId && s.trailerId === row.trailerId)) &&
        s.serviceType === row.serviceType
          ? {
              ...s,
              lastServiceDate: row.serviceDate,
              status: 'Scheduled',
              remaining: 'Service completed',
              nextDueDate: row.nextDueDate,
              nextDueMiles: row.nextDueMiles,
            }
          : s,
      ),
    );
    if (
      (row.nextDueDate || row.nextDueMiles) &&
      !this.data
        .schedules()
        .some(
          (s) =>
            s.serviceType === row.serviceType &&
            (row.truckId ? s.truckId === row.truckId : s.trailerId === row.trailerId),
        )
    )
      this.data.schedules.update((rows) => [
        ...rows,
        {
          id: this.data.id('MS'),
          truckId: row.truckId,
          trailerId: row.trailerId,
          serviceType: row.serviceType,
          lastServiceDate: row.serviceDate,
          nextDueDate: row.nextDueDate,
          nextDueMiles: row.nextDueMiles,
          remaining: 'Upcoming service',
          status: 'Scheduled',
        },
      ]);
    return row;
  }
  saveCategory(category: ExpenseCategory) {
    const previous = this.data.expenseCategories().find((c) => c.id === category.id);
    if (previous?.isSystem && previous.systemKey !== category.systemKey)
      throw Error('System category keys cannot be changed.');
    if (!category.name.trim() || category.parentId === category.id)
      throw Error('Enter a valid category name and parent.');
    this.data.expenseCategories.update((rows) =>
      rows.some((c) => c.id === category.id)
        ? rows.map((c) => (c.id === category.id ? category : c))
        : [...rows, category],
    );
  }

  allocateExpense(
    expenseId: string,
    method: AllocationMethod,
    manual?: { loadId: string; amount: number }[],
  ): boolean {
    const e = this.data.expenses().find((e) => e.id === expenseId);
    if (!e || e.loadId) return false;
    try {
      const rows = allocate(
        e.amount,
        this.data.tripLoads(e.tripId || ''),
        this.data.tripSegments().filter((s) => s.tripId === e.tripId),
        method,
        manual,
      ).map((a) => ({
        ...a,
        id: this.data.id('allocation'),
        expenseId,
        method,
        percent: e.amount ? (a.amount / e.amount) * 100 : 0,
      }));
      this.data.expenses.update((rows) =>
        rows.map((row) => (row.id === expenseId ? { ...row, allocationMethod: method } : row)),
      );
      this.data.allocations.update((all) => [
        ...all.filter((a) => a.expenseId !== expenseId),
        ...rows,
      ]);
      return true;
    } catch {
      return false;
    }
  }
  reallocateTrip(id: string) {
    for (const expense of this.data.tripExpenses(id).filter((e) => !e.loadId)) {
      const existing = this.data.allocations().filter((a) => a.expenseId === expense.id);
      const method =
        expense.allocationMethod ||
        existing[0]?.method ||
        this.data.profitabilitySettings().allocationMethod;
      if (method === 'MANUAL')
        this.data.allocations.update((rows) =>
          rows.filter(
            (a) =>
              a.expenseId !== expense.id || this.data.tripLoads(id).some((l) => l.id === a.loadId),
          ),
        );
      else this.allocateExpense(expense.id, method);
    }
  }
  deleteExpense(id: string) {
    if (
      this.data.fuels().some((f) => f.expenseId === id) ||
      this.data.maintenance().some((m) => m.expenseId === id) ||
      this.data.settlementLines().some((l) => l.expenseId === id)
    )
      throw Error(
        'This expense is linked to fuel, maintenance, or a settlement. Keep its source record for reconciliation.',
      );
    this.data.expenses.update((rows) => rows.filter((e) => e.id !== id));
    this.data.allocations.update((rows) => rows.filter((a) => a.expenseId !== id));
  }
}
