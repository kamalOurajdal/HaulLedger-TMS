import { Injectable, inject } from '@angular/core';
import { ApiClient } from '../../data-access/http/api-client';
import { ApiRecord } from '../../data-access/http/api-types';
import { ProfitabilitySettings } from './profitability.models';

@Injectable({ providedIn: 'root' })
export class ProfitabilityService {
  private readonly api = inject(ApiClient);

  setProfitabilitySettings(value: ProfitabilitySettings) {
    return this.api.patch<import('../settings/settings.models').Company>(
      'companies/current',
      value,
    );
  }
  overview() {
    return this.api.get<ApiRecord>('reports/profitability');
  }
}
