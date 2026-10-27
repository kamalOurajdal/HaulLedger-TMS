import { Injectable, inject } from '@angular/core';
import { ApiClient, Page } from '../../data-access/http/api-client';
import {
  EffectivePerDiemPolicy,
  ManualPerDiem,
  PerDiemEntry,
  PerDiemPolicy,
  PerDiemStatus,
  PerDiemSuggestion,
} from './per-diems.models';
export interface PerDiemPage extends Page<PerDiemEntry> {
  summary: Partial<Record<PerDiemStatus, { count: number; amount: string }>>;
}
@Injectable({ providedIn: 'root' })
export class PerDiemsService {
  private api = inject(ApiClient);
  get(id: string) {
    return this.api.get<PerDiemEntry>('per-diems/' + id);
  }
  list(query: Record<string, unknown>) {
    return this.api.get<PerDiemPage>('per-diems', query);
  }
  policy() {
    return this.api.get<PerDiemPolicy>('companies/current/per-diem-policy');
  }
  savePolicy(v: PerDiemPolicy) {
    return this.api.patch<PerDiemEntry>('companies/current/per-diem-policy', v);
  }

  effective(id: string) {
    return this.api.get<EffectivePerDiemPolicy>(`drivers/${id}/effective-per-diem-policy`);
  }
  trip(id: string) {
    return this.api.get<PerDiemSuggestion>(`per-diems/trips/${id}`);
  }
  generate(id: string, regenerate = false, includeRejected = false) {
    return this.api.post<PerDiemEntry>(`per-diems/trips/${id}/generate`, {
      regenerate,
      includeRejected,
    });
  }
  create(value: ManualPerDiem) {
    return this.api.post<PerDiemEntry>('per-diems', value);
  }
  edit(id: string, value: Pick<ManualPerDiem, 'baseRate' | 'percentage' | 'notes'>) {
    return this.api.patch<PerDiemEntry>(`per-diems/${id}`, value);
  }
  review(action: 'approve' | 'reject', ids: string[], reason?: string) {
    return this.api.post<PerDiemEntry>(`per-diems/${action}`, { ids, reason });
  }
  revise(id: string) {
    return this.api.post<PerDiemEntry>(`per-diems/${id}/revise`, {});
  }
  actualDates(id: string, start: string, end: string) {
    return this.api.patch<PerDiemEntry>(`trips/${id}/actual-dates`, {
      actualStartDate: start,
      actualEndDate: end,
    });
  }
}
