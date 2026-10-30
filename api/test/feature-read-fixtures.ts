import { vi } from 'vitest';
import { columnFilterWhere } from '../src/common/query/column-filters.js';
import { tableSort } from '../src/common/query/table-sorting.js';
import {
  columns as customerColumns,
  customerReadOptions,
} from '../src/modules/customers/customers.read-model.js';
import { CustomerService } from '../src/modules/customers/customers.service.js';
import {
  columns as documentColumns,
  documentReadOptions,
} from '../src/modules/documents/documents.read-model.js';
import { DocumentsService } from '../src/modules/documents/documents.service.js';
import {
  columns as expenseCategoryColumns,
  expenseCategoryReadOptions,
} from '../src/modules/expenses/expense-categories.read-model.js';
import {
  columns as expenseColumns,
  expenseReadOptions,
} from '../src/modules/expenses/expenses.read-model.js';
import { ExpensesService } from '../src/modules/expenses/expenses.service.js';
import {
  columns as driverColumns,
  driverReadOptions,
} from '../src/modules/fleet/drivers.read-model.js';
import { DriversService } from '../src/modules/fleet/drivers.service.js';
import {
  columns as trailerColumns,
  trailerReadOptions,
} from '../src/modules/fleet/trailers.read-model.js';
import { TrailersService } from '../src/modules/fleet/trailers.service.js';
import {
  columns as truckColumns,
  truckReadOptions,
} from '../src/modules/fleet/trucks.read-model.js';
import { TrucksService } from '../src/modules/fleet/trucks.service.js';
import {
  columns as fuelColumns,
  fuelReadOptions,
} from '../src/modules/fuel/fuel.read-model.js';
import { FuelService } from '../src/modules/fuel/fuel.service.js';
import {
  columns as inboxColumns,
  inboxReadOptions,
} from '../src/modules/inbox/inbox.read-model.js';
import { InboxService } from '../src/modules/inbox/inbox.service.js';
import {
  columns as invoiceColumns,
  invoiceReadOptions,
} from '../src/modules/invoices/invoices.read-model.js';
import { InvoicesService } from '../src/modules/invoices/invoices.service.js';
import {
  columns as loadColumns,
  loadReadOptions,
} from '../src/modules/loads/loads.read-model.js';
import { LoadsService } from '../src/modules/loads/loads.service.js';
import {
  columns as maintenanceScheduleColumns,
  maintenanceScheduleReadOptions,
} from '../src/modules/maintenance/maintenance-schedules.read-model.js';
import {
  columns as maintenanceColumns,
  maintenanceReadOptions,
} from '../src/modules/maintenance/maintenance.read-model.js';
import { MaintenanceService } from '../src/modules/maintenance/maintenance.service.js';
import {
  columns as paymentColumns,
  paymentReadOptions,
} from '../src/modules/payments/payments.read-model.js';
import { PaymentsService } from '../src/modules/payments/payments.service.js';
import {
  columns as perDiemColumns,
  perDiemReadOptions,
} from '../src/modules/per-diems/per-diems.read-model.js';
import {
  columns as settlementColumns,
  settlementReadOptions,
} from '../src/modules/settlements/settlements.read-model.js';
import { SettlementsService } from '../src/modules/settlements/settlements.service.js';
import {
  columns as tripColumns,
  tripReadOptions,
} from '../src/modules/trips/trips.read-model.js';
import { TripsService } from '../src/modules/trips/trips.service.js';
import {
  columns as vendorColumns,
  vendorReadOptions,
} from '../src/modules/vendors/vendors.read-model.js';
import { VendorService } from '../src/modules/vendors/vendors.service.js';
// Test fixtures instantiate the real feature services with only their external dependencies stubbed.
export function featureService(
  name: string,
  db: Record<string, unknown>,
  trips = vi.fn().mockResolvedValue([]),
): any {
  const profits = { trips };
  const factories: Record<string, () => unknown> = {
    loads: () => Reflect.construct(LoadsService, [db, {}, {}, profits]),
    trips: () => Reflect.construct(TripsService, [db, {}, {}, {}, profits]),
    trucks: () => Reflect.construct(TrucksService, [{}, db, profits]),
    trailers: () => Reflect.construct(TrailersService, [{}, db, profits]),
    drivers: () => Reflect.construct(DriversService, [{}, db, profits, {}]),
    customers: () => Reflect.construct(CustomerService, [db, profits]),
    vendors: () => Reflect.construct(VendorService, [db, profits]),
    expenses: () => Reflect.construct(ExpensesService, [db, {}, {}]),
    fuel: () => Reflect.construct(FuelService, [db, {}, {}]),
    maintenance: () => Reflect.construct(MaintenanceService, [db, {}, {}]),
    invoices: () => Reflect.construct(InvoicesService, [db, {}, {}]),
    payments: () => Reflect.construct(PaymentsService, [db, {}]),
    settlements: () => Reflect.construct(SettlementsService, [db, {}, {}]),
    documents: () => Reflect.construct(DocumentsService, [db]),
    inbox: () => Reflect.construct(InboxService, [db]),
  };
  return factories[name]();
}
const options = {
  loads: loadReadOptions,
  trips: tripReadOptions,
  trucks: truckReadOptions,
  trailers: trailerReadOptions,
  drivers: driverReadOptions,
  customers: customerReadOptions,
  vendors: vendorReadOptions,
  expenses: expenseReadOptions,
  fuel: fuelReadOptions,
  maintenance: maintenanceReadOptions,
  'maintenance-schedules': maintenanceScheduleReadOptions,
  invoices: invoiceReadOptions,
  payments: paymentReadOptions,
  settlements: settlementReadOptions,
  'per-diems': perDiemReadOptions,
  documents: documentReadOptions,
  inbox: inboxReadOptions,
  'expense-categories': expenseCategoryReadOptions,
};
const columns = {
  loads: loadColumns,
  trips: tripColumns,
  trucks: truckColumns,
  trailers: trailerColumns,
  drivers: driverColumns,
  customers: customerColumns,
  vendors: vendorColumns,
  expenses: expenseColumns,
  fuel: fuelColumns,
  maintenance: maintenanceColumns,
  'maintenance-schedules': maintenanceScheduleColumns,
  invoices: invoiceColumns,
  payments: paymentColumns,
  settlements: settlementColumns,
  'per-diems': perDiemColumns,
  documents: documentColumns,
  inbox: inboxColumns,
  'expense-categories': expenseCategoryColumns,
};
export function featureSort(
  name: string,
  sortBy = 'createdAt',
  sortOrder: 'asc' | 'desc' = 'desc',
) {
  const config = options[name as keyof typeof options];
  return tableSort(config.sorts, config.reports, sortBy, sortOrder);
}
export function featureColumnFilters(name: string, raw?: string) {
  return columnFilterWhere(columns[name as keyof typeof columns], raw);
}

// Included lifecycle relations for the existing read/sorting fixtures.
export function featureRecord<T extends Record<string, unknown>>(
  name: string,
  values: T,
) {
  const include = options[name as keyof typeof options].include ?? {};
  const relations: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(include)) {
    if (key === '_count')
      relations[key] = Object.fromEntries(
        Object.keys(value.select).map((relation) => [relation, 0]),
      );
    else if (key.includes('_')) relations[key] = [];
  }
  return { startOdometer: null, endOdometer: null, ...relations, ...values };
}
