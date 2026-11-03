import { Injectable, inject } from '@angular/core';
import { map } from 'rxjs';
import {
  LifecycleAction,
  lifecycleWireActions,
  resourcePath,
  LifecycleInput,
  LifecycleRecord,
  LifecycleResource,
} from '../../domain/models/lifecycle';
import { ApiClient } from './api-client';

/** HTTP transport only. Eligibility and business transitions belong to the domain API. */
@Injectable({ providedIn: 'root' })
export class LifecycleRepository {
  private readonly api = inject(ApiClient);
  execute(resource: LifecycleResource, id: string, action: LifecycleAction, input: LifecycleInput) {
    const path = `${resourcePath(resource)}/${id}`;
    if (action === LifecycleAction.DELETE) return this.api.delete<unknown>(path);
    if (action === LifecycleAction.REMOVE_ADJUSTMENT)
      return this.api.delete<unknown>(`${path}/driver-adjustment`);
    return this.api.post<unknown>(`${path}/${lifecycleWireActions[action]}`, input);
  }
  get(resource: LifecycleResource, id: string) {
    return this.api
      .get<{ data: LifecycleRecord } | LifecycleRecord>(`${resourcePath(resource)}/${id}`)
      .pipe(map((response) => ('data' in response ? response.data : response)));
  }
}
