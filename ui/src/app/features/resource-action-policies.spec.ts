import { actionLink, actionLoad, actionTrip } from '../testing/action-records';
import { canAssignLoad, canEditLoad, canInvoiceLoad, canRemoveLoad } from './loads/load-rules';
import { LoadStatus } from './loads/loads.models';
import { canCompleteTrip, canStartTrip, removableTripLoads } from './trips/trip-rules';
import { TripLoadStatus, TripStatus } from './trips/trips.models';

describe('load action policies', () => {
  it.each(Object.values(LoadStatus))(
    'limits load editing, assignment and invoicing for %s',
    (status) => {
      const load = actionLoad({ status });
      expect(canEditLoad(load)).toBe([LoadStatus.DRAFT, LoadStatus.AVAILABLE].includes(status));
      expect(canAssignLoad(load)).toBe([LoadStatus.DRAFT, LoadStatus.AVAILABLE].includes(status));
      expect(canInvoiceLoad(load)).toBe(status === LoadStatus.DELIVERED);
    },
  );
  it('requires an active parent trip before removing a load', () => {
    expect(canRemoveLoad(actionLoad({ assignment: null }))).toBe(false);
    expect(canRemoveLoad(actionLoad({ assignment: actionLink({ trip: undefined }) }))).toBe(false);
    expect(canRemoveLoad(actionLoad({ assignment: actionLink({ tripId: '' }) }))).toBe(false);
    expect(canRemoveLoad(actionLoad({ assignment: actionLink() }))).toBe(true);
  });
});

describe('trip action policies', () => {
  it.each(Object.values(TripStatus))('limits trip execution for %s', (status) => {
    const trip = actionTrip({ status, startDate: '2026-10-01', startOdometer: '0' });
    expect(canStartTrip(trip)).toBe([TripStatus.PLANNED, TripStatus.DISPATCHED].includes(status));
    expect(canCompleteTrip(trip)).toBe(status === TripStatus.IN_PROGRESS);
  });
  it('allows deadhead trips but checks assets and loaded freight', () => {
    expect(canStartTrip(actionTrip())).toBe(true);
    expect(canStartTrip(actionTrip({ truckId: '' }))).toBe(false);
    expect(canStartTrip(actionTrip({ driverId: '' }))).toBe(false);
    expect(canStartTrip(actionTrip({ driver: undefined }))).toBe(false);
    expect(canStartTrip(actionTrip({ truck: undefined }))).toBe(false);
    expect(canStartTrip(actionTrip({ trailerId: 'trailer-1', trailer: null }))).toBe(false);
    expect(canStartTrip(actionTrip({ tripLoad_trip: undefined }))).toBe(false);
    expect(canStartTrip(actionTrip({ tripLoad_trip: [actionLink()] }))).toBe(true);
    expect(canStartTrip(actionTrip({ tripLoad_trip: [actionLink({ load: undefined })] }))).toBe(
      false,
    );
    expect(
      canStartTrip(
        actionTrip({
          tripLoad_trip: [actionLink({ load: actionLoad({ status: LoadStatus.CANCELLED }) })],
        }),
      ),
    ).toBe(false);
  });
  it('completion delivers active freight and permits completed or removed assignments', () => {
    const trip = actionTrip({
      status: TripStatus.IN_PROGRESS,
      startDate: '2026-10-01',
      startOdometer: '0',
    });
    expect(
      canCompleteTrip({
        ...trip,
        tripLoad_trip: [
          actionLink({
            status: TripLoadStatus.IN_PROGRESS,
            load: actionLoad({ status: LoadStatus.IN_TRANSIT }),
          }),
        ],
      }),
    ).toBe(true);
    expect(
      canCompleteTrip({
        ...trip,
        tripLoad_trip: [
          actionLink({
            status: TripLoadStatus.COMPLETED,
            load: actionLoad({ status: LoadStatus.DELIVERED }),
          }),
        ],
      }),
    ).toBe(true);
    expect(
      canCompleteTrip({ ...trip, tripLoad_trip: [actionLink({ status: TripLoadStatus.REMOVED })] }),
    ).toBe(true);
    expect(canCompleteTrip({ ...trip, tripLoad_trip: [actionLink()] })).toBe(false);
    expect(canCompleteTrip({ ...trip, startOdometer: null })).toBe(false);
    expect(canCompleteTrip({ ...trip, startDate: null })).toBe(false);
    expect(removableTripLoads({ ...trip, tripLoad_trip: [actionLink()] })).toEqual([]);
  });
});
