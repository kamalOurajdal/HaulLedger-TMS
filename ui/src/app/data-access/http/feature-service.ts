import { inject, Signal } from '@angular/core';
import { AuthStore } from '../../core/auth/auth-store';
import { RecordRelations } from '../../shared/utils/record-relations';
import { ActiveResource } from './active-resource';
import { ApiClient } from './api-client';
import { ApiRecord } from './api-types';
import { ResourceStore } from './resource-store';

/** Each service instance owns a separate store; ApiClient is the only transport. */
export abstract class FeatureService<T> extends RecordRelations {
  private readonly api = inject(ApiClient);
  private readonly active = inject(ActiveResource);
  readonly list: Signal<T[]>;
  readonly detail: Signal<T | null>;
  protected constructor(readonly resourceName: string) {
    const repository = new ResourceStore<T>(resourceName);
    super(repository, inject(AuthStore));
    this.list = repository.list.asReadonly();
    this.detail = repository.detailRecord.asReadonly();
  }
  loadList(query: Record<string, unknown> = {}) {
    this.repository.detailId.set('');
    return this.repository.loadPage(query);
  }
  async get(id: string) {
    await this.repository.detail(this.resourceName, id);
    return this.detail();
  }
  route(id = '') {
    return this.repository.route(this.resourceName, id);
  }
  refresh() {
    return this.repository.refresh();
  }
  protected read<R>(path: string, query: Record<string, unknown> = {}) {
    return this.api.read<R>(path, query);
  }
  protected async command<R = ApiRecord>(
    method: 'POST' | 'PATCH' | 'DELETE',
    path: string,
    body?: unknown,
  ): Promise<R> {
    const result = await this.api.command<R>(method, path, body);
    await this.repository.refresh();
    await this.active.refreshOther(this.repository);
    return result;
  }
}
