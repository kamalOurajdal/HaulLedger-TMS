import { TableSort } from '../../shared/components/table-sorting';
import { CommonModule } from '@angular/common';
import { Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import {
  Subject,
  combineLatest,
  debounceTime,
  distinctUntilChanged,
  shareReplay,
  skip,
  startWith,
  switchMap,
  takeUntil,
  tap,
} from 'rxjs';
import { AuthStore } from '../../core/auth/auth-store';
import { ActionsService } from '../../core/services/actions.service';
import { DataTable } from '../../shared/components/data-table';
import { expenseColumns } from '../../shared/components/domain-columns';
import { RemotePageState } from '../../shared/components/remote-page-state';
import { SHARED } from '../../shared/components/ui';
import { RemoteSelect } from '../../shared/forms/remote-select';
import { requestState } from '../../shared/utils/request-state';
import { expenseRow } from '../../shared/utils/view-rows';
import { ExpenseCategory } from '../expense-categories/expense-categories.models';
import { ExpenseCategoriesService } from '../expense-categories/expense-categories.service';
import { LoadsService } from '../loads/loads.service';
import { Trip } from '../trips/trips.models';
import { TripsService } from '../trips/trips.service';
import { Truck } from '../trucks/trucks.models';
import { TrucksService } from '../trucks/trucks.service';
import { VendorsService } from '../vendors/vendors.service';
import { Expense } from './expenses.models';
import { ExpensesService } from './expenses.service';

@Component({
  selector: 'app-expenses',
  imports: [
    RemotePageState,
    RemoteSelect,
    CommonModule,
    FormsModule,
    ButtonModule,
    SelectModule,
    InputTextModule,
    ...SHARED,
    DataTable,
  ],
  templateUrl: './expenses.html',
})
export class Expenses {
  data = inject(ExpensesService);
  private readonly destroyRef = inject(DestroyRef);
  readonly auth = inject(AuthStore);
  readonly refreshTick = signal(0);
  refresh() {
    this.refreshTick.update((n) => n + 1);
  }
  private readonly savedSubscription = inject(ActionsService)
    .saved.pipe(takeUntilDestroyed())
    .subscribe(() => this.refresh());
  private readonly companyChanges = toObservable(this.auth.company);
  private readonly resetChoices = effect(() => {
    this.auth.company();
    this.expenseCategoriesOptionRows.set([]);
    this.tripsOptionRows.set([]);
    this.trucksOptionRows.set([]);
    this.filterOptions.set({});
    this.openedFilters.clear();
  });
  readonly sort = signal<TableSort>({});
  private readonly sortChanges = toObservable(this.sort);
  readonly columnFilter = signal('');
  private readonly filtersQuery = computed(() => ({
    ...{
      search: this.query(),
      categoryId: this.category(),
      truckId: this.truck(),
      tripId: this.trip(),
    },
    columnFilters: this.columnFilter(),
  }));
  private readonly filters$ = toObservable(this.filtersQuery).pipe(
    debounceTime(350),
    distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
    shareReplay({ bufferSize: 1, refCount: true }),
  );
  readonly pageChanges = new Subject<{ page: number; pageSize: number }>();
  private readonly refreshChanges = toObservable(this.refreshTick);
  readonly listState = toSignal(
    combineLatest([this.filters$, this.companyChanges, this.sortChanges]).pipe(
      switchMap(([query, , sort]) =>
        combineLatest([
          this.pageChanges.pipe(startWith({ page: 1, pageSize: 10 })),
          this.refreshChanges,
        ]).pipe(
          switchMap(([page]) => requestState(this.data.list({ ...query, ...sort, ...page }))),
        ),
      ),
    ),
  );
  readonly statsState = toSignal(
    combineLatest([this.filters$, toObservable(this.refreshTick), this.companyChanges]).pipe(
      switchMap(([query]) => requestState(this.data.stats(query))),
    ),
  );
  readonly loading = computed(() => this.listState()?.loading ?? true);
  readonly error = computed(() => this.listState()?.error ?? '');
  readonly meta = computed(
    () => this.listState()?.value?.meta ?? { page: 1, pageSize: 10, total: 0, totalPages: 0 },
  );
  readonly statistics = computed(() => this.statsState()?.value);
  readonly statsError = computed(() => this.statsState()?.error ?? '');
  readonly statsLoading = computed(() => this.statsState()?.loading ?? true);
  readonly financials = computed(() => this.listState()?.value?.financials ?? {});
  readonly expenseCategoriesOptionRows = signal<ExpenseCategory[]>([]);
  readonly readExpenseCategories = computed<ExpenseCategory[]>(() =>
    this.expenseCategoriesOptionRows(),
  );
  readonly readExpenses = computed<Expense[]>(() => this.listState()?.value?.data ?? []);
  private readonly tripsService = inject(TripsService);
  readonly tripsOptionRows = signal<Trip[]>([]);
  readonly readTrips = computed<Trip[]>(() => this.tripsOptionRows());
  private readonly trucksService = inject(TrucksService);
  readonly trucksOptionRows = signal<Truck[]>([]);
  readonly readTrucks = computed<Truck[]>(() => this.trucksOptionRows());
  readonly tripsOptionsRequest = (search: string) =>
    this.tripsService.list({ search, pageSize: 100 }).pipe(
      takeUntil(this.companyChanges.pipe(skip(1))),
      tap((page) => this.tripsOptionRows.set(page.data)),
    );
  readonly trucksOptionsRequest = (search: string) =>
    this.trucksService.list({ search, pageSize: 100 }).pipe(
      takeUntil(this.companyChanges.pipe(skip(1))),
      tap((page) => this.trucksOptionRows.set(page.data)),
    );
  readonly filterOptions = signal<Record<string, string[]>>({});
  private readonly vendorFilterService = inject(VendorsService);
  private readonly truckFilterService = inject(TrucksService);
  private readonly categoryFilterService = inject(ExpenseCategoriesService);
  private readonly tripFilterService = inject(TripsService);
  private readonly loadFilterService = inject(LoadsService);
  private readonly openedFilters = new Set<string>();
  openFilter(field: string) {
    if (this.openedFilters.has(field)) return;
    this.openedFilters.add(field);
    switch (field) {
      case 'vendor':
        this.vendorFilterService
          .list({ pageSize: 100 })
          .pipe(takeUntil(this.companyChanges.pipe(skip(1))), takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: (page) =>
              this.filterOptions.update((options) => ({
                ...options,
                [field]: page.data.map((row) => row.name),
              })),
            error: () => {
              this.openedFilters.delete(field);
            },
          });
        break;
      case 'truck':
        this.truckFilterService
          .list({ pageSize: 100 })
          .pipe(takeUntil(this.companyChanges.pipe(skip(1))), takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: (page) =>
              this.filterOptions.update((options) => ({
                ...options,
                [field]: page.data.map((row) => row.unitNumber),
              })),
            error: () => {
              this.openedFilters.delete(field);
            },
          });
        break;
      case 'category':
        this.categoryFilterService
          .list({ pageSize: 100 })
          .pipe(takeUntil(this.companyChanges.pipe(skip(1))), takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: (page) =>
              this.filterOptions.update((options) => ({
                ...options,
                [field]: page.data.map((row) => row.name),
              })),
            error: () => {
              this.openedFilters.delete(field);
            },
          });
        break;
      case 'trip':
        this.tripFilterService
          .list({ pageSize: 100 })
          .pipe(takeUntil(this.companyChanges.pipe(skip(1))), takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: (page) =>
              this.filterOptions.update((options) => ({
                ...options,
                [field]: page.data.map((row) => row.tripNumber),
              })),
            error: () => {
              this.openedFilters.delete(field);
            },
          });
        break;
      case 'load':
        this.loadFilterService
          .list({ pageSize: 100 })
          .pipe(takeUntil(this.companyChanges.pipe(skip(1))), takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: (page) =>
              this.filterOptions.update((options) => ({
                ...options,
                [field]: page.data.map((row) => row.loadNumber),
              })),
            error: () => {
              this.openedFilters.delete(field);
            },
          });
        break;
    }
  }

  a = inject(ActionsService);
  query = signal('');
  category = signal('');
  truck = signal('');
  trip = signal('');
  columns = expenseColumns;
  categories = computed(() => this.readExpenseCategories().filter((c) => c.active && c.parentId));
  filtered = computed(() => this.readExpenses().map(expenseRow));
}
