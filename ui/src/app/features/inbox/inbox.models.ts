import type { LifecycleRecord } from '../../domain/models/lifecycle';
import type { DocumentRecord } from '../documents/documents.models';
export interface ExtractionField {
  field: string;
  value: string;
  confidence: number;
  confirmed: boolean;
}

/** JSON record returned by the API. Decimal and date values remain strings. */
export interface InboxItem extends LifecycleRecord {
  archivedAt?: string | null;
  processedEntityId?: string | null;
  processedEntityType?: 'Load' | 'Expense' | null;
  id: string;
  companyId: string;
  source: 'TELEGRAM' | 'EMAIL' | 'UPLOAD' | 'MANUAL';
  rawText?: string | null;
  status: 'NEW' | 'PROCESSING' | 'NEEDS_REVIEW' | 'PROCESSED' | 'IGNORED';
  receivedAt: string;
  documentId?: string | null;
  document?: DocumentRecord | null;
  createdAt: string;
  updatedAt: string;
  extractionResult_inboxItem?: ExtractionResult[];
}

/** JSON record returned by the API. Decimal and date values remain strings. */
export interface ExtractionResult {
  id: string;
  companyId: string;
  field: string;
  extractedValue: string;
  confidence: string;
  confirmed: boolean;
  inboxItemId: string;
  inboxItem?: InboxItem;
  createdAt: string;
  updatedAt: string;
}
