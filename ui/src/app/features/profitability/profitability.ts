import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { InputTextModule } from 'primeng/inputtext';
import { PaginatorModule } from 'primeng/paginator';
import { SelectModule } from 'primeng/select';
import { combineLatest, debounceTime, Observable, of, switchMap } from 'rxjs';
import { AuthStore } from '../../core/auth/auth-store';
import { Page } from '../../data-access/http/api-client';
import { ApiRecord } from '../../data-access/http/api-types';
import { Column, DataTable } from '../../shared/components/data-table';
import { TableSort } from '../../shared/components/table-sorting';
import { SHARED } from '../../shared/components/ui';
import { financialSummary } from '../../shared/utils/financial-summary';
import { requestState } from '../../shared/utils/request-state';
import { CustomersService } from '../customers/customers.service';
import { TripsService } from '../trips/trips.service';
import { TrucksService } from '../trucks/trucks.service';
import { ProfitabilityService } from './profitability.service';

@Component({
  selector: 'app-profitability',
  imports: [
    CommonModule,
    FormsModule,
    InputTextModule,
    PaginatorModule,
    SelectModule,
    ...SHARED,
    DataTable,
  ],
  templateUrl: './profitability.html',
})
export class Profitability {
  private readonly auth = inject(AuthStore);
  private readonly data = inject(ProfitabilityService);
  private readonly services: Record<
    string,
    { list(query: Record<string, unknown>): Observable<Page<ApiRecord>> }
  > = {
    Trips: inject(TripsService),
    Trucks: inject(TrucksService),
    Customers: inject(CustomersService),
  };
  readonly scopes = ['Overview', 'Trips', 'Trucks', 'Customers'];
  readonly scope = signal('Overview');
  readonly search = signal('');
  readonly dateFrom = signal('');
  readonly dateTo = signal('');
  readonly page = signal(1);
  readonly sort = signal<TableSort>({});
  private readonly refreshTick = signal(0);
  private readonly period = computed(() => ({
    dateFrom: this.dateFrom() || undefined,
    dateTo: this.dateTo() ? this.dateTo() + 'T23:59:59.999Z' : undefined,
  }));
  private readonly overviewState = toSignal(
    combineLatest([
      toObservable(this.period),
      toObservable(this.auth.company),
      toObservable(this.refreshTick),
    ]).pipe(switchMap(([period]) => requestState(this.data.overview(period)))),
  );
  readonly financial = computed(() => financialSummary(this.overviewState()?.value));
  private readonly filters = computed(() => ({
    scope: this.scope(),
    search: this.search(),
    page: this.page(),
    sort: this.sort(),
    ...this.period(),
  }));
  private readonly listState = toSignal(
    combineLatest([
      toObservable(this.filters).pipe(debounceTime(250)),
      toObservable(this.auth.company),
      toObservable(this.refreshTick),
    ]).pipe(
      switchMap(([f]) => {
        if (f.scope === 'Overview')
          return requestState(
            of({
              data: [] as ApiRecord[],
              meta: { page: 1, pageSize: 25, total: 0, totalPages: 0 },
              financials: {} as Record<string, ApiRecord>,
            }),
          );
        const service =
          this.services[f.scope as keyof typeof this.services] ?? this.services['Trips'];
        return requestState(
          service.list({
            search: f.search,
            page: f.page,
            pageSize: 25,
            dateFrom: f.dateFrom,
            dateTo: f.dateTo,
            sortBy: f.sort.sortBy ? 'report.' + f.sort.sortBy : undefined,
            sortOrder: f.sort.sortOrder,
          }),
        );
      }),
    ),
  );
  readonly loading = computed(
    () =>
      this.overviewState()?.loading ||
      (this.scope() !== 'Overview' && this.listState()?.loading) ||
      false,
  );
  readonly error = computed(
    () =>
      this.overviewState()?.error ||
      (this.scope() !== 'Overview' ? this.listState()?.error : '') ||
      '',
  );
  readonly total = computed(() => this.listState()?.value?.meta.total ?? 0);
  readonly groups = computed(() =>
    (this.listState()?.value?.data ?? []).map((row) => {
      const r = row as Record<string, any>;
      const key = this.scope().slice(0, -1).toLowerCase();
      const f = financialSummary(this.listState()?.value?.financials?.[key + ':' + r['id']]);
      return {
        ...f,
        id: r['id'],
        name: r['tripNumber'] ?? r['unitNumber'] ?? r['name'],
        startDate: r['startDate'],
        endDate: r['endDate'],
        truck: r['truck']?.unitNumber,
        driver: [r['driver']?.firstName, r['driver']?.lastName].filter(Boolean).join(' '),
        loads: key === 'trip' ? (r['tripLoad_trip']?.length ?? 0) : f['loads'],
        miles: f.totalMiles,
        averageRate: f['averageRate'],
        outstanding: f['outstanding'],
      };
    }),
  );
  readonly columns = computed<Column[]>(() => {
    const money = (field: string, label: string): Column => ({ field, label, type: 'money' });
    const name: Column = {
      field: 'name',
      label: this.scope() === 'Trips' ? 'Trip #' : this.scope() === 'Trucks' ? 'Truck' : 'Customer',
      type: 'link',
      route: '/' + this.scope().toLowerCase(),
      idField: 'id',
    };
    if (this.scope() === 'Customers')
      return [
        name,
        { field: 'loads', label: 'Loads', type: 'number' },
        money('revenue', 'Revenue'),
        money('averageRate', 'Average rate'),
        money('revenuePerMile', 'Revenue / estimated mile'),
        money('outstanding', 'Outstanding invoices'),
      ];
    if (this.scope() === 'Trips')
      return [
        name,
        { field: 'startDate', label: 'Start', type: 'date' },
        { field: 'endDate', label: 'End', type: 'date' },
        { field: 'truck', label: 'Truck' },
        { field: 'driver', label: 'Driver' },
        { field: 'loads', label: 'Loads', type: 'number' },
        money('revenue', 'Revenue'),
        money('fuel', 'Fuel'),
        money('otherDirectCosts', 'Other direct costs'),
        money('driverCost', 'Driver cost'),
        money('margin', 'Trip Margin'),
        money('marginPerMile', 'Margin / mile'),
      ];
    return [
      name,
      money('revenue', 'Revenue'),
      money('costs', 'Costs'),
      money('margin', 'Truck Margin'),
      { field: 'miles', label: 'Miles', type: 'number' },
    ];
  });
  changeScope(value: string) {
    this.scope.set(value);
    this.page.set(1);
    this.sort.set({});
  }
  refresh() {
    this.refreshTick.update((n) => n + 1);
  }
}
