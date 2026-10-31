import type { RecordRow } from '../../common/query/read-model.js';

/** The read include limits the historical relation to the single active trip. */
export function truckReadRow(row: RecordRow): RecordRow {
  const { trip_truck, ...truck } = row;
  return { ...truck, currentTrip: trip_truck?.[0] ?? null };
}
