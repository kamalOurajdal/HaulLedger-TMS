import { effect, inject, signal, untracked } from '@angular/core';
import { Subscription } from 'rxjs';
import { AuthStore } from '../../core/auth/auth-store';
import { ActiveResource } from './active-resource';
import { ApiClient, Page } from './api-client';
import { ApiRecord, collectionKey } from './api-types';
import { collectRecords } from './record-graph';
export interface WorkspacePage extends Page<ApiRecord> {
  financials?: Record<string, ApiRecord>;
}
export class ResourceStore<T = unknown> {
  private api = inject(ApiClient);
  private active = inject(ActiveResource);
  readonly list = signal<T[]>([]);
  readonly detailRecord = signal<T | null>(null);
  private auth = inject(AuthStore);
  private cache = signal<Record<string, ApiRecord[]>>({});
  private pageIds = signal<string[]>([]);
  readonly relatedPages = signal<Record<string, WorkspacePage>>({});
  readonly resource = signal('');
  readonly detailId = signal('');
  readonly loading = signal(false);
  readonly error = signal('');
  readonly notFound = signal(false);
  readonly meta = signal({ page: 1, pageSize: 10, total: 0, totalPages: 0 });
  readonly financials = signal<Record<string, ApiRecord>>({});
  readonly dashboard = signal<ApiRecord>({});
  readonly selectors = signal<Record<string, ApiRecord[]>>({});
  readonly query = signal<Record<string, unknown>>({});
  readonly columnFilters = signal('');
  private request?: Subscription;
  private resolveRequest?: () => void;
  private generation = 0;
  private companyId = this.auth.company()?.id ?? '';
  private detailVersion = 0;
  private optionVersions = new Map<string, number>();
  private cancel() {
    this.request?.unsubscribe();
    this.resolveRequest?.();
    this.resolveRequest = undefined;
  }
  private clear() {
    this.list.set([]);
    this.detailRecord.set(null);
    this.relatedPages.set({});
    this.cache.set({});
    this.pageIds.set([]);
    this.financials.set({});
    this.dashboard.set({});
    this.selectors.set({});
    this.columnFilters.set('');
  }

