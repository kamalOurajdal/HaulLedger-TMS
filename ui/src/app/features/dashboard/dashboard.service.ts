import { Injectable } from '@angular/core';
import { FeatureService } from '../../data-access/http/feature-service';

import type { FinancialSummary } from '../profitability/profitability.models';

@Injectable({ providedIn: 'root' })
export class DashboardService extends FeatureService<FinancialSummary> {
  constructor() {
    super('dashboard');
  }
}
