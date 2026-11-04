import { TrailerStatus } from '../trailers/trailers.models';
import { AppRessource } from '../../core/config/domain-options';
import { ResourceActionDefinition } from '../../domain/models/resource-action';
import { LoadStatus } from '../loads/loads.models';
import { Trip, TripLoad, TripLoadStatus, TripStatus } from './trips.models';

export enum TripAction {
  VIEW = 'VIEW',
  EDIT = 'EDIT',
  ASSIGN_DRIVER = 'ASSIGN_DRIVER',
  ASSIGN_EQUIPMENT = 'ASSIGN_EQUIPMENT',
  ADD_LOAD = 'ADD_LOAD',
  REMOVE_LOAD = 'REMOVE_LOAD',
  DISPATCH = 'DISPATCH',
  START = 'START',
  COMPLETE = 'COMPLETE',
  CANCEL = 'CANCEL',
  ADD_EXPENSE = 'ADD_EXPENSE',
  ADD_FUEL = 'ADD_FUEL',
}

export type TripActionHandlers = Partial<Record<TripAction, (trip: Trip) => unknown>>;
const live = (trip: Trip) => !trip.deletedAt;
export const canAssignTrip = (trip: Trip) =>
  live(trip) && [TripStatus.PLANNED, TripStatus.DISPATCHED].includes(trip.status);
export const canEditTrip = (trip: Trip) =>
  live(trip) &&
  [TripStatus.PLANNED, TripStatus.DISPATCHED, TripStatus.IN_PROGRESS].includes(trip.status);
export const canDeleteTrip = (trip: Trip) =>
  live(trip) &&
  [TripStatus.PLANNED, TripStatus.DISPATCHED, TripStatus.CANCELLED].includes(trip.status) &&
  !trip.startedAt &&
  trip.startOdometer == null &&
  trip.endOdometer == null &&
  !trip.endDate &&
  !(trip.tripLoad_trip ?? []).some(
    (link) => link.status !== TripLoadStatus.REMOVED || !!link.executionStartedAt,
  ) &&
  trip.lifecycle?.delete?.allowed !== false;
export const removableTripLoads = (trip: Trip) =>
  canAssignTrip(trip)
    ? (trip.tripLoad_trip ?? []).filter(
        (link) =>
          !!link.loadId &&
          [TripLoadStatus.ASSIGNED, TripLoadStatus.DISPATCHED, TripLoadStatus.IN_PROGRESS].includes(
            link.status,
          ),
      )
    : [];

function assetsReady(trip: Trip) {
  // A trailer is optional (e.g. power-only trips). Validate it when assigned.
  return (
    !!trip.driverId &&
    !!trip.truckId &&
    trip.driver?.id === trip.driverId &&
    trip.driver.status === 'ACTIVE' &&
    !trip.driver.deletedAt &&
    trip.truck?.id === trip.truckId &&
    trip.truck.status === 'AVAILABLE' &&
    !trip.truck.deletedAt &&
    (!trip.trailerId ||
      (trip.trailer?.id === trip.trailerId &&
        trip.trailer.status === TrailerStatus.AVAILABLE &&
        !trip.trailer.deletedAt))
  );
}
function validLinks(trip: Trip, valid: (link: TripLoad) => boolean) {
  // Unknown relationships are not treated as a verified empty/deadhead trip.
  return (
    !!trip.tripLoad_trip &&
    trip.tripLoad_trip.every(
      (link) =>
        link.status === TripLoadStatus.REMOVED ||
        (!!link.loadId &&
          link.tripId === trip.id &&
          !!link.load &&
          !link.load.deletedAt &&
          valid(link)),
    )
  );
}
export const canStartTrip = (trip: Trip) =>
  canAssignTrip(trip) &&
  assetsReady(trip) &&
  validLinks(
    trip,
    (link) =>
      [TripLoadStatus.ASSIGNED, TripLoadStatus.DISPATCHED].includes(link.status) &&
      !!link.load &&
      [LoadStatus.DISPATCHED, LoadStatus.PICKED_UP].includes(link.load.status),
  );
export const canDispatchTrip = (trip: Trip) =>
  trip.status === TripStatus.PLANNED && canStartTrip(trip);
export const canCompleteTrip = (trip: Trip) =>
  live(trip) &&
  trip.status === TripStatus.IN_PROGRESS &&
  !!trip.truckId &&
  !!trip.driverId &&
  !!trip.startDate &&
  trip.startOdometer != null &&
  validLinks(
    trip,
    (link) =>
      !!link.load &&
      ((link.status === TripLoadStatus.IN_PROGRESS &&
        [LoadStatus.DISPATCHED, LoadStatus.PICKED_UP, LoadStatus.IN_TRANSIT].includes(
          link.load.status,
        )) ||
        (link.status === TripLoadStatus.COMPLETED &&
          [LoadStatus.DELIVERED, LoadStatus.INVOICED, LoadStatus.PAID].includes(link.load.status))),
  );

export const tripActionDefinitions: readonly ResourceActionDefinition<Trip, TripAction>[] = [
  { id: TripAction.VIEW, label: 'View details', icon: 'pi pi-eye' },
  {
    id: TripAction.EDIT,
    label: 'Edit trip',
    icon: 'pi pi-pencil',
    permission: AppRessource.TRIPS,
    visible: canEditTrip,
  },
  {
    id: TripAction.ASSIGN_DRIVER,
    label: 'Assign driver',
    icon: 'pi pi-user',
    permission: AppRessource.TRIPS,
    visible: canAssignTrip,
  },
  {
    id: TripAction.ASSIGN_EQUIPMENT,
    label: 'Assign truck / trailer',
    icon: 'pi pi-truck',
    permission: AppRessource.TRIPS,
    visible: canAssignTrip,
  },
  {
    id: TripAction.ADD_LOAD,
    label: 'Add load',
    icon: 'pi pi-plus',
    permission: AppRessource.TRIPS,
    visible: canAssignTrip,
  },
  {
    id: TripAction.REMOVE_LOAD,
    label: 'Remove load',
    icon: 'pi pi-times',
    permission: AppRessource.TRIPS,
    visible: (trip) => removableTripLoads(trip).length > 0,
    destructive: true,
  },
  {
    id: TripAction.DISPATCH,
    label: 'Dispatch trip',
    icon: 'pi pi-send',
    permission: AppRessource.TRIPS,
    visible: canDispatchTrip,
  },
  {
    id: TripAction.START,
    label: 'Start trip',
    icon: 'pi pi-play',
    permission: AppRessource.TRIPS,
    visible: canStartTrip,
  },
  {
    id: TripAction.COMPLETE,
    label: 'Complete trip',
    icon: 'pi pi-check-circle',
    permission: AppRessource.TRIPS,
    visible: canCompleteTrip,
  },
  {
    id: TripAction.CANCEL,
    label: 'Cancel trip',
    icon: 'pi pi-ban',
    permission: AppRessource.TRIPS,
    visible: (trip) => canEditTrip(trip) && trip.lifecycle?.cancel?.allowed === true,
    destructive: true,
  },
  {
    id: TripAction.ADD_EXPENSE,
    label: 'Add expense',
    icon: 'pi pi-receipt',
    permission: AppRessource.EXPENSES,
    visible: live,
  },
  {
    id: TripAction.ADD_FUEL,
    label: 'Add fuel',
    icon: 'pi pi-gauge',
    permission: AppRessource.FUEL,
    visible: live,
  },
];
