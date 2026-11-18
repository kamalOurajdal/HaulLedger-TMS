import { CommonModule } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { PaginatorModule } from 'primeng/paginator';
import { SelectModule } from 'primeng/select';
import { combineLatest, map, Observable, Subject, switchMap } from 'rxjs';
import { AuthStore } from '../../core/auth/auth-store';
import { ActionsService } from '../../core/services/actions.service';
import { Page } from '../../data-access/http/api-client';
import { ApiRecord } from '../../data-access/http/api-types';
import { Column, DataTable } from '../../shared/components/data-table';
import { TableSort } from '../../shared/components/table-sorting';
import { SHARED } from '../../shared/components/ui';
import { financialSummary } from '../../shared/utils/financial-summary';
import { requestState } from '../../shared/utils/request-state';
import { CustomersService } from '../customers/customers.service';
import { DriversService } from '../drivers/drivers.service';
import { ExpensesService } from '../expenses/expenses.service';
import { FuelService } from '../fuel/fuel.service';
import { LoadsService } from '../loads/loads.service';
import { MaintenanceService } from '../maintenance/maintenance.service';
import { TrailersService } from '../trailers/trailers.service';
import { TripsService } from '../trips/trips.service';
import { TrucksService } from '../trucks/trucks.service';
import { ReportsService } from './reports.service';

