import { sum, ratio, type DecimalValue } from '../../common/domain/money.js';
export function aggregateIfta(
  mileage: {
    jurisdiction: string;
    totalMiles: DecimalValue;
    taxableMiles: DecimalValue;
  }[],
  fuel: { state: string | null; fuelType: string; gallons: DecimalValue }[],
) {
  const diesel = fuel.filter((f) => f.fuelType === 'DIESEL');
  const totalMiles = sum(mileage.map((m) => m.totalMiles));
  const totalGallons = sum(diesel.map((f) => f.gallons));
  const fleetMpg = totalGallons.gt(0) ? ratio(totalMiles, totalGallons) : null;
  const jurisdictions = [
    ...new Set([
      ...mileage.map((m) => m.jurisdiction),
      ...diesel.flatMap((f) => (f.state ? [f.state] : [])),
    ]),
  ].sort();
  return {
    totalMiles,
    totalGallons,
    fleetMpg,
    unassignedGallons: sum(
      diesel.filter((f) => !f.state).map((f) => f.gallons),
    ),
    jurisdictions: jurisdictions.map((jurisdiction) => ({
      jurisdiction,
      totalMiles: sum(
        mileage
          .filter((m) => m.jurisdiction === jurisdiction)
          .map((m) => m.totalMiles),
      ),
      taxableMiles: sum(
        mileage
          .filter((m) => m.jurisdiction === jurisdiction)
          .map((m) => m.taxableMiles),
      ),
      taxPaidGallons: sum(
        diesel.filter((f) => f.state === jurisdiction).map((f) => f.gallons),
      ),
      fleetMpg,
    })),
    taxCalculation: null,
    preparationOnly: true,
    notice:
      'Preparation totals only. Tax rates, eligibility, exemptions, credits, and filing are not calculated.',
  };
}

// One observed journey can arrive from several providers. Prefer the authoritative source, never sum duplicate observations.
export function selectJurisdictionMileage<
  T extends {
    tripId: string;
    date: Date;
    jurisdiction: string;
    source: string;
  },
>(rows: T[]): T[] {
  const priority: Record<string, number> = {
    ROUTE_ESTIMATE: 0,
    DRIVER_ODOMETER: 1,
    ELD_GPS: 2,
    ECU_ODOMETER: 3,
    MANUAL: 4,
  };
  const chosen = new Map<string, T>();
  for (const row of rows) {
    const key = `${row.tripId}:${row.date.toISOString().slice(0, 10)}:${row.jurisdiction}`;
    const previous = chosen.get(key);
    if (
      !previous ||
      (priority[row.source] ?? 0) > (priority[previous.source] ?? 0)
    )
      chosen.set(key, row);
  }
  return [...chosen.values()];
}
