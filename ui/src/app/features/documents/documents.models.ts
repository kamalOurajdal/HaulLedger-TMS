import type { LifecycleRecord } from '../../domain/models/lifecycle';
import type { Expense } from '../expenses/expenses.models';
import type { InboxItem } from '../inbox/inbox.models';
import type { Load } from '../loads/loads.models';
import type { Trip } from '../trips/trips.models';
/** JSON record returned by the API. Decimal and date values remain strings. */
export interface DocumentRecord extends LifecycleRecord {
  id: string;
  companyId: string;
  type:
    | 'LOAD_OFFER'
    | 'RATE_CONFIRMATION'
    | 'BOL'
    | 'POD'
    | 'FUEL_RECEIPT'
    | 'SCALE_TICKET'
    | 'LUMPER_RECEIPT'
    | 'MAINTENANCE_INVOICE'
    | 'INVOICE'
    | 'OTHER';
  fileName: string;
  storageKey: string;
  mimeType?: string | null;
  size?: number | null;
  status: 'UPLOADED' | 'VERIFIED' | 'ARCHIVED';
  loadId?: string | null;
  load?: Load | null;
  tripId?: string | null;
  trip?: Trip | null;
  expenseId?: string | null;
  expense?: Expense | null;
  createdAt: string;
  updatedAt: string;
  inboxItem_document?: InboxItem[];
}

export interface CreateDocumentInput {
  type: DocumentRecord['type'];
  fileName: string;
  storageKey: string;
  mimeType?: string;
  size?: number;
  loadId?: string;
  tripId?: string;
  expenseId?: string;
}
export type UpdateDocumentInput = Partial<
  Omit<CreateDocumentInput, 'storageKey' | 'size' | 'mimeType'>
> & { status?: DocumentRecord['status'] };
