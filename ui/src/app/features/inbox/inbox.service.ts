import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ApiClient, Page } from '../../data-access/http/api-client';
import { InboxItem } from './inbox.models';

@Injectable({ providedIn: 'root' })
export class InboxService {
  private readonly api = inject(ApiClient);
  list(query: Record<string, unknown> = {}): Observable<Page<InboxItem>> {
    return this.api.get<Page<InboxItem>>('inbox', query);
  }
  stats(query: Record<string, unknown> = {}): Observable<Record<string, number>> {
    const { page, pageSize, ...filters } = query;
    return this.api.get<Record<string, number>>('inbox/stats', filters);
  }
  get(id: string): Observable<InboxItem> {
    return this.api.get<{ data: InboxItem }>('inbox/' + id).pipe(map((response) => response.data));
  }

  confirmExtraction(id: string, extractionId: string, value: string) {
    return this.api.patch<InboxItem>(`inbox/${id}/extractions/${extractionId}`, {
      value,
      confirmed: true,
    });
  }

  delete(id: string) {
    return this.api.delete<InboxItem>(`inbox/${id}`);
  }

  archive(id: string) {
    return this.api.post<InboxItem>(`inbox/${id}/archive`, {});
  }

  dismiss(id: string) {
    return this.api.post<InboxItem>(`inbox/${id}/dismiss`, {});
  }
}
