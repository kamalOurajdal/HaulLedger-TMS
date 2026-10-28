import { TableSort } from '../../shared/components/table-sorting';
import { CommonModule } from '@angular/common';
import { Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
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
} from 'rxjs';
import { AuthStore } from '../../core/auth/auth-store';
import { INVOICE_STATUSES } from '../../core/config/domain-options';
import { ActionsService } from '../../core/services/actions.service';
import { DataTable } from '../../shared/components/data-table';
import { invoiceColumns } from '../../shared/components/domain-columns';
import { RemotePageState } from '../../shared/components/remote-page-state';
import { SHARED } from '../../shared/components/ui';
import { requestState } from '../../shared/utils/request-state';
import { invoiceRow } from '../../shared/utils/view-rows';
import { CustomersService } from '../customers/customers.service';
import { Invoice } from './invoices.models';
import { InvoicesService } from './invoices.service';

@Component({
  selector: 'app-invoices',
  imports: [
    RemotePageState,
    CommonModule,
    FormsModule,
    RouterLink,
    ButtonModule,
    SelectModule,
    InputTextModule,
    ...SHARED,
    DataTable,
  ],
  templateUrl: './invoices.html',
})
export class Invoices {
  data = inject(InvoicesService);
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
    this.filterOptions.set({});
    this.openedFilters.clear();
  });
  readonly sort = signal<TableSort>({});
  private readonly sortChanges = toObservable(this.sort);
  readonly columnFilter = signal('');
  private readonly filtersQuery = computed(() => ({
    ...{
      search: this.query(),
      status: this.status(),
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
  readonly readInvoices = computed<Invoice[]>(() => this.listState()?.value?.data ?? []);
  readonly filterOptions = signal<Record<string, string[]>>({});
  private readonly customerFilterService = inject(CustomersService);
  private readonly openedFilters = new Set<string>();
  openFilter(field: string) {
    if (this.openedFilters.has(field)) return;
    this.openedFilters.add(field);
    switch (field) {
      case 'customer':
        this.customerFilterService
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
    }
  }

  a = inject(ActionsService);
  query = signal('');
  status = signal('');
  statuses = [...INVOICE_STATUSES];
  rows = computed(() => this.readInvoices().map((i) => invoiceRow(i)));
  columns = invoiceColumns;
}
