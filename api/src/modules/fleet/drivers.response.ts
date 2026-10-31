import type { RecordRow } from '../../common/query/read-model.js';

/** The read include limits the historical relation to the single active trip. */
export function driverReadRow(row: RecordRow): RecordRow {
  const { trip_driver, ...driver } = row;
  return { ...driver, currentTrip: trip_driver?.[0] ?? null };
}
