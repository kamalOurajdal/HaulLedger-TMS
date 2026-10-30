import { map } from 'rxjs';
import { CommonModule } from '@angular/common';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MenuModule } from 'primeng/menu';
import { SelectModule } from 'primeng/select';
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
import { AppRessource, ASSET_STATUSES } from '../../core/config/domain-options';
import { ActionsService } from '../../core/services/actions.service';
import { LifecycleActionsService } from '../../core/services/lifecycle-actions.service';
import { LifecycleRecord } from '../../domain/models/lifecycle';
import { RemotePageState } from '../../shared/components/remote-page-state';
import { resourceFilterState } from '../../shared/components/resource-filters/resource-filter-state';
import { SHARED } from '../../shared/components/ui';
import { financialSummary } from '../../shared/utils/financial-summary';
import { requestState } from '../../shared/utils/request-state';
import { recordLabel } from '../../shared/utils/view-rows';
import { Trailer } from './trailers.models';
import { TrailersService } from './trailers.service';

@Component({
  selector: 'app-trailers',
  imports: [
    MenuModule,
    RemotePageState,
    CommonModule,
    FormsModule,
    RouterLink,
    ButtonModule,
    InputTextModule,
    SelectModule,
    ...SHARED,
  ],
  templateUrl: './trailers.html',
})
export class Trailers {
  readonly lifecycleActions = inject(LifecycleActionsService);
  lifecycleMenuItems(record: LifecycleRecord) {
    return this.lifecycleActions.menuItems('trailers', record);
  }
  resource = AppRessource.TRAILERS;
  readonly recordLabel = recordLabel;
  data = inject(TrailersService);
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
  readonly resourceFilters = resourceFilterState(this.resource);
  private readonly filtersQuery = computed(() => ({
    ...{
      search: this.query(),
      status:
        this.status() === 'ACTIVE_FLEET'
          ? undefined
          : this.status()?.toUpperCase().replaceAll(' ', '_'),
      purpose: this.status() === 'ACTIVE_FLEET' ? 'active' : undefined,
    },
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
  readonly readTrailers = computed<Trailer[]>(() => this.listState()?.value?.data ?? []);
  readEntityFinance(kind: 'truck' | 'trailer' | 'driver', id: string) {
    return financialSummary(this.financials()[kind + ':' + id]);
  }

  a = inject(ActionsService);
  query = signal('');
  status = signal('ACTIVE_FLEET');
  statuses = [{ label: 'Active fleet', value: 'ACTIVE_FLEET' }, ...ASSET_STATUSES];
  cards = computed(() =>
    this.readTrailers().map((trailer) => {
      const trip = trailer.trip_trailer?.find((candidate) =>
        ['IN_PROGRESS', 'DISPATCHED'].includes(candidate.status),
      );
      return {
        ...trailer,
        truck: this.recordLabel(trip?.truck),
        driver: this.recordLabel(trip?.driver),
        tripId: trip?.id || '',
        tripNumber: trip?.tripNumber || '',
        finance: this.readEntityFinance('trailer', trailer.id),
        inspectionDue: Date.parse(trailer.inspectionExpiration ?? '') <= Date.now(),
      };
    }),
  );
  filtered = computed(() => this.cards());
}
