import { Injectable } from '@angular/core';
import type { ApiRecord } from '../../data-access/http/api-types';
import { FeatureService } from '../../data-access/http/feature-service';
import type { WorkspacePage } from '../../data-access/http/resource-store';

import type { Report } from './reports.models';

@Injectable({ providedIn: 'root' })
export class ReportsService extends FeatureService<Report> {
  constructor() {
    super('reports');
  }
  overview() {
    return this.read<ApiRecord>('reports/profitability');
  }
  records(resource: string, query: Record<string, unknown>) {
    return this.read<WorkspacePage>('workspace/' + resource, query);
  }
}
