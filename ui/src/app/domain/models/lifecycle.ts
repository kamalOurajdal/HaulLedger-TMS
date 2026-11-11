import { AppRessource } from '../../core/config/domain-options';

export interface LifecycleReason {
  code: string;
  message: string;
  href?: string;
}
export interface LifecycleEligibility {
  allowed: boolean;
  reasons: LifecycleReason[];
}
export enum LifecycleAction {
  DELETE = 'DELETE',
  CANCEL = 'CANCEL',
  DEACTIVATE = 'DEACTIVATE',
  ACTIVATE = 'ACTIVATE',
  ARCHIVE = 'ARCHIVE',
  DISMISS = 'DISMISS',
  REMOVE_ADJUSTMENT = 'REMOVE_ADJUSTMENT',
}

/** Lowercase keys are the existing API contract, not UI action identifiers. */
export const lifecycleWireActions = {
  [LifecycleAction.DELETE]: 'delete',
  [LifecycleAction.CANCEL]: 'cancel',
  [LifecycleAction.DEACTIVATE]: 'deactivate',
  [LifecycleAction.ACTIVATE]: 'activate',
  [LifecycleAction.ARCHIVE]: 'archive',
  [LifecycleAction.DISMISS]: 'dismiss',
  [LifecycleAction.REMOVE_ADJUSTMENT]: 'remove-adjustment',
} as const;
export type LifecycleResource = AppRessource;
export interface LifecycleRecord {
  id: string;
  lifecycle?: Partial<Record<(typeof lifecycleWireActions)[LifecycleAction], LifecycleEligibility>>;
  status?: string;
  startedAt?: string | null;
  startDate?: string | null;
  startOdometer?: string | number | null;
  cancelledAt?: string | null;
  cancellationReason?: string | null;
  deletedAt?: string | null;
  _count?: Record<string, number>;
  tripLoad_trip?: { status: string }[];
}
export interface LifecycleInput {
  reason?: string;
  endDate?: string;
  endOdometer?: string;
}
export const lifecycleResources: Partial<
  Record<LifecycleResource, { label: string; area: 'dispatch' | 'accounting' | 'documents' }>
> = {
  [AppRessource.LOADS]: { label: 'Load', area: 'dispatch' },
  [AppRessource.TRIPS]: { label: 'Trip', area: 'dispatch' },
  [AppRessource.TRUCKS]: { label: 'Truck', area: 'dispatch' },
  [AppRessource.TRAILERS]: { label: 'Trailer', area: 'dispatch' },
  [AppRessource.DRIVERS]: { label: 'Driver', area: 'dispatch' },
  [AppRessource.CUSTOMERS]: { label: 'Customer', area: 'dispatch' },
  [AppRessource.VENDORS]: { label: 'Vendor', area: 'accounting' },
  [AppRessource.INVOICES]: { label: 'Invoice', area: 'accounting' },
  [AppRessource.PAYMENTS]: { label: 'Payment', area: 'accounting' },
  [AppRessource.EXPENSES]: { label: 'Expense', area: 'accounting' },
  [AppRessource.FUEL]: { label: 'Fuel Purchase', area: 'accounting' },
  [AppRessource.MAINTENANCE]: { label: 'Maintenance Record', area: 'accounting' },
  [AppRessource.MAINTENANCE_SCHEDULES]: { label: 'Maintenance Schedule', area: 'accounting' },
  [AppRessource.SETTLEMENTS]: { label: 'Settlement', area: 'accounting' },
  [AppRessource.PER_DIEMS]: { label: 'Per Diem', area: 'accounting' },
  [AppRessource.DOCUMENTS]: { label: 'Document', area: 'documents' },
  [AppRessource.INBOX]: { label: 'Inbox Item', area: 'documents' },
  [AppRessource.EXPENCE_CATEGORIES]: { label: 'Category', area: 'accounting' },
};
export function resourcePath(resource: AppRessource): string {
  return resource === AppRessource.EXPENCE_CATEGORIES
    ? 'expense-categories'
    : resource.toLowerCase().replaceAll('_', '-');
}

/** Accept existing route/template values at the boundary. Internally use AppRessource. */
export function lifecycleResource(value: string): AppRessource | undefined {
  return Object.values(AppRessource).find(
    (resource) =>
      (value === resource || value === resourcePath(resource)) && !!lifecycleResources[resource],
  );
}

/** Supported endpoints only; the server validates each attempted transition. */
export function supportedLifecycleActions(resource: LifecycleResource): LifecycleAction[] {
  const actions = [LifecycleAction.DELETE];
  if ([AppRessource.LOADS, AppRessource.TRIPS].includes(resource))
    actions.push(LifecycleAction.CANCEL);
  if ([AppRessource.TRUCKS, AppRessource.TRAILERS, AppRessource.DRIVERS,
    AppRessource.CUSTOMERS, AppRessource.VENDORS, AppRessource.EXPENCE_CATEGORIES].includes(resource))
    actions.push(LifecycleAction.DEACTIVATE, LifecycleAction.ACTIVATE);
  if ([AppRessource.DOCUMENTS, AppRessource.INBOX].includes(resource))
    actions.push(LifecycleAction.ARCHIVE);
  if (resource === AppRessource.INBOX) actions.push(LifecycleAction.DISMISS);
  if (resource === AppRessource.EXPENSES) actions.push(LifecycleAction.REMOVE_ADJUSTMENT);
  return actions;
}
export const lifecycleLabels: Record<LifecycleAction, string> = {
  [LifecycleAction.DELETE]: 'Delete',
  [LifecycleAction.CANCEL]: 'Cancel',
  [LifecycleAction.DEACTIVATE]: 'Deactivate',
  [LifecycleAction.ACTIVATE]: 'Reactivate',
  [LifecycleAction.ARCHIVE]: 'Archive',
  [LifecycleAction.DISMISS]: 'Dismiss',
  [LifecycleAction.REMOVE_ADJUSTMENT]: 'Remove driver adjustment',
};
export const lifecycleProgress: Record<LifecycleAction, string> = {
  [LifecycleAction.DELETE]: 'Deleting…',
  [LifecycleAction.CANCEL]: 'Cancelling…',
  [LifecycleAction.DEACTIVATE]: 'Deactivating…',
  [LifecycleAction.ACTIVATE]: 'Reactivating…',
  [LifecycleAction.ARCHIVE]: 'Archiving…',
  [LifecycleAction.DISMISS]: 'Dismissing…',
  [LifecycleAction.REMOVE_ADJUSTMENT]: 'Removing adjustment…',
};
