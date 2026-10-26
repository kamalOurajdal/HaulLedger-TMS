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
@Injectable({ providedIn: 'root', useFactory: () => inject(HttpPerDiemRepository) })
export abstract class PerDiemRepository {
  abstract get(id: string): Promise<PerDiemEntry>;
  abstract list(query: Record<string, unknown>): Promise<PerDiemPage>;
  abstract policy(): Promise<PerDiemPolicy>;
  abstract savePolicy(value: PerDiemPolicy): Promise<unknown>;
  abstract effective(driverId: string): Promise<EffectivePerDiemPolicy>;
  abstract trip(tripId: string): Promise<PerDiemSuggestion>;
  abstract generate(
    tripId: string,
    regenerate: boolean,
    includeRejected: boolean,
  ): Promise<unknown>;
  abstract create(value: ManualPerDiem): Promise<unknown>;
  abstract edit(
    id: string,
    value: Pick<ManualPerDiem, 'baseRate' | 'percentage' | 'notes'>,
  ): Promise<unknown>;
  abstract review(action: 'approve' | 'reject', ids: string[], reason?: string): Promise<unknown>;
  abstract revise(id: string): Promise<unknown>;
  abstract actualDates(tripId: string, start: string, end: string): Promise<unknown>;
}
// The API owns the JSON contract, including decimal strings.

@Injectable({ providedIn: 'root' })
export class HttpPerDiemRepository extends PerDiemRepository {
  private api = inject(ApiClient);
  async get(id: string) {
    return await this.api.read<PerDiemEntry>('per-diems/' + id);
  }
  async list(query: Record<string, unknown>) {
    return await this.api.read<PerDiemPage>('per-diems', query);
  }
  async policy() {
    return await this.api.read<PerDiemPolicy>('companies/current/per-diem-policy');
  }
  savePolicy(v: PerDiemPolicy) {
    return this.api.command('PATCH', 'companies/current/per-diem-policy', v);
  }

  async effective(id: string) {
    return this.api.read<EffectivePerDiemPolicy>(`drivers/${id}/effective-per-diem-policy`);
  }
  async trip(id: string) {
    return await this.api.read<PerDiemSuggestion>(`per-diems/trips/${id}`);
  }
  generate(id: string, regenerate = false, includeRejected = false) {
    return this.api.command('POST', `per-diems/trips/${id}/generate`, {
      regenerate,
      includeRejected,
    });
  }
  create(value: ManualPerDiem) {
    return this.api.command('POST', 'per-diems', value);
  }
  edit(id: string, value: Pick<ManualPerDiem, 'baseRate' | 'percentage' | 'notes'>) {
    return this.api.command('PATCH', `per-diems/${id}`, value);
  }
  review(action: 'approve' | 'reject', ids: string[], reason?: string) {
    return this.api.command('POST', `per-diems/${action}`, { ids, reason });
  }
  revise(id: string) {
    return this.api.command('POST', `per-diems/${id}/revise`, {});
  }
  actualDates(id: string, start: string, end: string) {
    return this.api.command('PATCH', `trips/${id}/actual-dates`, {
      actualStartDate: start,
      actualEndDate: end,
    });
  }
}
