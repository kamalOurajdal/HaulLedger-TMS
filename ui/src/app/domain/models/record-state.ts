import { AppRessource } from '../../core/config/domain-options';

export interface RecordReason {
  code: string;
  message: string;
  href?: string;
}
export interface RecordEligibility {
  allowed: boolean;
  reasons: RecordReason[];
}
export enum RecordAction {
  DELETE = 'DELETE',
  CANCEL = 'CANCEL',
  DEACTIVATE = 'DEACTIVATE',
  ACTIVATE = 'ACTIVATE',
  ARCHIVE = 'ARCHIVE',
  DISMISS = 'DISMISS',
  REMOVE_ADJUSTMENT = 'REMOVE_ADJUSTMENT',
}

/** Lowercase keys are the existing API contract, not UI action identifiers. */
export const recordWireActions = {
  [RecordAction.DELETE]: 'delete',
  [RecordAction.CANCEL]: 'cancel',
  [RecordAction.DEACTIVATE]: 'deactivate',
  [RecordAction.ACTIVATE]: 'activate',
  [RecordAction.ARCHIVE]: 'archive',
  [RecordAction.DISMISS]: 'dismiss',
  [RecordAction.REMOVE_ADJUSTMENT]: 'remove-adjustment',
} as const;
export type RecordResource = AppRessource;
export interface RecordState {
  id: string;
  lifecycle?: Partial<Record<(typeof recordWireActions)[RecordAction], RecordEligibility>>;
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
export interface RecordInput {
  reason?: string;
  endDate?: string;
  endOdometer?: string;
}
export const recordActionLabels: Record<RecordAction, string> = {
  [RecordAction.DELETE]: 'Delete',
  [RecordAction.CANCEL]: 'Cancel',
  [RecordAction.DEACTIVATE]: 'Deactivate',
  [RecordAction.ACTIVATE]: 'Reactivate',
  [RecordAction.ARCHIVE]: 'Archive',
  [RecordAction.DISMISS]: 'Dismiss',
  [RecordAction.REMOVE_ADJUSTMENT]: 'Remove driver adjustment',
};
export const recordActionProgress: Record<RecordAction, string> = {
  [RecordAction.DELETE]: 'Deleting…',
  [RecordAction.CANCEL]: 'Cancelling…',
  [RecordAction.DEACTIVATE]: 'Deactivating…',
  [RecordAction.ACTIVATE]: 'Reactivating…',
  [RecordAction.ARCHIVE]: 'Archiving…',
  [RecordAction.DISMISS]: 'Dismissing…',
  [RecordAction.REMOVE_ADJUSTMENT]: 'Removing adjustment…',
};
