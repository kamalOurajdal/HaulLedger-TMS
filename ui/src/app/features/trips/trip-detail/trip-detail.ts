import { MenuModule } from 'primeng/menu';
import { LifecycleActionsService } from '../../../core/services/lifecycle-actions.service';
import { LifecycleRecord } from '../../../domain/models/lifecycle';
import { CommonModule } from '@angular/common';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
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
import { DataTable } from '../../../shared/components/data-table';
import {
  documentColumns,
  expenseColumns,
  fuelColumns,
} from '../../../shared/components/domain-columns';
import { RelationshipStrip } from '../../../shared/components/relationship-strip';
import { RemotePageState } from '../../../shared/components/remote-page-state';
import { TableSort } from '../../../shared/components/table-sorting';
import { SHARED } from '../../../shared/components/ui';
import { financialSummary } from '../../../shared/utils/financial-summary';
import { requestState } from '../../../shared/utils/request-state';
import { expenseRow, fuelRow, loadView } from '../../../shared/utils/view-rows';
import { DetailLoading } from '../../detail-loading';
import { DocumentRecord } from '../../documents/documents.models';
import { Expense } from '../../expenses/expenses.models';
import { FuelTransaction } from '../../fuel/fuel.models';
import { Load } from '../../loads/loads.models';
import { LoadsService } from '../../loads/loads.service';
import { TripPerDiem } from '../../per-diems/trip-per-diem/trip-per-diem';
import { TripExecutionDialog } from './trip-execution-dialog';
import { Trip, TripLoad } from '../trips.models';
import { TripsService } from '../trips.service';
import { AppRessource } from '../../../core/config/domain-options';

@Component({
  selector: 'app-trip-detail',
  imports: [
    MenuModule,
    DetailLoading,
    RemotePageState,
    TripPerDiem,
    TripExecutionDialog,
    CommonModule,
    FormsModule,
    RouterLink,
    ButtonModule,
    TabsModule,
    ...SHARED,
    DataTable,
    RelationshipStrip,
  ],
  templateUrl: './trip-detail.html',
})
export class TripDetail {
  readonly lifecycleActions = inject(LifecycleActionsService);
  lifecycleMenuItems(record: LifecycleRecord) {
    return this.lifecycleActions.menuItems('trips', record);
  }
  private readonly commandDestroy = inject(DestroyRef);
  perDiemOpen = signal(false);
  private loadsService = inject(LoadsService);
  data = inject(TripsService);
  private readonly destroyRef = inject(DestroyRef);
  readonly auth = inject(AuthStore);
  readonly refreshTick = signal(0);
  appResource = AppRessource;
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
  readonly loadsPageChanges = new Subject<number>();
  readonly loadsState = toSignal(
    combineLatest([
      toObservable(this.recordId),
      toObservable(this.refreshTick),
      this.companyChanges,
    ]).pipe(
      switchMap(([id]) =>
        this.selectedTab$.pipe(
          filter((tab) => ['Loads'].includes(tab)),
          take(1),
          switchMap(() =>
            this.loadsPageChanges.pipe(
              startWith(1),
              switchMap((page) => requestState(this.data.loads(id, page))),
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
          filter((tab) => ['Fuel'].includes(tab)),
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
  readonly readLoads = computed<Load[]>(() => (this.loadsState()?.value?.data ?? []) as Load[]);
  readonly readTripLoadLinks = computed<TripLoad[]>(() =>
    this.readTrips().flatMap((row) => row.tripLoad_trip ?? []),
  );
  readonly readTrips = computed<Trip[]>(() => (this.readDetail() ? [this.readDetail()!] : []));
  readLoadView(load: Load) {
    return loadView(load);
  }
  readTripExpenses(id: string) {
    return this.readExpenses().filter((e) => e.tripId === id);
  }
  readTripFinance(id: string) {
    return financialSummary(this.financials()['trip:' + id]);
  }
  readTripLoads(id: string) {
    return (
      this.readTrips()
        .find((t) => t.id === id)
        ?.tripLoad_trip?.filter((l) => l.status !== 'REMOVED')
        .flatMap((l) => (l.load ? [l.load] : [])) ?? []
    );
  }

  a = inject(ActionsService);
  params = toSignal(inject(ActivatedRoute).paramMap);
  trip = this.readDetail;
  financial = computed(() => this.readTripFinance(this.trip()?.id || ''));
  loads = computed(() => this.readLoads());
  assignments = computed(() =>
    this.readTripLoadLinks()
      .filter(
        (assignment) => assignment.tripId === this.trip()?.id && assignment.status !== 'REMOVED',
      )
      .sort((a, b) => a.sequence - b.sequence),
  );
  expenses = computed(() => this.readTripExpenses(this.trip()?.id || '').map(expenseRow));
  fuels = computed(() =>
    this.readFuels()
      .filter((f) => f.tripId === this.trip()?.id)
      .map((f) => fuelRow(f)),
  );
  documents = computed(() => this.readDocuments());
  expenseColumns = expenseColumns;
  fuelColumns = fuelColumns;
  documentColumns = documentColumns;
  remove(id: string) {
    this.a.confirm(
      `Remove ${id} from Trip ${this.trip()?.id}? The load will become available for dispatch again.`,
      async () => {
        await firstValueFrom(
          this.loadsService.removeFromTrip(id, this.trip()!.id).pipe(
            tap(() => this.refresh()),
            takeUntilDestroyed(this.commandDestroy),
          ),
        );
        this.a.notify(`${id} is available for dispatch again.`);
      },
    );
  }
  loadFor(loadId: string) {
    return this.readDetail()?.tripLoad_trip?.find((link) => link.loadId === loadId)?.load;
  }
}
