import { ApiRecord } from '../../data-access/http/api-types';
import { locationLabel } from '../../domain/utils/route';
import { Load, LoadView } from '../../features/loads/loads.models';
import { financialSummary } from './financial-summary';
export function recordLabel(row: ApiRecord | string | null | undefined): string {
  if (typeof row === 'string') return row;
  return (
    row?.['name'] ??
    row?.['unitNumber'] ??
    row?.['loadNumber'] ??
    row?.['tripNumber'] ??
    row?.['invoiceNumber'] ??
    (row?.['firstName'] ? [row['firstName'], row['lastName']].join(' ') : '—')
  );
}
export function loadView(load: Load, financials: ApiRecord = {}): LoadView {
  const stops = [...(load.loadStop_load ?? [])].sort((a, b) => a.sequence - b.sequence);
  const first = stops[0],
    last = stops.at(-1);
  const links = load.tripLoad_load ?? [];
  const assignment =
    links.find((l) => !['REMOVED', 'COMPLETED'].includes(l.status)) ??
    links.find((l) => l.status === 'COMPLETED');
  const trip = assignment?.trip;
  const locations = stops.map((stop) => `${stop.city}, ${stop.state}`);
  return {
    ...load,
    customer: recordLabel(load.customer),
    broker: recordLabel(load.customer),
    origin: first ? `${first.city}, ${first.state}` : 'Route not set',
    destination: last ? `${last.city}, ${last.state}` : 'Route not set',
    route:
      locations.length > 4
        ? `${locations[0]} → ${locations.length - 2} stops → ${locations.at(-1)}`
        : locations.join(' → '),
    stopCount: stops.length,
    pickup: first?.appointmentStart || '',
    delivery: last?.appointmentStart || '',
    equipment: load.equipmentRequired || 'Other',
    miles: Number(load.estimatedRouteMiles ?? 0),
    profit: financialSummary(financials['load:' + load.id]).profit,
    tripId: trip?.id,
    tripLoad: assignment,
    trip,
    truckId: trip?.truckId,
    trailerId: trip?.trailerId,
    driverId: trip?.driverId,
    truck: recordLabel(trip?.truck),
    trailer: recordLabel(trip?.trailer),
    driver: recordLabel(trip?.driver),
    dispatch: trip ? `${trip.tripNumber} · ${recordLabel(trip.truck)}` : '',
    stops,
    roundTrip: !!first && !!last && first.city === last.city && first.state === last.state,
  };
}
export const tripRow = <T extends ApiRecord>(t: T, financials: ApiRecord = {}) => {
  const f = financialSummary(financials['trip:' + t['id']]);
  return {
    ...t,
    startLocation: locationLabel(t['startLocation']),
    endLocation: locationLabel(t['endLocation']),
    ...f,
    truck: recordLabel(t['truck']),
    trailer: recordLabel(t['trailer']),
    driver: recordLabel(t['driver']),
    loadCount: t['tripLoad_trip']?.length ?? 0,
    cost: f.expenses + f.operatingCost + f.driverCost,
  };
};
export const fuelRow = <T extends ApiRecord>(f: T) => ({
  ...f,
  trip: recordLabel(f['trip']),
  load: recordLabel(f['load']),
  truck: recordLabel(f['truck']),
  driver: recordLabel(f['driver']),
  location: f['city'] + ', ' + (f['state'] || 'State missing'),
  vendor: recordLabel(f['vendor']),
});
export const invoiceRow = <T extends ApiRecord>(i: T) => ({
  ...i,
  customer: recordLabel(i['customer']),
  paid: Number(i['paidAmount'] ?? 0),
  balance: Number(i['balance'] ?? 0),
});
export const expenseRow = <T extends ApiRecord>(e: T) => ({
  ...e,
  description: e['description']?.trim() || (e['category'] ? recordLabel(e['category']) : 'Expense'),
  category: recordLabel(e['category']),
  vendor: recordLabel(e['vendor']),
  truck: recordLabel(e['truck'] ?? e['trailer']),
  load: recordLabel(e['load']),
  trip: recordLabel(e['trip']),
  receipt: e['document_expense']?.length ? 'Available' : 'Missing',
  status: e['deletedAt'] ? 'ARCHIVED' : 'RECORDED',
});
export const maintenanceRow = <T extends ApiRecord>(m: T) => ({
  ...m,
  vendor: recordLabel(m['vendor']),
  expense: m['expenseId'] ? 'View expense' : '',
  equipment: recordLabel(m['truck'] ?? m['trailer']),
});

export const truckRow = <T extends ApiRecord>(t: T, financials: ApiRecord = {}) => {
  const f = financialSummary(financials['truck:' + t['id']]);
  return {
    ...t,
    revenue: f.revenue,
    expenses: f.expenses + f.driverCost + f.operatingCost,
    profit: f.profit,
    miles: f.totalMiles,
    driver: recordLabel(t['trip_truck']?.[0]?.driver),
  };
};
