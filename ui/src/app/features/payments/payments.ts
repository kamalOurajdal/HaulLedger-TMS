import { map } from 'rxjs';
import { CommonModule } from '@angular/common';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import {
  Subject,
  combineLatest,
  debounceTime,
  distinctUntilChanged,
  shareReplay,
  startWith,
  switchMap,
} from 'rxjs';
import { AuthStore } from '../../core/auth/auth-store';
import { ActionsService } from '../../core/services/actions.service';
import { Column, DataTable } from '../../shared/components/data-table';
import { RemotePageState } from '../../shared/components/remote-page-state';
import { resourceFilterState } from '../../shared/components/resource-filters/resource-filter-state';
import { SHARED } from '../../shared/components/ui';
import { requestState } from '../../shared/utils/request-state';
import { recordLabel } from '../../shared/utils/view-rows';
import { Payment } from './payments.models';
import { PaymentsService } from './payments.service';
import { AppRessource } from '../../core/config/domain-options';

@Component({
  selector: 'app-payments',
  imports: [
    RemotePageState,
    CommonModule,
    FormsModule,
    RouterLink,
    ButtonModule,
    InputTextModule,
    ...SHARED,
    DataTable,
  ],
  templateUrl: './payments.html',
})
export class Payments {
  readonly recordLabel = recordLabel;
  data = inject(PaymentsService);
  private readonly destroyRef = inject(DestroyRef);
  readonly auth = inject(AuthStore);
  readonly refreshTick = signal(0);
  resource = AppRessource.PAYMENTS;
  refresh() {
    this.refreshTick.update((n) => n + 1);
  }
  private readonly savedSubscription = inject(ActionsService)
    .saved.pipe(takeUntilDestroyed())
    .subscribe(() => this.refresh());
  private readonly companyChanges = toObservable(this.auth.company);
  readonly resourceFilters = resourceFilterState(this.resource);
  private readonly filtersQuery = computed(() => ({
    ...{ search: this.query() },
    ...this.resourceFilters.query(),
  }));
  private readonly filters$ = toObservable(this.filtersQuery).pipe(
    debounceTime(350),
    distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
    shareReplay({ bufferSize: 1, refCount: true }),
  );
  readonly pageChanges = new Subject<{ page: number; pageSize: number }>();
  private readonly refreshChanges = toObservable(this.refreshTick);
  readonly listState = toSignal(
    combineLatest([this.filters$, this.companyChanges]).pipe(
      switchMap(([query]) =>
        combineLatest([
          this.pageChanges.pipe(startWith({ page: 1, pageSize: 10 })),
          this.refreshChanges,
        ]).pipe(switchMap(([page]) => requestState(this.data.list({ ...query, ...page })))),
      ),
    ),
  );
  private readonly dataFilters$ = this.filters$.pipe(
    map(({ sortBy, sortOrder, ...filters }) => filters),
    distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
  );
  readonly statsState = toSignal(
    combineLatest([this.dataFilters$, toObservable(this.refreshTick), this.companyChanges]).pipe(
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
  readonly readPayments = computed<Payment[]>(() => this.listState()?.value?.data ?? []);
  readPaymentInvoices(paymentId: string) {
    return this.readPayments().find((p) => p.id === paymentId)?.paymentAllocation_payment ?? [];
  }

  a = inject(ActionsService);
  query = signal('');
  rows = computed(() =>
    this.readPayments().map((p) => ({
      ...p,
      customer: this.recordLabel(p.customer),
      invoices: this.readPaymentInvoices(p.id)
        .map((a) => this.recordLabel(a.invoice))
        .join(', '),
      status: p.reversedAt ? 'REVERSED' : 'COMPLETED',
    })),
  );

  columns: Column[] = [
    { field: 'invoices', label: 'Invoices' },
    { field: 'customer', label: 'Customer' },
    { field: 'paymentDate', label: 'Date', type: 'date' },
    { field: 'amount', label: 'Amount', type: 'money' },
    { field: 'method', label: 'Method' },
    { field: 'referenceNumber', label: 'Reference' },
    { field: 'status', label: 'Status', type: 'status' },
  ];
}
