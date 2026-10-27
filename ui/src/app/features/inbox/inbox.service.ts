import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ApiClient, Page } from '../../data-access/http/api-client';
import { ApiRecord } from '../../data-access/http/api-types';
import { InboxItem } from './inbox.models';

@Injectable({ providedIn: 'root' })
export class InboxService {
  private readonly api = inject(ApiClient);
  list(query: Record<string, unknown> = {}): Observable<Page<InboxItem>> {
    return this.api.get<Page<InboxItem>>('workspace/inbox', query);
  }
  stats(query: Record<string, unknown> = {}): Observable<Record<string, number>> {
    const { page, pageSize, ...filters } = query;
    return this.api.get<Record<string, number>>('workspace/inbox/stats', filters);
  }
  get(id: string): Observable<InboxItem & { financials: Record<string, ApiRecord> }> {
    return this.api
      .get<{ data: InboxItem; financials: Record<string, ApiRecord> }>('workspace/inbox/' + id)
      .pipe(map((response) => ({ ...response.data, financials: response.financials })));
  }

  confirmExtraction(id: string, extractionId: string, value: string) {
    return this.api.patch<InboxItem>(`inbox/${id}/extractions/${extractionId}`, {
      value,
      confirmed: true,
    });
  }
  setInboxStatus(id: string, status: InboxItem['status']) {
    return this.api.patch<InboxItem>('inbox/' + id, { status });
  }
  removeInbox(id: string) {
    return this.setInboxStatus(id, 'IGNORED');
  }
}