@Component({
  selector: 'app-reports',
  imports: [
    CommonModule,
    FormsModule,
    ButtonModule,
    SelectModule,
    ...SHARED,
    DialogModule,
    DataTable,
    PaginatorModule,
  ],
  templateUrl: './reports.html',
})
export class Reports {
  readonly auth = inject(AuthStore);
  readonly companyProfile = computed(() => this.auth.company());
  private readonly reportServices: Record<
    string,
    { list(query: Record<string, unknown>): Observable<Page<ApiRecord>> }
  > = {
    loads: inject(LoadsService),
    trips: inject(TripsService),
    trucks: inject(TrucksService),
    trailers: inject(TrailersService),
    drivers: inject(DriversService),
    customers: inject(CustomersService),
    fuel: inject(FuelService),
    maintenance: inject(MaintenanceService),
    expenses: inject(ExpensesService),
  };
  data = inject(ReportsService);
  a = inject(ActionsService);
  period = 'All recorded dates';
  loading = false;
  refreshing = false;
  error = '';
  page = 1;
  total = 0;
  private version = 0;
  selected = '';
  sort: TableSort = {};
  sortReport(sort: TableSort) {
    this.sort = sort;
    this.preview(this.selected);
  }
  visible = false;
  async refresh() {
    if (this.loading || this.refreshing) return;
    if (this.selected) {
      this.preview(this.selected, this.page);
      return;
    }
    this.refreshing = true;
    try {
      await this.auth.reload();
    } catch (error) {
      this.error = (error as Error).message;
    } finally {
      this.refreshing = false;
    }
  }
  reportRows: any[] = [];
  reportColumns: Column[] = [];
  reports = [
    {
      name: 'Profit & Loss',
      icon: 'pi-chart-line',
      description: 'What came in, what went out, and what you kept.',
    },
    {
      name: 'Loads',
      icon: 'pi-box',
      description: 'Every trip, rate, mile, and delivery in one view.',
    },
    {
      name: 'Truck Performance',
      icon: 'pi-truck',
      description: 'Compare earnings and operating costs by truck.',
    },
    {
      name: 'Driver Performance',
      icon: 'pi-users',
      description: 'Loads, miles, and revenue across your team.',
    },
    {
      name: 'Fuel',
      icon: 'pi-gauge',
      description: 'Fuel spending, fill-ups, and efficiency trends.',
    },
    {
      name: 'Maintenance',
      icon: 'pi-wrench',
      description: 'Service history and the cost of staying road-ready.',
    },
    {
      name: 'Expense Summary',
      icon: 'pi-wallet',
      description: 'See where every operating dollar goes.',
    },
    {
      name: 'Customer Revenue',
      icon: 'pi-building',
      description: 'Find the relationships that drive your best returns.',
    },
    {
      name: 'Mileage',
      icon: 'pi-map',
      description: 'Actual odometer miles from completed trips.',
    },
  ];
  private readonly previewRequests = new Subject<{ name: string; page: number; sort: TableSort }>();
  private readonly previewSubscription = combineLatest([
    this.previewRequests,
    toObservable(this.auth.company),
  ])
    .pipe(
      switchMap(([{ name, page, sort }]) => {
        const resource =
          (
            {
              'Truck Performance': 'trucks',
              'Driver Performance': 'drivers',
              'Customer Revenue': 'customers',
              Fuel: 'fuel',
              Maintenance: 'maintenance',
              'Expense Summary': 'expenses',
              Mileage: 'trips',
            } as Record<string, string>
          )[name] ?? 'loads';
        const request: Observable<{ response: Page<ApiRecord>; overview?: ApiRecord }> =
          name === 'Profit & Loss'
            ? this.data.overview().pipe(
                map((overview) => ({
                  response: {
                    data: [],
                    meta: { page, pageSize: 25, total: 5, totalPages: 1 },
                  } as Page<ApiRecord>,
                  overview,
                })),
              )
            : this.reportServices[resource]
                .list({
                  page,
                  pageSize: 25,
                  sortBy: sort.sortBy,
                  sortOrder: sort.sortOrder,
                })
                .pipe(map((response) => ({ response, overview: undefined })));
        return requestState(request).pipe(map((state) => ({ name, state })));
      }),
      takeUntilDestroyed(),
    )
    .subscribe(({ name, state }) => {
      this.loading = state.loading;
      this.error = state.error;
      if (state.loading) this.reportRows = [];
      if (state.value) this.display(name, state.value.response, state.value.overview);
    });
  preview(name: string, page = 1) {
    if (name !== this.selected) this.sort = {};
    this.selected = name;
    this.visible = true;
    this.page = page;
    this.reportRows = [];
    this.previewRequests.next({ name, page, sort: this.sort });
  }
  private display(name: string, response: Page<ApiRecord>, overview?: ApiRecord) {
    const page = response.meta.page;
    this.selected = name;
    this.visible = true;
    this.page = page;
    this.loading = true;
    this.error = '';
    this.reportRows = [];
    const version = ++this.version;
    const money = (field: string, label: string): Column => ({ field, label, type: 'money' });
    try {
      if (name === 'Profit & Loss') {
        const f = financialSummary(overview);
        if (version !== this.version) return;
        this.reportRows = [
          { name: 'Gross revenue', value: f.revenue },
          { name: 'Ledger expenses', value: -f.expenses },
          { name: 'Driver costs', value: -f.driverCost },
          { name: 'Operating Result', value: f.operatingResult },
        ];
        this.reportColumns = [{ field: 'name', label: 'Category' }, money('value', 'Amount')];
        this.total = 4;
      } else {
        const resource =
          (
            {
              'Truck Performance': 'trucks',
              'Driver Performance': 'drivers',
              'Customer Revenue': 'customers',
              Fuel: 'fuel',
              Maintenance: 'maintenance',
              'Expense Summary': 'expenses',
              Mileage: 'trips',
            } as Record<string, string>
          )[name] ?? 'loads';
        if (version !== this.version) return;
        this.total = response.meta.total;
        if (['trucks', 'drivers', 'customers', 'loads', 'trips'].includes(resource)) {
          const kind = resource.slice(0, -1);
          this.reportRows = response.data.map((row) => {
            const f = financialSummary(row['financials']);
            return {
              id: row['id'],
              name:
                row['unitNumber'] ??
                row['name'] ??
                row['loadNumber'] ??
                row['tripNumber'] ??
                [row['firstName'], row['lastName']].join(' '),
              revenue: resource === 'loads' ? Number(row['rate']) : f.revenue,
              costs: f.costs,
              margin: f.margin,
              miles: resource === 'loads' ? Number(row['estimatedRouteMiles'] ?? 0) : f.totalMiles,
              ...(resource === 'trips'
                ? {
                    loadedMiles: row['loadedMiles'],
                    deadheadMiles: row['deadheadMiles'],
                    deadheadPercentage: row['deadheadPercentage'],
                  }
                : {}),
            };
          });
          this.reportColumns = [
            { field: 'name', label: 'Record', sortable: true },
            { ...money('revenue', 'Revenue'), sortable: resource === 'loads' },
            ...(['loads', 'customers'].includes(resource)
              ? []
              : [
                  money('costs', 'Costs'),
                  money('margin', resource === 'trips' ? 'Trip Margin' : 'Margin'),
                ]),
            {
              field: 'miles',
              label: resource === 'trips' ? 'Actual miles' : 'Miles',
              type: 'number',
              sortable: resource === 'loads',
            },
            ...(resource === 'trips'
              ? [
                  { field: 'loadedMiles', label: 'Loaded miles', type: 'number' as const },
                  { field: 'deadheadMiles', label: 'Deadhead miles', type: 'number' as const },
                  { field: 'deadheadPercentage', label: 'Deadhead %', type: 'number' as const },
                ]
              : []),
          ];
        } else {
          this.reportRows = response.data.map((row) => ({
            id: row['id'],
            date: row['date'] ?? row['serviceDate'],
            description:
              row['description'] ??
              row['serviceType'] ??
              [row['city'], row['state']].filter(Boolean).join(', '),
            vendor: row['vendor']?.name ?? '—',
            amount: Number(row['amount'] ?? row['totalAmount'] ?? row['cost']),
            gallons: Number(row['gallons'] ?? 0),
          }));
          this.reportColumns = [
            { field: 'date', label: 'Date', type: 'date', sortable: true },
            { field: 'description', label: 'Description', sortable: resource !== 'fuel' },
            { field: 'vendor', label: 'Vendor', sortable: true },
            { ...money('amount', 'Amount'), sortable: resource !== 'maintenance' },
            ...(resource === 'fuel'
              ? [{ field: 'gallons', label: 'Gallons', type: 'number', sortable: true } as Column]
              : []),
          ];
        }
      }
    } catch (error) {
      if (version === this.version) this.error = (error as Error).message;
    } finally {
      if (version === this.version) this.loading = false;
    }
  }
}
