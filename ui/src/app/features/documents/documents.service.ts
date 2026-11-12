import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ApiClient, Page } from '../../data-access/http/api-client';
import { CreateDocumentInput, DocumentRecord, UpdateDocumentInput } from './documents.models';

@Injectable({ providedIn: 'root' })
export class DocumentsService {
  private readonly api = inject(ApiClient);
  list(query: Record<string, unknown> = {}): Observable<Page<DocumentRecord>> {
    return this.api.get<Page<DocumentRecord>>('documents', query);
  }
  stats(query: Record<string, unknown> = {}): Observable<Record<string, number>> {
    const { page, pageSize, ...filters } = query;
    return this.api.get<Record<string, number>>('documents/stats', filters);
  }
  get(id: string): Observable<DocumentRecord> {
    return this.api
      .get<{ data: DocumentRecord }>('documents/' + id)
      .pipe(map((response) => response.data));
  }

  create(input: CreateDocumentInput) {
    return this.api.post<DocumentRecord>('documents', input);
  }
  update(id: string, input: UpdateDocumentInput) {
    return this.api.patch<DocumentRecord>('documents/' + id, input);
  }
  updateDocument(id: string, input: UpdateDocumentInput) {
    return this.update(id, input);
  }

  delete(id: string) {
    return this.api.delete<DocumentRecord>(`documents/${id}`);
  }

  archive(id: string) {
    return this.api.post<DocumentRecord>(`documents/${id}/archive`, {});
  }
}
