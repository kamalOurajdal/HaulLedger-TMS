import { Signal, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';

import { Observable, Subject, combineLatest, filter, of, startWith, switchMap, take } from 'rxjs';

import { TableSort } from '../components/table-sorting';
import { requestState } from './request-state';

export interface DetailTabOptions<TPage> {
  tab: string | readonly string[];
  recordId: Signal<string>;
  refreshTick: Signal<number>;
  company: Signal<unknown>;
  selectedTab: Signal<string>;
  fetch: (id: string, page: number, sort: TableSort) => Observable<TPage>;
}

export function createDetailTabState<TPage>(options: DetailTabOptions<TPage>) {
  const pageChanges = new Subject<number>();
  const sort = signal<TableSort>({});
  const tabs = typeof options.tab === 'string' ? [options.tab] : options.tab;

  // Create observables in Angular's injection context
  const selectedTab$ = toObservable(options.selectedTab);

  const state = toSignal(
    combineLatest([
      toObservable(options.recordId),
      toObservable(options.refreshTick),
      toObservable(options.company),
      toObservable(sort),
    ]).pipe(
      switchMap(([id, , company, currentSort]) => {
        if (!id || !company) {
          return of(undefined);
        }

        return selectedTab$.pipe(
          // Load on first activation and retain the page while other tabs are open.
          filter((activeTab) => tabs.includes(activeTab)),
          take(1),
          switchMap(() =>
            pageChanges.pipe(
              startWith(1),
              switchMap((page) => requestState(options.fetch(id, page, currentSort))),
            ),
          ),
          startWith(undefined),
        );
      }),
    ),
  );

  return {
    state,
    sort,
    pageChanges,
  };
}
