import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ApiClient, Page } from '../../data-access/http/api-client';
import {
  CreateSettlementInput,
  DriverSettlement,
  SettlementPreview,
  SettlementPreviewQuery,
  UpdateSettlementInput,
} from './settlements.models';

@Injectable({ providedIn: 'root' })
export class SettlementsService {
  private readonly api = inject(ApiClient);
  list(query: Record<string, unknown> = {}): Observable<Page<DriverSettlement>> {
    return this.api.get<Page<DriverSettlement>>('settlements', query);
  }
  stats(query: Record<string, unknown> = {}): Observable<Record<string, number>> {
    const { page, pageSize, ...filters } = query;
    return this.api.get<Record<string, number>>('settlements/stats', filters);
  }
  get(id: string): Observable<DriverSettlement> {
    return this.api
      .get<{ data: DriverSettlement }>('settlements/' + id)
      .pipe(map((response) => response.data));
  }

  create(input: CreateSettlementInput) {
    return this.api.post<DriverSettlement>('settlements', input);
  }
  update(id: string, input: UpdateSettlementInput) {
    return this.api.patch<DriverSettlement>('settlements/' + id, input);
  }
  preview(query: SettlementPreviewQuery) {
    return this.api.get<SettlementPreview>('settlements/preview', { ...query });
  }
  recordPeriodPay(input: { driverId: string; workDate: string; approvedHours?: string }) {
    return this.api.post<{ id: string }>('settlements/earnings', input);
  }
  correctEarning(id: string, input: { amount: string; reason: string }) {
    return this.api.patch<{ id: string }>('settlements/earnings/' + id, input);
  }
  approveSettlement(id: string) {
    return this.api.post<DriverSettlement>('settlements/' + id + '/approve', {});
  }
  paySettlement(id: string) {
    return this.api.post<DriverSettlement>('settlements/' + id + '/pay', {
      paidDate: new Date().toISOString(),
    });
  }

  delete(id: string) {
    return this.api.delete<Omit<DriverSettlement, 'driver'>>(`settlements/${id}`);
  }
}
