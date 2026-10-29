import { Injectable, inject } from '@angular/core';
import { ApiClient } from '../../data-access/http/api-client';
import { ApiRecord } from '../../data-access/http/api-types';

@Injectable({ providedIn: 'root' })
export class ProfitabilityService {
  private readonly api = inject(ApiClient);
  overview(query: Record<string, unknown> = {}) {
    return this.api.get<ApiRecord>('reports/profitability', query);
  }
}
