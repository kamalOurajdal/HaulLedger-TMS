import { Injectable, inject } from '@angular/core';
import { WorkspaceState } from './workspace-state';
import { MileageService } from './mileage.service';
import { CostService } from './cost.service';
import { COMPANY_ID, Trip, TripStop, TripStatus } from '../../domain/models/models';
import { CreateTripInput } from '../../domain/models/commands';
import { validateStopSequence, estimateRouteMiles, parseLocation } from '../../domain/utils/route';
@Injectable({ providedIn: 'root' })
export class DispatchService {
  private data = inject(WorkspaceState);
  private mileage = inject(MileageService);
  private cost = inject(CostService);
  private assertLoad(id: string) {
    const load = this.data.loads().find((l) => l.id === id);
    if (!load || !['AVAILABLE', 'DISPATCHED', 'DRAFT'].includes(load.status))
      throw Error('Only available or dispatched loads can be assigned.');
    if (this.data.getLoadStops(id).length < 2)
      throw Error('Add pickup and delivery stops before dispatching.');
    return load;
  }
  createTrip(input: CreateTripInput): Trip {
    const truck = this.data.trucks().find((t) => t.id === input.truckId),
      driver = this.data.drivers().find((d) => d.id === input.driverId),
      trailer = input.trailerId
        ? this.data.trailers().find((t) => t.id === input.trailerId)
        : undefined;
    if (!truck || !driver || driver.status !== 'ACTIVE')
      throw Error('Choose an available truck and active driver.');
    if (
      /maintenance|out.of.service/i.test(truck.status) ||
      (input.trailerId && (!trailer || /maintenance|out.of.service/i.test(trailer.status)))
    )
      throw Error('This equipment is unavailable.');
    if (
      this.data
        .trips()
        .some(
          (t) =>
            ['PLANNED', 'DISPATCHED', 'IN_PROGRESS'].includes(t.status) &&
            (t.truckId === truck.id ||
              t.driverId === driver.id ||
              (!!input.trailerId && t.trailerId === input.trailerId)),
        )
    )
      throw Error('The truck, driver, or trailer already has an active trip.');
    if (!input.startLocation?.city || !input.startLocation.state || !input.startDate)
      throw Error('Enter the start city, state, and date.');
    if (input.endDate && input.endDate < input.startDate)
      throw Error('End date must follow the start date.');
    const id = input.id || this.data.id('trip'),
      tripNumber = input.tripNumber || `T-${this.data.trips().length + 100}`;
    if (this.data.trips().some((t) => t.id === id || t.tripNumber === tripNumber))
      throw Error('This trip number already exists.');
    const row: Trip = {
      ...input,
      id,
      tripNumber,
      companyId: COMPANY_ID,
      status: 'PLANNED',
      createdAt: this.data.now(),
      updatedAt: this.data.now(),
    };
    this.data.trips.update((rows) => [row, ...rows]);
    this.syncStops(id);
    return row;
  }
  createTripAndDispatch(loadId: string, input: CreateTripInput) {
    this.assertLoad(loadId);
    const trip = this.createTrip(input);
    this.dispatchToExistingTrip(loadId, trip.id);
    return trip;
  }
  dispatchToExistingTrip(loadId: string, tripId: string) {
    const load = this.assertLoad(loadId),
      trip = this.data.trips().find((t) => t.id === tripId);
    if (!trip || ['COMPLETED', 'CANCELLED'].includes(trip.status))
      throw Error('Choose an open trip.');
    const previous = this.data.activeTripLoad(loadId);
    if (previous?.tripId === tripId) return previous;
    if (
      previous &&
      this.data.trips().find((t) => t.id === previous.tripId)?.status === 'IN_PROGRESS'
    )
      throw Error('Freight on an in-progress trip cannot be reassigned.');
    const assignment = {
      id: this.data.id('assignment'),
      tripId,
      loadId,
      sequence: this.data.tripLoads(tripId).length + 1,
      status: 'DISPATCHED' as const,
      dispatchedAt: this.data.now(),
    };
    this.data.tripLoadLinks.update((rows) => [
      ...rows.map((r) => (r.id === previous?.id ? { ...r, status: 'REMOVED' as const } : r)),
      assignment,
    ]);
    this.data.loads.update((rows) =>
      rows.map((r) =>
        r.id === load.id ? { ...r, status: 'DISPATCHED', updatedAt: this.data.now() } : r,
      ),
    );
    this.data.trips.update((rows) =>
      rows.map((r) =>
        r.id === tripId && r.status === 'PLANNED' ? { ...r, status: 'DISPATCHED' } : r,
      ),
    );
    if (previous) this.syncStops(previous.tripId);
    this.syncStops(tripId);
    return assignment;
  }
  removeLoadFromTrip(id: string) {
    const assignment = this.data.activeTripLoad(id);
    if (!assignment) return false;
    const load = this.data.loads().find((l) => l.id === id);
    if (load && ['PICKED_UP', 'IN_TRANSIT', 'DELIVERED', 'INVOICED', 'PAID'].includes(load.status))
      throw Error('Picked-up freight cannot be removed from its trip.');
    this.data.tripLoadLinks.update((rows) =>
      rows.map((r) => (r.id === assignment.id ? { ...r, status: 'REMOVED' } : r)),
    );
    this.data.loads.update((rows) =>
      rows.map((r) => (r.id === id ? { ...r, status: 'AVAILABLE' } : r)),
    );
    this.syncStops(assignment.tripId);
    return true;
  }
  syncStops(id: string) {
    const trip = this.data.trips().find((t) => t.id === id);
    if (!trip) return;
    const requirements = this.data.tripLoads(id).flatMap((l) => this.data.getLoadStops(l.id));
    const previous = this.data
      .tripStops()
      .filter((s) => s.tripId === id)
      .sort((a, b) => a.plannedSequence - b.plannedSequence);
    let stops: TripStop[] = previous
      .filter(
        (s) =>
          s.type !== 'TRIP_END' &&
          (!s.loadStopId || requirements.some((r) => r.id === s.loadStopId)),
      )
      .map((s) => {
        const r = requirements.find((r) => r.id === s.loadStopId);
        return r
          ? {
              ...s,
              location: {
                city: r.city,
                state: r.state,
                address: r.address,
                facilityName: r.facilityName,
              },
              plannedArrival: r.appointmentStart,
            }
          : s;
      });
    if (!stops.length)
      stops = [
        {
          id: `${id}-start`,
          tripId: id,
          type: 'TRIP_START',
          plannedSequence: 1,
          location: trip.startLocation || parseLocation('Dispatch yard'),
        },
      ];
    for (const r of requirements)
      if (!stops.some((s) => s.loadStopId === r.id))
        stops.push({
          id: `${id}-${r.id}`,
          tripId: id,
          loadStopId: r.id,
          type: 'LOAD_STOP',
          plannedSequence: stops.length + 1,
          location: {
            city: r.city,
            state: r.state,
            address: r.address,
            facilityName: r.facilityName,
          },
          plannedArrival: r.appointmentStart,
          status: 'PLANNED',
        });
    if (trip.endLocation)
      stops.push(
        previous.find((s) => s.type === 'TRIP_END') || {
          id: `${id}-end`,
          tripId: id,
          type: 'TRIP_END',
          plannedSequence: stops.length + 1,
          location: trip.endLocation,
        },
      );
    stops = stops.map((s, i) => ({ ...s, plannedSequence: i + 1 }));
    this.data.tripStops.update((rows) => [...rows.filter((s) => s.tripId !== id), ...stops]);
    this.mileage.rebuild(id);
    this.cost.reallocateTrip(id);
  }
  reorderStops(id: string, orderedIds: string[]) {
    const old = this.data.tripStops().filter((s) => s.tripId === id);
    if (
      orderedIds.length !== old.length ||
      new Set(orderedIds).size !== old.length ||
      orderedIds.some((id) => !old.some((s) => s.id === id))
    )
      throw Error('The route changed. Refresh and try again.');
    const next = orderedIds.map((id, i) => ({
      ...old.find((s) => s.id === id)!,
      plannedSequence: i + 1,
    }));
    if (
      next[0]?.type !== 'TRIP_START' ||
      next.some((s, i) => s.type === 'TRIP_END' && i !== next.length - 1)
    )
      throw Error('Keep the trip start first and trip end last.');
    const validation = validateStopSequence(next, this.data.loadStops(), this.data.loads());
    if (!validation.valid) return validation;
    this.data.tripStops.update((rows) => [...rows.filter((s) => s.tripId !== id), ...next]);
    this.mileage.rebuild(id);
    this.cost.reallocateTrip(id);
    return validation;
  }
  completeLoad(id: string) {
    const assignment = this.data.activeTripLoad(id);
    if (!assignment) throw Error('Dispatch the load before completing it.');
    this.data.loads.update((rows) =>
      rows.map((l) =>
        l.id === id ? { ...l, status: 'DELIVERED', updatedAt: this.data.now() } : l,
      ),
    );
    this.data.tripLoadLinks.update((rows) =>
      rows.map((a) => (a.id === assignment.id ? { ...a, status: 'COMPLETED' } : a)),
    );
  }
  setStatus(id: string, status: TripStatus) {
    const trip = this.data.trips().find((t) => t.id === id);
    if (!trip) throw Error('Trip not found.');
    if (['COMPLETED', 'CANCELLED'].includes(trip.status) && status !== trip.status)
      throw Error('Closed trips cannot be reopened.');
    if (status === 'CANCELLED') {
      for (const l of this.data.tripLoads(id))
        if (['PICKED_UP', 'IN_TRANSIT'].includes(l.status))
          throw Error('Deliver the freight before cancelling this trip.');
      for (const l of this.data.tripLoads(id)) this.removeLoadFromTrip(l.id);
    }
    if (status === 'COMPLETED')
      for (const l of this.data.tripLoads(id))
        if (!['DELIVERED', 'INVOICED', 'PAID'].includes(l.status)) this.completeLoad(l.id);
    this.data.trips.update((rows) =>
      rows.map((t) => (t.id === id ? { ...t, status, updatedAt: this.data.now() } : t)),
    );
  }
  estimatedDeadhead(origin: string, destination: string) {
    return estimateRouteMiles(parseLocation(origin), parseLocation(destination));
  }
  estimatedDeadheadToLoad(tripId: string, loadId: string) {
    const stops = this.data
        .tripStops()
        .filter((s) => s.tripId === tripId && s.type !== 'TRIP_END')
        .sort((a, b) => a.plannedSequence - b.plannedSequence),
      pickup = this.data.getLoadStops(loadId).find((s) => s.type === 'PICKUP');
    return stops.length && pickup ? estimateRouteMiles(stops.at(-1)!.location, pickup) : 0;
  }
}
