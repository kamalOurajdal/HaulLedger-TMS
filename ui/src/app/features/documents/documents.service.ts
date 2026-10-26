import { Injectable } from '@angular/core';
import { FeatureService } from '../../data-access/http/feature-service';
import type { CreateDocumentInput, DocumentRecord, UpdateDocumentInput } from './documents.models';

@Injectable({ providedIn: 'root' })
export class DocumentsService extends FeatureService<DocumentRecord> {
  constructor() {
    super('documents');
  }
  create(input: CreateDocumentInput) {
    return this.command<DocumentRecord>('POST', 'documents', input);
  }
  update(id: string, input: UpdateDocumentInput) {
    return this.command<DocumentRecord>('PATCH', 'documents/' + id, input);
  }
  updateDocument(id: string, input: UpdateDocumentInput) {
    return this.update(id, input);
  }
}
