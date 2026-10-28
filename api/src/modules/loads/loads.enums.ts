// Reuse the database enums so API validation and persisted values stay aligned.
export { LoadStatus, LoadStopType } from '../../generated/prisma/enums.js';

export enum LoadTab {
  AVAILABLE = 'Available',
  DISPATCHED = 'Dispatched',
  DELIVERED = 'Delivered',
  UNPAID = 'Unpaid',
  PAID = 'Paid',
  NEEDS_ATTENTION = 'Needs Attention',
}

export enum LoadPurpose {
  AVAILABLE = 'available',
  INVOICE_ELIGIBLE = 'invoice-eligible',
}
