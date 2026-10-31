import type { RecordRow } from '../../common/query/read-model.js';

/** The read include limits the historical relation to the single active trip. */
export function trailerReadRow(row: RecordRow): RecordRow {
  const { trip_trailer, ...trailer } = row;
  return { ...trailer, currentTrip: trip_trailer?.[0] ?? null };
}
