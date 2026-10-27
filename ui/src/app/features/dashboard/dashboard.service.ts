import { Injectable, inject } from '@angular/core';
import { ApiClient } from '../../data-access/http/api-client';
import { ApiRecord } from '../../data-access/http/api-types';

@Injectable({ providedIn: 'root' })
export class DashboardService {
  private readonly api = inject(ApiClient);

  overview() {
    return this.api.get<ApiRecord>('workspace/dashboard');
  }
}
