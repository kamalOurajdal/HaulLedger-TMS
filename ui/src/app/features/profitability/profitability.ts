import { TableSort } from '../../shared/components/table-sorting';
import { CommonModule } from '@angular/common';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { PaginatorModule } from 'primeng/paginator';
import { SelectModule } from 'primeng/select';
import { combineLatest, debounceTime, map, Observable, startWith, Subject, switchMap } from 'rxjs';
import { AuthStore } from '../../core/auth/auth-store';
import { Page } from '../../data-access/http/api-client';
import { ApiRecord } from '../../data-access/http/api-types';
import { Column, DataTable } from '../../shared/components/data-table';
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
import { ProfitabilityService } from './profitability.service';

@Component({
  selector: 'app-profitability',
  imports: [
    CommonModule,
    FormsModule,
    SelectModule,
    ButtonModule,
    InputTextModule,
    PaginatorModule,
    ...SHARED,
    DataTable,
  ],
  templateUrl: './profitability.html',
})
export class Profitability {
  readonly auth = inject(AuthStore);
  readonly companyProfile = computed(() => this.auth.company());
  private readonly commandDestroy = inject(DestroyRef);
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
  data = inject(ProfitabilityService);
  scope = signal('Company');
  readonly sort = signal<TableSort>({});
  search = signal('');
  scopes = ['Company', 'Truck', 'Trailer', 'Driver', 'Trip', 'Load', 'Customer'];
  columns: Column[] = [
    { field: 'name', label: 'Entity' },
    { field: 'revenue', label: 'Revenue', type: 'money' },
    { field: 'expenses', label: 'Expenses & costs', type: 'money' },
    { field: 'profit', label: 'Profit', type: 'money' },
    { field: 'miles', label: 'Miles', type: 'number' },
  ];
  private readonly filters = computed(() => ({ scope: this.scope(), search: this.search() }));
  private readonly pages = new Subject<number>();
  private readonly state = toSignal(
    combineLatest([
      toObservable(this.filters).pipe(debounceTime(350)),
      toObservable(this.auth.company),
      toObservable(this.sort),
    ]).pipe(
      switchMap(([filters, , sort]) =>
        this.pages.pipe(
          startWith(1),
          switchMap((page) =>
            requestState(
              filters.scope === 'Company'
                ? this.data.overview().pipe(
                    map(
                      (value) =>
                        ({
                          data: [
                            {
                              id: 'company',
                              name: this.companyProfile()?.name,
                              ...financialSummary(value),
                            },
                          ],
                          meta: { page: 1, pageSize: 25, total: 1, totalPages: 1 },
                        }) as Page<ApiRecord>,
                    ),
                  )
                : this.reportServices[filters.scope.toLowerCase() + 's'].list({
                    search: filters.search,
                    page,
                    pageSize: 25,
                    sortBy: sort.sortBy ? 'report.' + sort.sortBy : undefined,
                    sortOrder: sort.sortOrder,
                  }),
            ),
          ),
        ),
      ),
    ),
  );
  readonly loading = computed(() => this.state()?.loading ?? true);
  readonly error = computed(() => this.state()?.error ?? '');
  readonly page = computed(() => this.state()?.value?.meta.page ?? 1);
  readonly total = computed(() => this.state()?.value?.meta.total ?? 0);
  readonly groups = computed(() =>
    (this.state()?.value?.data ?? []).map((row) => {
      const f = financialSummary(
        this.scope() === 'Company'
          ? row
          : this.state()?.value?.financials?.[this.scope().toLowerCase() + ':' + row['id']],
      );
      return {
        id: row['id'],
        name:
          row['name'] ??
          row['unitNumber'] ??
          row['tripNumber'] ??
          row['loadNumber'] ??
          [row['firstName'], row['lastName']].join(' '),
        revenue: f.revenue,
        expenses: f.revenue - f.profit,
        profit: f.profit,
        miles: f.totalMiles,
      };
    }),
  );
  readonly financial = computed(() => financialSummary(this.state()?.value?.data[0]));
  load(scope = this.scope(), search = this.search(), page = 1) {
    this.pages.next(page);
  }
}
