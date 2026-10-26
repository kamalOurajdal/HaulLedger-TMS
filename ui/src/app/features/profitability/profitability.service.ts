import { Injectable } from '@angular/core';
import type { ApiRecord } from '../../data-access/http/api-types';
import { FeatureService } from '../../data-access/http/feature-service';
import type { WorkspacePage } from '../../data-access/http/resource-store';
import type { FinancialSummary, ProfitabilitySettings } from './profitability.models';

@Injectable({ providedIn: 'root' })
export class ProfitabilityService extends FeatureService<FinancialSummary> {
  constructor() {
    super('profitability');
  }
  async setProfitabilitySettings(value: ProfitabilitySettings) {
    await this.auth.updateCompany(value);
    await this.repository.refresh();
  }
  overview() {
    return this.read<ApiRecord>('reports/profitability');
  }
  records(resource: string, query: Record<string, unknown>) {
    return this.read<WorkspacePage>('workspace/' + resource, query);
  }
}
