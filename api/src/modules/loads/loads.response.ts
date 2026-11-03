import type { RecordRow } from '../../common/query/read-model.js';
import { TripLoadStatus } from '../trips/trips.enums.js';

/** Present one assignment while retaining the full relation in the database. */
export function loadReadRow(row: RecordRow): RecordRow {
  const {
    tripLoad_load: links = [],
    invoiceLineItem_load: invoices = [],
    ...load
  } = row;
  // loadInclude orders newest first. Prefer an active assignment, then a completed one.
  const assignment =
    links.find((link: RecordRow) =>
      [
        TripLoadStatus.ASSIGNED,
        TripLoadStatus.DISPATCHED,
        TripLoadStatus.IN_PROGRESS,
      ].includes(link.status),
    ) ??
    links.find((link: RecordRow) => link.status === TripLoadStatus.COMPLETED) ??
    null;
  return {
    ...load,
    assignment,
    canInvoice: row.status === 'DELIVERED' && invoices.length === 0,
  };
}
