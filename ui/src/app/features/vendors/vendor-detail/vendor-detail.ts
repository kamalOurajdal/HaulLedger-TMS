import { MenuModule } from 'primeng/menu';
import { LifecycleActionsService } from '../../../core/services/lifecycle-actions.service';
import { LifecycleRecord } from '../../../domain/models/lifecycle';
import { CommonModule } from '@angular/common';
import { Component, computed, DestroyRef, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { TabsModule } from 'primeng/tabs';
import { TextareaModule } from 'primeng/textarea';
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
import { DataTable } from '../../../shared/components/data-table';
import {
  documentColumns,
  expenseColumns,
  fuelColumns,
  maintenanceColumns,
} from '../../../shared/components/domain-columns';
import { RemotePageState } from '../../../shared/components/remote-page-state';
import { TableSort } from '../../../shared/components/table-sorting';
import { SHARED } from '../../../shared/components/ui';
import { requestState } from '../../../shared/utils/request-state';
import { expenseRow, fuelRow, maintenanceRow } from '../../../shared/utils/view-rows';
import { DetailLoading } from '../../detail-loading';
import { DocumentRecord } from '../../documents/documents.models';
import { Expense } from '../../expenses/expenses.models';
import { FuelTransaction } from '../../fuel/fuel.models';
import { MaintenanceRecord } from '../../maintenance/maintenance.models';
import { VendorsService } from '../vendors.service';

@Component({
  selector: 'app-vendor-detail',
  imports: [
    MenuModule,
    DetailLoading,
    RemotePageState,
    CommonModule,
    FormsModule,
    RouterLink,
    ButtonModule,
    TabsModule,
    TextareaModule,
    ...SHARED,
    DataTable,
  ],
  templateUrl: './vendor-detail.html',
})
export class VendorDetail {
  readonly lifecycleActions = inject(LifecycleActionsService);
  lifecycleMenuItems(record: LifecycleRecord) {
    return this.lifecycleActions.menuItems('vendors', record);
  }
  private readonly commandDestroy = inject(DestroyRef);
  data = inject(VendorsService);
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
  private readonly routeParams = toSignal(inject(ActivatedRoute).paramMap);
  readonly recordId = computed(() => this.routeParams()?.get('id') ?? '');
  readonly detailState = toSignal(
    combineLatest([
      toObservable(this.recordId),
      toObservable(this.refreshTick),
      this.companyChanges,
    ]).pipe(switchMap(([id]) => requestState(this.data.get(id)))),
  );
  readonly readDetail = computed(() => this.detailState()?.value);
  readonly financials = computed(() => this.readDetail()?.financials ?? {});
  readonly loading = computed(() => this.detailState()?.loading ?? true);
  readonly error = computed(() => this.detailState()?.error ?? '');
  readonly selectedTab = signal('Overview');
  private readonly selectedTab$ = toObservable(this.selectedTab);
  readonly documentsPageChanges = new Subject<number>();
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
              switchMap((page) => requestState(this.data.documents(id, page, { ...sort }))),
            ),
          ),
          startWith(undefined),
        ),
      ),
    ),
  );
  readonly expensesPageChanges = new Subject<number>();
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
              switchMap((page) => requestState(this.data.expenses(id, page, { ...sort }))),
            ),
          ),
          startWith(undefined),
        ),
      ),
    ),
  );
  readonly maintenancePageChanges = new Subject<number>();
  readonly maintenanceSort = signal<TableSort>({});
  readonly maintenanceState = toSignal(
    combineLatest([
      toObservable(this.recordId),
      toObservable(this.refreshTick),
      this.companyChanges,
      toObservable(this.maintenanceSort),
    ]).pipe(
      switchMap(([id, , , sort]) =>
        this.selectedTab$.pipe(
          filter((tab) => ['Maintenance'].includes(tab)),
          take(1),
          switchMap(() =>
            this.maintenancePageChanges.pipe(
              startWith(1),
              switchMap((page) => requestState(this.data.maintenance(id, page, { ...sort }))),
            ),
          ),
          startWith(undefined),
        ),
      ),
    ),
  );
  readonly fuelsPageChanges = new Subject<number>();
  readonly fuelsSort = signal<TableSort>({});
  readonly fuelsState = toSignal(
    combineLatest([
      toObservable(this.recordId),
      toObservable(this.refreshTick),
      this.companyChanges,
      toObservable(this.fuelsSort),
    ]).pipe(
      switchMap(([id, , , sort]) =>
        this.selectedTab$.pipe(
          filter((tab) => ['Fuel Transactions'].includes(tab)),
          take(1),
          switchMap(() =>
            this.fuelsPageChanges.pipe(
              startWith(1),
              switchMap((page) => requestState(this.data.fuel(id, page, { ...sort }))),
            ),
          ),
          startWith(undefined),
        ),
      ),
    ),
  );
  readonly readDocuments = computed<DocumentRecord[]>(
    () => (this.documentsState()?.value?.data ?? []) as DocumentRecord[],
  );
  readonly readExpenses = computed<Expense[]>(
    () => (this.expensesState()?.value?.data ?? []) as Expense[],
  );
  readonly readFuels = computed<FuelTransaction[]>(
    () => (this.fuelsState()?.value?.data ?? []) as FuelTransaction[],
  );
  readonly readMaintenance = computed<MaintenanceRecord[]>(
    () => (this.maintenanceState()?.value?.data ?? []) as MaintenanceRecord[],
  );

  a = inject(ActionsService);
  route = inject(ActivatedRoute);
  params = toSignal(this.route.paramMap);
  kind: 'customers' | 'vendors' = 'vendors';
  id = computed(() => this.params()?.get('id') || '');
  entity = this.readDetail;
  name = computed(() => this.entity()?.name || '');
  notes = '';
  constructor() {
    effect(() => {
      this.notes = this.entity()?.notes ?? '';
    });
  }
  finance = computed(
    () =>
      this.financials()[(this.kind === 'customers' ? 'customer:' : 'vendor:') + this.id()] ?? {},
  );
  tabs = ['Overview', 'Expenses', 'Fuel Transactions', 'Maintenance', 'Documents'];
  expenses = computed(() =>
    this.readExpenses()
      .filter((e) => e.vendorId === this.id())
      .map(expenseRow),
  );
  fuel = computed(() =>
    this.readFuels()
      .filter((f) => f.vendorId === this.id())
      .map((f) => fuelRow(f)),
  );
  maintenance = computed(() =>
    this.readMaintenance()
      .filter((m) => m.vendorId === this.id())
      .map((m) => maintenanceRow(m)),
  );
  documents = computed(() => this.readDocuments());
  revenue = computed(() => Number(this.finance()['revenue'] ?? 0));
  spend = computed(() => Number(this.finance()['spend'] ?? 0));
  outstanding = computed(() => Number(this.finance()['outstanding'] ?? 0));
  details() {
    const e = this.entity();
    if (!e) return [];
    const fields = [
      ['Vendor type', e.type],
      ['Phone', e.phone],
      ['Email', e.email],
      ['Address', e.address],
      ['Notes', e.notes],
    ];
    return fields;
  }
  async saveNotes() {
    await this.a.run(async () => {
      await firstValueFrom(
        this.data.saveVendorNotes(this.id(), this.notes).pipe(
          tap(() => this.refresh()),
          takeUntilDestroyed(this.commandDestroy),
        ),
      );
      this.a.notify('Customer notes saved.');
    });
  }
  expenseColumns = expenseColumns;
  fuelColumns = fuelColumns;
  documentColumns = documentColumns;
  maintenanceColumns = maintenanceColumns;
}
