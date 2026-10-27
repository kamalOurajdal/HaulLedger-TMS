import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ApiClient, Page } from '../../data-access/http/api-client';
import { ApiRecord } from '../../data-access/http/api-types';
import {
  CreateMaintenanceInput,
  MaintenanceRecord,
  MaintenanceSchedule,
  UpdateMaintenanceInput,
} from './maintenance.models';

@Injectable({ providedIn: 'root' })
export class MaintenanceService {
  private readonly api = inject(ApiClient);
  list(query: Record<string, unknown> = {}): Observable<Page<MaintenanceRecord>> {
    return this.api.get<Page<MaintenanceRecord>>('workspace/maintenance', query);
  }
  schedules(query: Record<string, unknown> = {}): Observable<Page<MaintenanceSchedule>> {
    return this.api.get<Page<MaintenanceSchedule>>('workspace/maintenance-schedules', query);
  }
  stats(query: Record<string, unknown> = {}): Observable<Record<string, number>> {
    const { page, pageSize, ...filters } = query;
    return this.api.get<Record<string, number>>('workspace/maintenance/stats', filters);
  }
  get(id: string): Observable<MaintenanceRecord & { financials: Record<string, ApiRecord> }> {
    return this.api
      .get<{ data: MaintenanceRecord; financials: Record<string, ApiRecord> }>(
        'workspace/maintenance/' + id,
      )
      .pipe(map((response) => ({ ...response.data, financials: response.financials })));
  }

  create(input: CreateMaintenanceInput) {
    return this.api.post<MaintenanceRecord>('maintenance', input);
  }
  update(id: string, input: UpdateMaintenanceInput) {
    return this.api.patch<MaintenanceRecord>('maintenance/' + id, input);
  }
  addMaintenance(input: CreateMaintenanceInput) {
    return this.create(input);
  }
}
