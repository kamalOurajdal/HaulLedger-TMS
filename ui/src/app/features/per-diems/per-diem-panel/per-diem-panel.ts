import { CommonModule } from '@angular/common';
import {
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MenuModule } from 'primeng/menu';
import { PaginatorModule } from 'primeng/paginator';
import { SelectModule } from 'primeng/select';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { TextareaModule } from 'primeng/textarea';
import {
  Observable,
  Subject,
  combineLatest,
  debounceTime,
  firstValueFrom,
  skip,
  switchMap,
  takeUntil,
  tap,
} from 'rxjs';
import { AuthStore } from '../../../core/auth/auth-store';
import { AppRessource, PER_DIEM_STATUSES } from '../../../core/config/domain-options';
import { ActionsService } from '../../../core/services/actions.service';
import { LifecycleActionsService } from '../../../core/services/lifecycle-actions.service';
import { LifecycleRecord } from '../../../domain/models/lifecycle';
import {
  defaultFilterValue,
  resourceFilterState,
} from '../../../shared/components/resource-filters/resource-filter-state';
import { SHARED } from '../../../shared/components/ui';
import { RemoteSelect } from '../../../shared/forms/remote-select';
import { requestState } from '../../../shared/utils/request-state';
import { Driver } from '../../drivers/drivers.models';
import { DriversService } from '../../drivers/drivers.service';
import { Trip } from '../../trips/trips.models';
import { TripsService } from '../../trips/trips.service';
import { PerDiemEntry, PerDiemStatus } from '../per-diems.models';
import { PerDiemPage, PerDiemsService } from '../per-diems.service';
export function dayString(date: Date | null): string {
  return date
    ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
    : '';
}
@Component({
  selector: 'app-per-diem-panel',
  imports: [
    MenuModule,
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    RouterLink,
    TableModule,
    ButtonModule,
    DialogModule,
    SelectModule,
    SkeletonModule,
    InputTextModule,
    DatePickerModule,
    PaginatorModule,
    TextareaModule,
    RemoteSelect,
    ...SHARED,
  ],
  templateUrl: './per-diem-panel.html',
})
export class PerDiemPanel {
  readonly lifecycleActions = inject(LifecycleActionsService);
  lifecycleMenuItems(record: LifecycleRecord) {
    return this.lifecycleActions.menuItems('per-diems', record);
  }
  protected readonly skeletonRows = Array.from({ length: 10 }, (_, index) => ({
    id: `skeleton-${index}`,
  }));
  protected readonly skeletonColumns = Array.from({ length: 10 }, (_, index) => index);
  protected readonly compactSkeletonColumns = this.skeletonColumns.slice(0, 9);
  readonly canManage = computed(() =>
    ['OWNER', 'ADMIN', 'ACCOUNTANT'].includes(this.auth.user()?.role ?? ''),
  );
  readonly auth = inject(AuthStore);
  readonly destroyRef = inject(DestroyRef);
  owned = input(false);
  pageData = input<PerDiemPage>();
  pageLoading = input(false);
  pageError = input('');
  loadPage = output<Record<string, unknown>>();
  driverId = input('');
  tripId = input('');
  showSummary = input(false);
  changed = output<void>();
  store = inject(PerDiemsService);
  resource = AppRessource.PER_DIEMS;
  private readonly lifecycleSaved = inject(ActionsService)
    .saved.pipe(takeUntilDestroyed())
    .subscribe(() => {
      this.selected = [];
      this.load();
      this.changed.emit();
    });
  private readonly queries = new Subject<Record<string, unknown>>();
  private readonly companyChanges = toObservable(this.auth.company);
  private readonly listState = toSignal(
    combineLatest([this.queries.pipe(debounceTime(350)), this.companyChanges]).pipe(
      switchMap(([query]) => requestState(this.store.list(query))),
    ),
  );
  readonly result = computed(() => (this.owned() ? this.pageData() : this.listState()?.value));
  readonly entries = computed(() => this.result()?.data ?? []);
  readonly loading = computed(() =>
    this.owned() ? this.pageLoading() : (this.listState()?.loading ?? true),
  );
  readonly readError = computed(() =>
    this.owned() ? this.pageError() : (this.listState()?.error ?? ''),
  );
  readonly error = signal('');
  readonly busy = signal(false);
  private readonly driversService = inject(DriversService);
  private readonly tripsService = inject(TripsService);
  readonly drivers = signal<Driver[]>([]);
  readonly trips = signal<Trip[]>([]);
  readonly driverOptions = computed(() =>
    this.drivers().map((driver) => ({
      ...driver,
      label: driver.firstName + ' ' + driver.lastName,
    })),
  );
  readonly driverOptionsRequest = (search: string) =>
    this.driversService.list({ search, pageSize: 100 }).pipe(
      takeUntil(this.companyChanges.pipe(skip(1))),
      tap((page) => this.drivers.set(page.data)),
    );
  readonly tripOptionsRequest = (search: string) =>
    this.tripsService.list({ search, pageSize: 100 }).pipe(
      takeUntil(this.companyChanges.pipe(skip(1))),
      tap((page) => this.trips.set(page.data)),
    );
  private fb = inject(FormBuilder).nonNullable;
  statuses = [...PER_DIEM_STATUSES];
  driver = '';
  trip = '';
  status: PerDiemStatus | '' = '';
  search = '';
  from: Date | null = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  to: Date | null = new Date();
  readonly resourceFilters = resourceFilterState(this.resource, {
    url: inject(ActivatedRoute).snapshot.routeConfig?.path === 'per-diems',
    defaults: {
      ...defaultFilterValue(this.resource),
      filters:
        inject(ActivatedRoute).snapshot.routeConfig?.path === 'per-diems'
          ? [
              {
                field: 'date',
                operator: 'between',
                value: dayString(this.from),
                end: dayString(this.to),
              },
            ]
          : [],
    },
  });
  selected: PerDiemEntry[] = [];
  reviewRows: PerDiemEntry[] = [];
  reviewOpen = false;
  reason = '';
  manualOpen = false;
  editing: PerDiemEntry | null = null;
  dialogError = signal('');
  page = 1;
  pageSize = 25;
  total = computed(() => this.result()?.meta.total ?? 0);
  form = this.fb.group({
    driverId: ['', Validators.required],
    tripId: [''],
    date: this.fb.control<Date | null>(new Date(), Validators.required),
    baseRate: this.fb.control<number | null>(null, [Validators.required, Validators.min(0.01)]),
    percentage: [100, [Validators.required, Validators.min(0.01), Validators.max(100)]],
    notes: ['', Validators.maxLength(2000)],
  });
  constructor() {
    effect(() => {
      this.resourceFilters.value();
      this.load(true);
    });
    effect(() => {
      this.auth.company();
      this.drivers.set([]);
      this.trips.set([]);
      this.selected = [];
      this.reviewRows = [];
      this.reviewOpen = false;
      this.manualOpen = false;
    });
    effect(() => {
      this.driver = this.driverId();
      this.trip = this.tripId();
      if (this.driver || this.trip) {
        this.from = null;
        this.to = null;
      }
      if (!this.owned()) void this.load();
    });
  }
  load(reset = false) {
    if (reset) this.page = 1;
    this.selected = [];
    const query = {
      ...this.resourceFilters.query(),
      driverId: this.driverId() || this.driver,
      tripId: this.tripId() || this.trip,
      status: this.status,
      search: this.search,
      page: this.page,
      pageSize: this.pageSize,
    };
    if (this.owned()) this.loadPage.emit(query);
    else this.queries.next(query);
  }
  private async mutate(work: () => Observable<unknown>) {
    if (this.busy()) return false;
    this.busy.set(true);
    this.error.set('');
    try {
      await firstValueFrom(work().pipe(takeUntilDestroyed(this.destroyRef)));
      this.load();
      return true;
    } catch (error) {
      this.error.set((error as Error).message);
      return false;
    } finally {
      this.busy.set(false);
    }
  }
  summary(status: PerDiemStatus) {
    return this.result()?.summary?.[status] ?? { count: 0, amount: 0 };
  }
  review(rows: PerDiemEntry[]) {
    this.reviewRows = rows;
    this.reason = '';
    this.reviewOpen = true;
  }
  reviewTotal() {
    return this.reviewRows.reduce((sum, row) => sum + Number(row.amount ?? 0), 0);
  }
  canApprove() {
    return (
      this.reviewRows.length > 0 &&
      this.reviewRows.every((r) => r.status === 'SUGGESTED' && !r.settlementId)
    );
  }
  canReject() {
    return (
      this.reviewRows.length > 0 &&
      this.reviewRows.every((r) => ['SUGGESTED', 'APPROVED'].includes(r.status) && !r.settlementId)
    );
  }
  async act(action: 'approve' | 'reject') {
    if (
      await this.mutate(() =>
        this.store.review(
          action,
          this.reviewRows.map((r) => r.id),
          this.reason || undefined,
        ),
      )
    ) {
      this.reviewOpen = false;
      this.changed.emit();
    }
  }
  async revise(row: PerDiemEntry) {
    if (await this.mutate(() => this.store.revise(row.id))) {
      this.reviewOpen = false;
      this.changed.emit();
    }
  }
  manual(row?: PerDiemEntry) {
    this.editing = row ?? null;
    this.dialogError.set('');
    this.form.reset({
      driverId: row?.driverId ?? this.driverId() ?? '',
      tripId: row?.tripId ?? this.tripId() ?? '',
      date: row ? new Date(row.date.slice(0, 10) + 'T12:00:00') : new Date(),
      baseRate: row ? Number(row.baseRate) : null,
      percentage: Number(row?.percentage ?? 100),
      notes: row?.notes ?? '',
    });
    this.manualOpen = true;
  }
  previewAmount() {
    const v = this.form.getRawValue();
    return ((v.baseRate ?? 0) * (v.percentage ?? 0)) / 100;
  }
  async saveManual() {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    this.dialogError.set('');
    const snapshot = {
      baseRate: String(v.baseRate),
      percentage: String(v.percentage),
      notes: v.notes,
    };
    const okay = await this.mutate(() =>
      this.editing
        ? this.store.edit(this.editing.id, snapshot)
        : this.store.create({
            ...snapshot,
            driverId: v.driverId,
            tripId: v.tripId || undefined,
            date: dayString(v.date),
          }),
    );
    if (okay) {
      this.manualOpen = false;
      this.reviewOpen = false;
      this.changed.emit();
    } else this.dialogError.set(this.error());
  }
}
