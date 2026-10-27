import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ApiClient, Page } from '../../data-access/http/api-client';
import { ApiRecord } from '../../data-access/http/api-types';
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
    return this.api.get<Page<DriverSettlement>>('workspace/settlements', query);
  }
  stats(query: Record<string, unknown> = {}): Observable<Record<string, number>> {
    const { page, pageSize, ...filters } = query;
    return this.api.get<Record<string, number>>('workspace/settlements/stats', filters);
  }
  get(id: string): Observable<DriverSettlement & { financials: Record<string, ApiRecord> }> {
    return this.api
      .get<{ data: DriverSettlement; financials: Record<string, ApiRecord> }>(
        'workspace/settlements/' + id,
      )
      .pipe(map((response) => ({ ...response.data, financials: response.financials })));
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
  approveSettlement(id: string) {
    return this.api.post<DriverSettlement>('settlements/' + id + '/approve', {});
  }
  paySettlement(id: string) {
    return this.api.post<DriverSettlement>('settlements/' + id + '/pay', {
      paidDate: new Date().toISOString(),
    });
  }
}
