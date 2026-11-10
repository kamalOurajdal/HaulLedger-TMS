import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import {
  Subject,
  combineLatest,
  debounceTime,
  distinctUntilChanged,
  startWith,
  switchMap,
} from 'rxjs';
import { AuthStore } from '../../core/auth/auth-store';
import { AppRessource } from '../../core/config/domain-options';
import { ActionsService } from '../../core/services/actions.service';
import { LifecycleActionsService } from '../../core/services/lifecycle-actions.service';
import { ResourceActionsService } from '../../core/services/resource-actions.service';
import { DataTable } from '../../shared/components/data-table';
import { perDiemColumns } from '../../shared/components/domain-columns';
import { RemotePageState } from '../../shared/components/remote-page-state';
import {
  defaultFilterValue,
  resourceFilterState,
} from '../../shared/components/resource-filters/resource-filter-state';
import { SHARED } from '../../shared/components/ui';
import { requestState } from '../../shared/utils/request-state';
import { PerDiemEntry, PerDiemStatus } from './per-diems.models';
import { PerDiemsService } from './per-diems.service';

@Component({
  selector: 'app-per-diems',
  imports: [
    CommonModule,
    FormsModule,
    ...SHARED,
    ButtonModule,
    InputTextModule,
    DataTable,
    RemotePageState,
  ],
  templateUrl: './per-diems.html',
})
export class PerDiems {
  readonly actionsService = inject(ActionsService);
  private readonly auth = inject(AuthStore);
  private readonly store = inject(PerDiemsService);
  private readonly lifecycle = inject(LifecycleActionsService);
  private readonly resourceActions = inject(ResourceActionsService);
  readonly resource = AppRessource.PER_DIEMS;
  readonly columns = perDiemColumns;
  readonly perDiemStatus = PerDiemStatus;
  readonly rowActions = (row: PerDiemEntry) => this.resourceActions.perDiemMenuItems(row);
  readonly canManage = computed(() => this.lifecycle.canManage(this.resource));
  readonly search = signal('');
  private readonly today = new Date();
  private readonly day = (date: Date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  readonly resourceFilters = resourceFilterState(this.resource, {
    defaults: {
      ...defaultFilterValue(this.resource),
      filters: [
        {
          field: 'date',
          operator: 'between',
          value: this.day(new Date(this.today.getFullYear(), this.today.getMonth(), 1)),
          end: this.day(this.today),
        },
      ],
    },
  });
  readonly pageChanges = new Subject<{ page: number; pageSize: number }>();
  private readonly refreshTick = signal(0);
  private readonly refreshChanges = toObservable(this.refreshTick);
  private readonly query = computed(() => ({
    search: this.search(),
    ...this.resourceFilters.query(),
  }));
  private readonly listState = toSignal(
    combineLatest([
      toObservable(this.query).pipe(
        debounceTime(350),
        distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
      ),
      toObservable(this.auth.company),
    ]).pipe(
      switchMap(([query]) =>
        combineLatest([
          this.pageChanges.pipe(startWith({ page: 1, pageSize: 25 })),
          this.refreshChanges,
        ]).pipe(switchMap(([page]) => requestState(this.store.list({ ...query, ...page })))),
      ),
    ),
  );
  readonly rows = computed(() => this.listState()?.value?.data ?? []);
  readonly loading = computed(() => this.listState()?.loading ?? true);
  readonly error = computed(() => this.listState()?.error ?? '');
  readonly meta = computed(() => this.listState()?.value?.meta);
  constructor() {
    this.actionsService.saved.pipe(takeUntilDestroyed()).subscribe(() => this.refresh());
  }
  summary(status: PerDiemStatus) {
    return this.listState()?.value?.summary[status] ?? { count: 0, amount: 0 };
  }
  refresh() {
    this.refreshTick.update((value) => value + 1);
  }
}
