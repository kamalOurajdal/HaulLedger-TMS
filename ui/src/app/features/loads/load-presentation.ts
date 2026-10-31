import { Load, LoadView } from './loads.models';
import { recordLabel } from '../../shared/utils/record-label';

export function loadView(load: Load): LoadView {
  const stops = [...(load.loadStop_load ?? [])].sort((a, b) => a.sequence - b.sequence);
  const first = stops[0],
    last = stops.at(-1);
  const assignment = load.assignment ?? undefined;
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
