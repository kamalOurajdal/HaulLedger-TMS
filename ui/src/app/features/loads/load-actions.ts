import { AppRessource } from '../../core/config/domain-options';
import { ResourceActionDefinition } from '../../domain/models/resource-action';
import { InvoiceStatus } from '../invoices/invoices.models';
import { TripLoadStatus, TripStatus } from '../trips/trips.models';
import { Load, LoadStatus } from './loads.models';

export enum LoadAction {
  VIEW = 'VIEW',
  EDIT = 'EDIT',
  ASSIGN = 'ASSIGN',
  REMOVE_FROM_TRIP = 'REMOVE_FROM_TRIP',
  MARK_DELIVERED = 'MARK_DELIVERED',
  UPLOAD_POD = 'UPLOAD_POD',
  CREATE_INVOICE = 'CREATE_INVOICE',
  DUPLICATE = 'DUPLICATE',
  CANCEL = 'CANCEL',
}

export type LoadActionHandlers = Partial<Record<LoadAction, (load: Load) => unknown>>;

export function loadAssignments(load: Load) {
  return load.assignment;
}

export function activeLoadAssignment(load: Load) {
  return loadAssignments(load);
}

const live = (load: Load) => !load.deletedAt;

export const canEditLoad = (load: Load) =>
  [LoadStatus.DRAFT, LoadStatus.AVAILABLE].includes(load.status);

export const canAssignLoad = (load: Load) =>
  [LoadStatus.DRAFT, LoadStatus.AVAILABLE].includes(load.status);

export function canRemoveLoad(load: Load) {
  const link = activeLoadAssignment(load);
  return (
    live(load) &&
    !!link?.tripId &&
    !!link.trip &&
    !link.trip.deletedAt &&
    link.trip.id === link.tripId &&
    [TripStatus.PLANNED, TripStatus.DISPATCHED].includes(link.trip.status)
  );
}

export function canDeliverLoad(load: Load) {
  const link = activeLoadAssignment(load);
  return (
    live(load) &&
    [LoadStatus.DISPATCHED, LoadStatus.PICKED_UP, LoadStatus.IN_TRANSIT].includes(load.status) &&
    !!link?.tripId &&
    link.status === TripLoadStatus.IN_PROGRESS &&
    link.trip?.id === link.tripId &&
    link.trip?.status === TripStatus.IN_PROGRESS &&
    !link.trip.deletedAt
  );
}

export const canDeleteLoad = (load: Load) => live(load);

export const canInvoiceLoad = (load: Load) => load.status === LoadStatus.DELIVERED;

export const loadActionDefinitions: readonly ResourceActionDefinition<Load, LoadAction>[] = [
  { id: LoadAction.VIEW, label: 'View details', icon: 'pi pi-eye' },
  {
    id: LoadAction.EDIT,
    label: 'Edit load',
    icon: 'pi pi-pencil',
    permission: AppRessource.LOADS,
    visible: canEditLoad,
  },
  {
    id: LoadAction.ASSIGN,
    label: 'Assign to trip',
    icon: 'pi pi-send',
    permission: AppRessource.LOADS,
    visible: canAssignLoad,
  },
  {
    id: LoadAction.REMOVE_FROM_TRIP,
    label: 'Remove from trip',
    icon: 'pi pi-times',
    permission: AppRessource.LOADS,
    visible: canRemoveLoad,
    destructive: true,
  },
  // {
  //   id: LoadAction.MARK_DELIVERED,
  //   label: 'Mark delivered',
  //   icon: 'pi pi-check-circle',
  //   permission: AppRessource.LOADS,
  //   visible: canDeliverLoad,
  // },
  // Upload storage is not integrated. No handler or menu is registered for UPLOAD_POD.
  {
    id: LoadAction.CREATE_INVOICE,
    label: 'Create invoice',
    icon: 'pi pi-receipt',
    permission: AppRessource.INVOICES,
    visible: canInvoiceLoad,
  },
  {
    id: LoadAction.DUPLICATE,
    label: 'Duplicate load',
    icon: 'pi pi-copy',
    permission: AppRessource.LOADS,
    visible: live,
  },
  {
    id: LoadAction.CANCEL,
    label: 'Cancel load',
    icon: 'pi pi-ban',
    permission: AppRessource.LOADS,
    destructive: true,
    visible: live,
  },
];
