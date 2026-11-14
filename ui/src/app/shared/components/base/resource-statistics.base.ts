import { computed, Directive, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Observable, of, switchMap } from 'rxjs';
import { AuthStore } from '../../../core/auth/auth-store';
import { AppRessource } from '../../../core/config/domain-options';
import { ActionsService } from '../../../core/services/actions.service';
import { LoadForm } from '../../../features/loads/load-form/load-form';
import { FormMode } from '../../forms/form-dialog-data';
import { requestState } from '../../utils/request-state';
import { sameQuery } from '../../utils/resource-table-state';
import { ResourceQuery } from './resource-page.base';

/** Page statistics consume the table's query without fetching or owning its rows. */
@Directive()
export abstract class ResourceStatisticsBase<TStats> {
  readonly auth = inject(AuthStore);
  readonly actionsService = inject(ActionsService);
  readonly commands = this.actionsService;
  readonly tableQuery = signal<ResourceQuery | undefined>(undefined, { equal: sameQuery });
  readonly refreshTick = signal(0);
  private readonly statsTick = signal(0);
  readonly statistics;
  readonly statsLoading;
  readonly statsError;
  readonly loading;
  constructor(
    readonly resource: AppRessource,
    api: { stats(query: ResourceQuery): Observable<TStats> },
    enabled = true,
  ) {
    const filters = computed(
      () => {
        const query = this.tableQuery();
        if (!query) return undefined;
        const { sortBy, sortOrder, ...filters } = query;
        return filters;
      },
      { equal: sameQuery },
    );
    const context = computed(() => ({
      query: filters(),
      company: this.auth.company(),
      tick: this.statsTick(),
    }));
    const state = toSignal(
      toObservable(context).pipe(
        switchMap(({ query, company }) =>
          enabled && query && company ? requestState(api.stats(query)) : of(undefined),
        ),
      ),
    );
    this.statistics = computed(() => state()?.value);
    this.statsLoading = computed(() => enabled && (state()?.loading ?? true));
    this.statsError = computed(() => state()?.error ?? '');
    this.loading = this.statsLoading;
    this.actionsService.saved
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.statsTick.update((n) => n + 1));
  }
  refresh() {
    this.refreshTick.update((n) => n + 1);
    this.statsTick.update((n) => n + 1);
  }

  new() {
    this.actionsService.show(LoadForm, { header: 'New Load', data: { mode: FormMode.Create } });
  }
}
