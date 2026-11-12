import { RecordReason } from '../../domain/models/record-state';

export interface CommandFailure {
  message: string;
  reasons: RecordReason[];
}
export function commandFailure(error: unknown): CommandFailure {
  return {
    message: error instanceof Error ? error.message : 'Unable to complete action.',
    reasons: (error as { reasons?: RecordReason[] } | null)?.reasons ?? [],
  };
}
