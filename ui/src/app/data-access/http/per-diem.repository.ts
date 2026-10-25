import { Injectable, inject } from '@angular/core';
import { ApiClient, Page } from './api-client';
import { DriverPerDiemConfig, EffectivePerDiemPolicy, ManualPerDiem, PerDiemEntry, PerDiemPolicy, PerDiemStatus, PerDiemSuggestion } from '../../domain/models/per-diem';
export interface PerDiemPage extends Page<PerDiemEntry> { summary: Partial<Record<PerDiemStatus, { count: number; amount: number }>>; }
@Injectable({ providedIn: 'root', useFactory: () => inject(HttpPerDiemRepository) })
export abstract class PerDiemRepository {
  abstract list(query: Record<string, unknown>): Promise<PerDiemPage>;
  abstract policy(): Promise<PerDiemPolicy>;
  abstract savePolicy(value: PerDiemPolicy): Promise<unknown>;
  abstract effective(driverId: string): Promise<EffectivePerDiemPolicy>;
  abstract trip(tripId: string): Promise<PerDiemSuggestion>;
  abstract generate(tripId: string, regenerate: boolean, includeRejected: boolean): Promise<unknown>;
  abstract create(value: ManualPerDiem): Promise<unknown>;
  abstract edit(id: string, value: Pick<ManualPerDiem, 'baseRate' | 'percentage' | 'notes'>): Promise<unknown>;
  abstract review(action: 'approve' | 'reject', ids: string[], reason?: string): Promise<unknown>;
  abstract revise(id: string): Promise<unknown>;
  abstract actualDates(tripId: string, start: string, end: string): Promise<unknown>;
}
// Prisma serializes Decimal as strings. Convert once at the presentation boundary.
function displayDecimals<T>(value: T): T {
  const fields = new Set(['defaultDailyRate', 'dailyRate', 'departureDayPercent', 'fullDayPercent', 'returnDayPercent', 'baseRate', 'percentage', 'amount', 'suggestedTotal']);
  const visit = (v: unknown): unknown => Array.isArray(v) ? v.map(visit) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fields.has(k) && x !== null ? Number(x) : visit(x)])) : v;
  return visit(value) as T;
}
@Injectable({ providedIn: 'root' })
export class HttpPerDiemRepository extends PerDiemRepository {
  private api = inject(ApiClient);
  async list(query: Record<string, unknown>) { return displayDecimals(await this.api.read<PerDiemPage>('per-diems', query)); }
  async policy() { return displayDecimals(await this.api.read<PerDiemPolicy>('companies/current/per-diem-policy')); }
  savePolicy(v: PerDiemPolicy) { const { timezone, ...body } = v; return this.api.command('PATCH', 'companies/current/per-diem-policy', { ...body, defaultDailyRate: String(body.defaultDailyRate), departureDayPercent: String(body.departureDayPercent), fullDayPercent: String(body.fullDayPercent), returnDayPercent: String(body.returnDayPercent) }); }
  async effective(id: string) { return displayDecimals(await this.api.read<EffectivePerDiemPolicy>(`drivers/${id}/effective-per-diem-policy`)); }
  async trip(id: string) { return displayDecimals(await this.api.read<PerDiemSuggestion>(`per-diems/trips/${id}`)); }
  generate(id: string, regenerate = false, includeRejected = false) { return this.api.command('POST', `per-diems/trips/${id}/generate`, { regenerate, includeRejected }); }
  create(value: ManualPerDiem) { return this.api.command('POST', 'per-diems', value); }
  edit(id: string, value: Pick<ManualPerDiem, 'baseRate' | 'percentage' | 'notes'>) { return this.api.command('PATCH', `per-diems/${id}`, value); }
  review(action: 'approve' | 'reject', ids: string[], reason?: string) { return this.api.command('POST', `per-diems/${action}`, { ids, reason }); }
  revise(id: string) { return this.api.command('POST', `per-diems/${id}/revise`, {}); }
  actualDates(id: string, start: string, end: string) { return this.api.command('PATCH', `trips/${id}/actual-dates`, { actualStartDate: start, actualEndDate: end }); }
}
