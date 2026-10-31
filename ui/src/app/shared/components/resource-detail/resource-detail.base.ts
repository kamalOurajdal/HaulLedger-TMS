import { computed, Directive, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { combineLatest, Observable, of, switchMap } from 'rxjs';

import { AuthStore } from '../../../core/auth/auth-store';
import { ActionsService } from '../../../core/services/actions.service';
import { LifecycleActionsService } from '../../../core/services/lifecycle-actions.service';
import { LifecycleRecord } from '../../../domain/models/lifecycle';
import { requestState } from '../../utils/request-state';
import { AppRessource } from '../../../core/config/domain-options';

export interface ResourceDetailApi<T> {
  get(id: string): Observable<T>;
}

@Directive()
export abstract class ResourceDetailBase<
  T extends { id: string },
  TService extends ResourceDetailApi<T>,
> {
  // Dependencies
  readonly auth = inject(AuthStore);
  readonly activatedRoute = inject(ActivatedRoute);
  readonly actionService = inject(ActionsService);
  readonly lifecycleActions = inject(LifecycleActionsService);

  // Configuration
  readonly number = Number;

  // State
  readonly refreshTick = signal(0);

  // Route
  private readonly routeParams = toSignal(this.activatedRoute.paramMap, {
    initialValue: this.activatedRoute.snapshot.paramMap,
  });

  readonly recordId = computed(() => this.routeParams()?.get('id') ?? '');

  // Observable sources
  private readonly companyChanges$ = toObservable(this.auth.company);
  private readonly refreshChanges$ = toObservable(this.refreshTick);
  private readonly recordId$ = toObservable(this.recordId);

  // Reactive detail state
  readonly detailState;
  readonly readDetail;
  readonly loading;
  readonly error;

  constructor(
    readonly resource: AppRessource,
    readonly data: TService,
  ) {
    this.detailState = toSignal(
      combineLatest([this.recordId$, this.refreshChanges$, this.companyChanges$]).pipe(
        switchMap(([id]) => (id ? requestState(this.data.get(id)) : of(undefined))),
      ),
    );

    this.readDetail = computed(() => this.detailState()?.value);

    this.loading = computed(() => this.detailState()?.loading ?? true);

    this.error = computed(() => this.detailState()?.error ?? '');

    // Refresh when an action is saved
    this.actionService.saved.pipe(takeUntilDestroyed()).subscribe(() => this.refresh());
  }

  // Lifecycle actions
  lifecycleMenuItems(record: LifecycleRecord) {
    return this.lifecycleActions.menuItems(this.resource.toLowerCase(), record);
  }

  // Refresh
  refresh(): void {
    this.refreshTick.update((value) => value + 1);
  }
}
