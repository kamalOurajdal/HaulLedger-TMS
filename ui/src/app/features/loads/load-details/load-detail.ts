import { TableSort } from '../../../shared/components/table-sorting';
import { CommonModule } from '@angular/common';
import { Component, computed, DestroyRef, inject, linkedSignal, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { TabsModule } from 'primeng/tabs';
import {
  combineLatest,
  filter,
  firstValueFrom,
  startWith,
  Subject,
  switchMap,
  take,
  tap,
} from 'rxjs';
import { AuthStore } from '../../../core/auth/auth-store';
import { ActionsService } from '../../../core/services/actions.service';
import { Column, DataTable } from '../../../shared/components/data-table';
import {
  documentColumns,
  expenseColumns,
  invoiceColumns,
} from '../../../shared/components/domain-columns';
import { SHARED } from '../../../shared/components/ui';
import { financialSummary } from '../../../shared/utils/financial-summary';
import { requestState } from '../../../shared/utils/request-state';
import { invoiceRow, loadView, expenseRow } from '../../../shared/utils/view-rows';
import { DocumentRecord } from '../../documents/documents.models';
import { Expense } from '../../expenses/expenses.models';
import { Invoice } from '../../invoices/invoices.models';
import { Load, LoadStatus } from '../loads.models';
import { LoadsService } from '../loads.service';
import { LoadRoute } from './route/route';

@Component({
  selector: 'app-load-detail',
  imports: [CommonModule, RouterLink, ButtonModule, TabsModule, LoadRoute, ...SHARED, DataTable],
  templateUrl: './load-detail.html',
})
export class LoadDetail {
  protected readonly actionService = inject(ActionsService);
  loadService = inject(LoadsService);
  private readonly destroyRef = inject(DestroyRef);
  readonly authStore = inject(AuthStore);
  readonly activatedRoute = inject(ActivatedRoute);

  invoiceColumns = invoiceColumns;
  expenseColumns = expenseColumns;
  documentColumns = documentColumns;
  stopColumns: Column[] = [];
  readonly expensesPageChanges = new Subject<number>();
  number = Number;
  readonly refreshTick = signal(0);

  private readonly companyChanges = toObservable(this.authStore.company);
  private readonly routeParams = toSignal(this.activatedRoute.paramMap);
  readonly recordId = computed(() => this.routeParams()?.get('id') ?? '');

  readonly readDetail = computed(() => this.detailState()?.value);
  readonly financials = computed(() => this.readDetail()?.financials ?? {});
  readonly loading = computed(() => this.detailState()?.loading ?? true);
  readonly error = computed(() => this.detailState()?.error ?? '');

  readonly selectedTab = signal('Overview');
  private readonly selectedTab$ = toObservable(this.selectedTab);
  readonly documentsPageChanges = new Subject<number>();

  readonly invoicesPageChanges = new Subject<number>();

  readonly readDocuments = computed<DocumentRecord[]>(
    () => (this.documentsState()?.value?.data ?? []) as DocumentRecord[],
  );
  readonly readExpenses = computed<Expense[]>(
    () => (this.expensesState()?.value?.data ?? []) as Expense[],
  );
  readonly readInvoices = computed<Invoice[]>(
    () => (this.invoicesState()?.value?.data ?? []) as Invoice[],
  );

  load = this.readDetail;
  view = computed(() => (this.load() ? this.readLoadView(this.load()!) : undefined));
  // Retain only this record's geometry while refreshing, underneath inert skeletons.
  readonly displayLoad = linkedSignal<
    {
      record: ReturnType<LoadDetail['readDetail']>;
      loading: boolean;
      id: string;
      companyId: string | undefined;
    },
    ReturnType<LoadDetail['readDetail']>
  >({
    source: () => ({
      record: this.load(),
      loading: this.loading(),
      id: this.recordId(),
      companyId: this.authStore.company()?.id,
    }),
    computation: (source, previous) => {
      if (source.record?.id === source.id && source.record?.companyId === source.companyId) {
        return source.record;
      }
      return source.loading &&
        source.id === previous?.source.id &&
        source.companyId === previous.source.companyId
        ? previous.value
        : undefined;
    },
  });
  readonly displayView = computed(() => {
    const load = this.displayLoad();
    return load ? loadView(load, load.financials) : undefined;
  });
  readonly displayProfit = computed(() => {
    const load = this.displayLoad();
    return financialSummary(load?.financials['load:' + load.id]).profit;
  });
  financial = computed(() => this.readLoadFinance(this.load()?.id || ''));
  expenses = computed(() =>
    this.readExpenses()
      .filter((expense) => expense.loadId === this.load()?.id)
      .map(expenseRow),
  );
  invoices = computed(() => this.readInvoices().map(invoiceRow));
  documents = computed(() =>
    this.readDocuments().filter((document) => document.loadId === this.load()?.id),
  );

  ngOnInit(): void {
    this.actionService.saved
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.refresh());
  }

  refresh() {
    this.refreshTick.update((n) => n + 1);
  }

  readonly detailState = toSignal(
    combineLatest([
      toObservable(this.recordId),
      toObservable(this.refreshTick),
      this.companyChanges,
    ]).pipe(switchMap(([id]) => requestState(this.loadService.get(id)))),
  );

  readonly documentsSort = signal<TableSort>({});
  readonly documentsState = toSignal(
    combineLatest([
      toObservable(this.recordId),
      toObservable(this.refreshTick),
      this.companyChanges,
      toObservable(this.documentsSort),
    ]).pipe(
      switchMap(([id, , , sort]) =>
        this.selectedTab$.pipe(
          filter((tab) => ['Documents'].includes(tab)),
          take(1),
          switchMap(() =>
            this.documentsPageChanges.pipe(
              startWith(1),
              switchMap((page) => requestState(this.loadService.documents(id, page, { ...sort }))),
            ),
          ),
          startWith(undefined),
        ),
      ),
    ),
  );

  readonly expensesSort = signal<TableSort>({});
  readonly expensesState = toSignal(
    combineLatest([
      toObservable(this.recordId),
      toObservable(this.refreshTick),
      this.companyChanges,
      toObservable(this.expensesSort),
    ]).pipe(
      switchMap(([id, , , sort]) =>
        this.selectedTab$.pipe(
          filter((tab) => ['Expenses'].includes(tab)),
          take(1),
          switchMap(() =>
            this.expensesPageChanges.pipe(
              startWith(1),
              switchMap((page) => requestState(this.loadService.expenses(id, page, { ...sort }))),
            ),
          ),
          startWith(undefined),
        ),
      ),
    ),
  );

  readonly invoicesSort = signal<TableSort>({});
  readonly invoicesState = toSignal(
    combineLatest([
      toObservable(this.recordId),
      toObservable(this.refreshTick),
      this.companyChanges,
      toObservable(this.invoicesSort),
    ]).pipe(
      switchMap(([id, , , sort]) =>
        this.selectedTab$.pipe(
          filter((tab) => ['Invoices'].includes(tab)),
          take(1),
          switchMap(() =>
            this.invoicesPageChanges.pipe(
              startWith(1),
              switchMap((page) => requestState(this.loadService.invoices(id, page, { ...sort }))),
            ),
          ),
          startWith(undefined),
        ),
      ),
    ),
  );

  readLoadFinance(id: string) {
    return financialSummary(this.financials()['load:' + id]);
  }
  readLoadView(load: Load) {
    return loadView(load, this.financials());
  }

  cancel() {
    this.actionService.confirm('Cancel this load?', async () => {
      await firstValueFrom(
        this.loadService.updateLoad(this.load()!.id, LoadStatus.CANCELLED).pipe(
          tap(() => this.refresh()),
          takeUntilDestroyed(this.destroyRef),
        ),
      );
      this.actionService.notify('Load cancelled.');
    });
  }

  deliver() {
    if (!this.load()) return;
    this.actionService.confirm('Mark this commercial load delivered?', async () => {
      await firstValueFrom(
        this.loadService
          .updateLoad(this.load()!.id, LoadStatus.DELIVERED, this.view()?.tripId)
          .pipe(
            tap(() => this.refresh()),
            takeUntilDestroyed(this.destroyRef),
          ),
      );
      this.actionService.notify('Load marked delivered. Add a POD to complete the paperwork.');
    });
  }

  remove() {
    if (!this.load() || !this.view()?.tripId) return;
    const loadId = this.load()!.id;
    const tripId = this.view()!.tripId!;
    this.actionService.confirm(
      `Remove ${loadId} from Trip ${tripId}? The load will become available for dispatch again.`,
      async () => {
        await firstValueFrom(
          this.loadService.removeLoadFromTrip(loadId, tripId).pipe(
            tap(() => this.refresh()),
            takeUntilDestroyed(this.destroyRef),
          ),
        );
        this.actionService.notify(
          `${loadId} removed from ${tripId} and is available for dispatch.`,
        );
      },
    );
  }
}
