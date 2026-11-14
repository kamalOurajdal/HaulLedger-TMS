import { computed, Directive, effect, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable } from 'rxjs';
import { AuthStore } from '../../../core/auth/auth-store';
import { AppRessource } from '../../../core/config/domain-options';
import { ActionsService } from '../../../core/services/actions.service';
import { createResourceTableState } from '../../utils/resource-table-state';
import { Column } from '../data-table';
import { ResourceColumns } from '../domain-columns';
import { PageMeta, PageResult, ResourceQuery } from './resource-page.base';

@Directive()
export abstract class ResourceTableBase<T, TPage extends PageResult<T> = PageResult<T>> {
  readonly auth = inject(AuthStore);
  readonly actionsService = inject(ActionsService);
  readonly fixedFilters = input<ResourceQuery>({});
  readonly initialFilters = input<ResourceQuery>({});
  readonly view = input('default');
  readonly showFilters = input(true);
  readonly showSearch = input(true);
  readonly refreshKey = input<unknown>(0);
  /** Only the main listing opts into URL persistence; embedded instances remain independent. */
  readonly persistFilters = input(false);
  readonly queryChange = output<ResourceQuery>();
  readonly table;
  readonly search;
  readonly resourceFilters;
  readonly excludedFields;
  readonly pageChanges;
  readonly listState;
  readonly rows;
  readonly loading;
  readonly error;
  readonly meta = signal<PageMeta>({ page: 1, pageSize: 10, total: 0, totalPages: 0 });
  readonly columns: Column[];
  readonly displayColumns = computed(() => this.columns);

  constructor(
    readonly resource: AppRessource,
    api: { list(query: ResourceQuery): Observable<TPage> },
    pageSize = 10,
  ) {
    this.columns = ResourceColumns[resource];
    this.table = createResourceTableState<T, TPage>({
      resource,
      company: this.auth.company,
      fetch: (query) => api.list(query),
      fixedFilters: this.fixedFilters,
      initialFilters: this.initialFilters,
      url: this.persistFilters,
      refreshKey: this.refreshKey,
      pageSize,
      additionalFilters: () => this.additionalFilters(),
    });
    this.search = this.table.search;
    this.resourceFilters = this.table.resourceFilters;
    this.excludedFields = this.table.excludedFields;
    this.pageChanges = this.table.pageChanges;
    this.listState = this.table.state;
    this.rows = this.table.rows;
    this.loading = this.table.loading;
    this.error = this.table.error;
    this.meta.set(this.table.meta());
    effect(() => this.queryChange.emit(this.table.query()));
    this.actionsService.saved.pipe(takeUntilDestroyed()).subscribe(() => this.refresh());
  }
  refresh() {
    this.table.refresh();
  }
  protected additionalFilters(): ResourceQuery {
    return {};
  }
}
