/** Decimal values are numbers for display only; the API calculates and stores money. */
export type PerDiemStatus = 'SUGGESTED' | 'APPROVED' | 'REJECTED' | 'SETTLED';
export type PerDiemDayType = 'DEPARTURE' | 'FULL' | 'RETURN' | 'MANUAL';
export interface DriverPerDiemConfig {
  enabled: boolean;
  policyMode: 'COMPANY_DEFAULT' | 'CUSTOM';
  customDailyRate?: number | null;
  customDepartureDayPercent?: number | null;
  customFullDayPercent?: number | null;
  customReturnDayPercent?: number | null;
}
export interface PerDiemPolicy {
  enabled: boolean;
  defaultDailyRate: number;
  departureDayPercent: number;
  fullDayPercent: number;
  returnDayPercent: number;
  requireOvernightTravel: boolean;
  autoSuggestOnTripCompletion: boolean;
  timezone?: string;
}
export interface EffectivePerDiemPolicy extends Omit<PerDiemPolicy, 'defaultDailyRate'> {
  dailyRate: number;
  source: 'COMPANY_DEFAULT' | 'DRIVER_OVERRIDE';
}
export interface PerDiemEntry {
  id: string;
  companyId: string;
  driverId: string;
  tripId?: string | null;
  date: string;
  dayType: PerDiemDayType;
  baseRate: number;
  percentage: number;
  amount: number;
  status: PerDiemStatus;
  policySource: 'COMPANY_DEFAULT' | 'DRIVER_OVERRIDE' | 'MANUAL';
  settlementId?: string | null;
  notes?: string | null;
  rejectionReason?: string | null;
  approvedAt?: string | null;
  rejectedAt?: string | null;
  driver?: { id: string; firstName: string; lastName: string };
  trip?: { id: string; tripNumber: string } | null;
  settlement?: { id: string; settlementNumber: string } | null;
}
export interface PerDiemSuggestion {
  tripId: string;
  tripNumber: string;
  driver: { id: string; name: string };
  actualStartDate: string | null;
  actualEndDate: string | null;
  timezone: string;
  enabled: boolean;
  reason: string | null;
  entries: PerDiemEntry[];
  suggestedDays: number;
  suggestedTotal: number;
}
export interface ManualPerDiem {
  driverId: string;
  tripId?: string;
  date: string;
  baseRate: string;
  percentage: string;
  notes?: string;
}
