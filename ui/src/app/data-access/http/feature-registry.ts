import { Injector, Type } from '@angular/core';
import { CustomersService } from '../../features/customers/customers.service';
import { DashboardService } from '../../features/dashboard/dashboard.service';
import { DocumentsService } from '../../features/documents/documents.service';
import { DriversService } from '../../features/drivers/drivers.service';
import { ExpenseCategoriesService } from '../../features/expense-categories/expense-categories.service';
import { ExpensesService } from '../../features/expenses/expenses.service';
import { FuelService } from '../../features/fuel/fuel.service';
import { InboxService } from '../../features/inbox/inbox.service';
import { InvoicesService } from '../../features/invoices/invoices.service';
import { LoadsService } from '../../features/loads/loads.service';
import { MaintenanceService } from '../../features/maintenance/maintenance.service';
import { PaymentsService } from '../../features/payments/payments.service';
import { PerDiemsService } from '../../features/per-diems/per-diems.service';
import { ProfitabilityService } from '../../features/profitability/profitability.service';
import { ReportsService } from '../../features/reports/reports.service';
import { SettingsService } from '../../features/settings/settings.service';
import { SettlementsService } from '../../features/settlements/settlements.service';
import { TrailersService } from '../../features/trailers/trailers.service';
import { TripsService } from '../../features/trips/trips.service';
import { TrucksService } from '../../features/trucks/trucks.service';
import { VendorsService } from '../../features/vendors/vendors.service';
import { RecordRelations } from '../../shared/utils/record-relations';
const features: Record<string, Type<RecordRelations>> = {
  'per-diems': PerDiemsService,
  loads: LoadsService,
  trips: TripsService,
  trucks: TrucksService,
  trailers: TrailersService,
  drivers: DriversService,
  customers: CustomersService,
  vendors: VendorsService,
  expenses: ExpensesService,
  fuel: FuelService,
  maintenance: MaintenanceService,
  invoices: InvoicesService,
  payments: PaymentsService,
  settlements: SettlementsService,
  documents: DocumentsService,
  inbox: InboxService,
  'expense-categories': ExpenseCategoriesService,
  settings: SettingsService,
  profitability: ProfitabilityService,
  dashboard: DashboardService,
  reports: ReportsService,
};
export function featureService(injector: Injector, resource: string): RecordRelations | undefined {
  const type = features[resource];
  return type ? injector.get(type) : undefined;
}