  constructor(resource = '') {
    this.resource.set(resource);
    effect(() => {
      const company = this.auth.company()?.id ?? '';
      if (company === this.companyId) return;
      this.companyId = company;
      this.generation++;
      this.detailVersion++;
      this.cancel();
      this.clear();
      this.error.set('');
      this.notFound.set(false);
      this.loading.set(false);
      if (company && this.active.current() === this) untracked(() => void this.refresh());
    });
  }
  all<T>(key: string): T[] {
    return (this.cache()[key] ?? []) as T[];
  }
  view<T>(key: string): T[] {
    const rows = this.all<ApiRecord>(key);
    return (
      collectionKey(this.resource()) === key && !this.detailId()
        ? this.pageIds()
            .map((id) => rows.find((r) => r['id'] === id))
            .filter(Boolean)
        : this.detailId() &&
            Object.entries(this.relatedPages()).some(
              ([resource]) => collectionKey(resource) === key,
            )
          ? Object.entries(this.relatedPages())
              .find(([resource]) => collectionKey(resource) === key)![1]
              .data.map((r) => rows.find((row) => row['id'] === r['id']))
              .filter(Boolean)
          : rows
    ) as T[];
  }
  private ingest(resource: string, rows: ApiRecord[]) {
    const collected = collectRecords(resource, rows);
    this.cache.update((cache) => {
      const next = { ...cache };
      for (const [key, values] of Object.entries(collected)) {
        const map = new Map((next[key] ?? []).map((r) => [r['id'], r]));
        values.forEach((r) =>
          map.set(r['id'], {
            ...map.get(r['id']),
            ...Object.fromEntries(Object.entries(r).filter(([, value]) => value !== undefined)),
          }),
        );
        next[key] = [...map.values()].slice(-1000);
      }
      return next;
    });
    const records = new Map(
      this.all<ApiRecord>(collectionKey(this.resource())).map((record) => [record['id'], record]),
    );
    this.list.update((rows) =>
      rows.map((row) => (records.get((row as ApiRecord)['id']) ?? row) as T),
    );
    this.detailRecord.update((record) =>
      record ? ((records.get((record as ApiRecord)['id']) ?? record) as T) : null,
    );
  }
  private ingestPage(resource: string, page: WorkspacePage) {
    this.ingest(resource, page.data);
    if (page.financials) this.financials.update((old) => ({ ...old, ...page.financials }));
  }
  async route(resource: string, id = '') {
    this.generation++;
    this.detailVersion++;
    this.cancel();
    this.clear();
    this.resource.set(resource);
    this.detailId.set(id);
    this.query.set({});
    this.pageIds.set([]);
    this.error.set('');
    this.notFound.set(false);
    await this.refresh();
  }
  async refresh() {
    const resource = this.resource(),
      generation = this.generation,
      company = this.auth.company()?.id;
    const current = () => generation === this.generation && company === this.auth.company()?.id;
    if (!resource) return;
    this.loading.set(true);
    this.error.set('');
    this.notFound.set(false);
    try {
      if (resource === 'dashboard' || resource === 'profitability' || resource === 'reports') {
        const data = await this.api.read<ApiRecord>('workspace/dashboard');
        if (!current()) return;
        this.dashboard.set(data);
        this.financials.update((f) => ({ ...f, company: data['finance'] }));
        this.ingestPage('trips', data['recentTrips']);
        this.ingestPage('loads', data['recentLoads']);
      } else if (
        resource === 'settings' ||
        resource === 'onboarding' ||
        resource === 'integrations'
      ) {
        await this.auth.reload();
        if (resource === 'settings') await this.options('expense-categories');
      } else if (resource === 'analyze') {
      } else if (this.detailId()) {
        const value = await this.api.read<{
          data: ApiRecord;
          related: Record<string, WorkspacePage>;
          financials: Record<string, ApiRecord>;
        }>('workspace/' + resource + '/' + this.detailId());
        if (!current()) return;
        this.cache.set({});
        this.financials.set({});
        this.ingest(resource, [value.data]);
        this.detailRecord.set(
          this.all<T>(collectionKey(resource)).find(
            (r) => (r as ApiRecord)['id'] === value.data['id'],
          ) ?? null,
        );
        this.relatedPages.set(value.related);
        for (const [key, page] of Object.entries(value.related)) this.ingestPage(key, page);
        this.financials.update((f) => ({ ...f, ...value.financials }));
      } else await this.loadPage(this.query());
    } catch (error) {
      if (!current()) return;
      this.notFound.set((error as { status?: number }).status === 404);
      this.error.set((error as Error).message);
    } finally {
      if (current()) this.loading.set(false);
    }
  }
  private requestQuery(query: Record<string, unknown>) {
    const filters = this.columnFilters();
    return filters ? { ...query, filters } : query;
  }
  setColumnFilters(filters: string) {
    if (filters === this.columnFilters()) return Promise.resolve();
    this.columnFilters.set(filters);
    return this.loadPage({ ...this.query(), page: 1 });
  }
  loadPage(query: Record<string, unknown> = {}) {
    this.cancel();
    this.query.set(query);
    this.loading.set(true);
    this.error.set('');
    const resource = this.resource(),
      generation = this.generation,
      company = this.auth.company()?.id;
    const current = () => generation === this.generation && company === this.auth.company()?.id;
    return new Promise<void>((resolve) => {
      this.resolveRequest = resolve;
      this.request = this.api
        .get<WorkspacePage>('workspace/' + resource, this.requestQuery(query))
        .subscribe({
          next: (page) => {
            try {
              if (current()) {
                this.ingestPage(resource, page);
                this.pageIds.set(page.data.map((r) => r['id']));
                this.list.set(this.view<T>(collectionKey(resource)));
                this.meta.set(page.meta);
              }
            } catch (error) {
              if (current()) this.error.set((error as Error).message);
            } finally {
              if (current()) this.loading.set(false);
              resolve();
            }
          },
          error: (error) => {
            if (current()) {
              this.error.set(error.message);
              this.loading.set(false);
            }
            resolve();
          },
        });
    });
  }
  async options(resource: string, search = '', purpose = '', extra: Record<string, unknown> = {}) {
    const key = resource + ':' + purpose,
      version = (this.optionVersions.get(key) ?? 0) + 1,
      generation = this.generation,
      company = this.auth.company()?.id;
    this.optionVersions.set(key, version);
    const page = await this.api.read<WorkspacePage>('workspace/' + resource, {
      pageSize: 25,
      search,
      purpose,
      ...extra,
    });
    if (
      generation !== this.generation ||
      company !== this.auth.company()?.id ||
      version !== this.optionVersions.get(key)
    )
      return page;
    this.ingestPage(resource, page);
    this.selectors.update((s) => ({
      ...s,
      [key]: page.data.map((raw) =>
        this.all<ApiRecord>(collectionKey(resource)).find((r) => r['id'] === raw['id'])!,
      ),
    }));
    return page;
  }
  async command<T = ApiRecord>(
    method: 'POST' | 'PATCH' | 'DELETE',
    path: string,
    body?: unknown,
  ): Promise<T> {
    const result = await this.api.command<T>(method, path, body);
    await this.refresh();
    await this.active.refreshOther(this);
    return result;
  }
  async detail(resource: string, id: string) {
    const generation = this.generation,
      version = ++this.detailVersion,
      company = this.auth.company()?.id;
    const current = () =>
      generation === this.generation &&
      version === this.detailVersion &&
      company === this.auth.company()?.id;
    this.loading.set(true);
    this.error.set('');
    this.notFound.set(false);
    try {
      const value = await this.api.read<{
        data: ApiRecord;
        related: Record<string, WorkspacePage>;
        financials: Record<string, ApiRecord>;
      }>('workspace/' + resource + '/' + id);
      if (!current()) return value.data;
      this.ingest(resource, [value.data]);
      if (resource === this.resource())
        this.detailRecord.set(
          this.all<T>(collectionKey(resource)).find((r) => (r as ApiRecord)['id'] === id) ?? null,
        );
      this.financials.update((f) => ({ ...f, ...value.financials }));
      return value.data;
    } catch (error) {
      if (current()) {
        if (resource === this.resource()) this.detailRecord.set(null);
        this.error.set((error as Error).message);
        this.notFound.set((error as { status?: number }).status === 404);
      }
      throw error;
    } finally {
      if (current()) this.loading.set(false);
    }
  }
  async relatedPage(resource: string, page: number) {
    const key = (
      {
        trucks: 'truckId',
        trailers: 'trailerId',
        drivers: 'driverId',
        customers: 'customerId',
        vendors: 'vendorId',
        trips: 'tripId',
        loads: 'loadId',
      } as Record<string, string>
    )[this.resource()];
    if (!key || !this.detailId()) return;
    const generation = this.generation;
    this.loading.set(true);
    this.error.set('');
    try {
      const result = await this.api.read<WorkspacePage>('workspace/' + resource, {
        [key]: this.detailId(),
        page,
        pageSize: 25,
      });
      if (generation !== this.generation) return;
      this.ingestPage(resource, result);
      this.relatedPages.update((p) => ({ ...p, [resource]: result }));
    } catch (error) {
      if (generation === this.generation) this.error.set((error as Error).message);
    } finally {
      if (generation === this.generation) this.loading.set(false);
    }
  }
  read<T>(path: string, query: Record<string, unknown> = {}) {
    return this.api.read<T>(path, query);
  }
}
