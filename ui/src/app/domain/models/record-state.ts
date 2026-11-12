export interface RecordReason {
  code: string;
  message: string;
  href?: string;
}
export interface RecordEligibility {
  allowed: boolean;
  reasons: RecordReason[];
}
export interface RecordState {
  id: string;
  lifecycle?: Partial<
    Record<
      'delete' | 'cancel' | 'deactivate' | 'activate' | 'archive' | 'dismiss' | 'remove-adjustment',
      RecordEligibility
    >
  >;
  status?: string;
  startedAt?: string | null;
  startDate?: string | null;
  startOdometer?: string | number | null;
  cancelledAt?: string | null;
  deletedAt?: string | null;
  _count?: Record<string, number>;
  tripLoad_trip?: { status: string }[];
}
