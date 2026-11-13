export interface RecordReason {
  code: string;
  message: string;
  href?: string;
}
export interface RecordState {
  id: string;
  status?: string;
  startedAt?: string | null;
  startDate?: string | null;
  startOdometer?: string | number | null;
  cancelledAt?: string | null;
  deletedAt?: string | null;
  tripLoad_trip?: { status: string }[];
}
