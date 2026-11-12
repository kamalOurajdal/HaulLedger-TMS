import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ApiClient, Page } from '../../data-access/http/api-client';
import {
  CreateMaintenanceInput,
  MaintenanceRecord,
  MaintenanceSchedule,
  MaintenanceScheduleInput,
  UpdateMaintenanceInput,
} from './maintenance.models';

@Injectable({ providedIn: 'root' })
export class MaintenanceService {
  private readonly api = inject(ApiClient);
  list(query: Record<string, unknown> = {}): Observable<Page<MaintenanceRecord>> {
    return this.api.get<Page<MaintenanceRecord>>('maintenance', query);
  }
  schedules(query: Record<string, unknown> = {}): Observable<Page<MaintenanceSchedule>> {
    return this.api.get<Page<MaintenanceSchedule>>('maintenance-schedules', query);
  }
  getSchedule(id: string): Observable<MaintenanceSchedule> {
    return this.api
      .get<{ data: MaintenanceSchedule }>('maintenance-schedules/' + id)
      .pipe(map((response) => response.data));
  }
  createSchedule(input: MaintenanceScheduleInput) {
    return this.api.post<MaintenanceSchedule>('maintenance-schedules', input);
  }
  updateSchedule(id: string, input: MaintenanceScheduleInput) {
    return this.api.patch<MaintenanceSchedule>('maintenance-schedules/' + id, input);
  }
  stats(query: Record<string, unknown> = {}): Observable<Record<string, number>> {
    const { page, pageSize, ...filters } = query;
    return this.api.get<Record<string, number>>('maintenance/stats', filters);
  }
  get(id: string): Observable<MaintenanceRecord> {
    return this.api
      .get<{ data: MaintenanceRecord }>('maintenance/' + id)
      .pipe(map((response) => response.data));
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

  deleteSchedule(id: string) {
    return this.api.delete<MaintenanceSchedule>(`maintenance-schedules/${id}`);
  }

  delete(id: string) {
    return this.api.delete<MaintenanceRecord>(`maintenance/${id}`);
  }
}
