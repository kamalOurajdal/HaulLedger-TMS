import type { RecordState } from '../../domain/models/record-state';

export enum PerDiemStatus {
  SUGGESTED = 'SUGGESTED',
  APPROVED = 'APPROVED',
  SETTLED = 'SETTLED',
}

export enum PerDiemDayType {
  DEPARTURE = 'DEPARTURE',
  FULL = 'FULL',
  RETURN = 'RETURN',
  MANUAL = 'MANUAL',
}
export interface DriverPerDiemConfig {
  enabled: boolean;
  policyMode: 'COMPANY_DEFAULT' | 'CUSTOM';
  customDailyRate?: string | null;
  customDepartureDayPercent?: string | null;
  customFullDayPercent?: string | null;
  customReturnDayPercent?: string | null;
}

export interface PerDiemPolicy {
  enabled: boolean;
  defaultDailyRate: string;
  departureDayPercent: string;
  fullDayPercent: string;
  returnDayPercent: string;
  requireOvernightTravel: boolean;
  autoSuggestOnTripCompletion: boolean;
  timezone?: string;
}

export interface EffectivePerDiemPolicy extends Omit<PerDiemPolicy, 'defaultDailyRate'> {
  dailyRate: string;
  source: 'COMPANY_DEFAULT' | 'DRIVER_OVERRIDE';
}

export interface PerDiemEntry extends RecordState {
  id: string;
  companyId: string;
  driverId: string;
  tripId?: string | null;
  date: string;
  dayType: PerDiemDayType;
  baseRate: string;
  percentage: string;
  amount: string;
  status: PerDiemStatus;
  policySource: 'COMPANY_DEFAULT' | 'DRIVER_OVERRIDE' | 'MANUAL';
  settlementId?: string | null;
  notes?: string | null;
  approvedAt?: string | null;
  driver?: { id: string; name?: string | null; firstName: string; lastName: string };
  trip?: { id: string; tripNumber: string } | null;
  settlement?: { id: string; settlementNumber: string } | null;
}

export interface PerDiemSuggestion {
  tripId: string;
  tripNumber: string;
  driver: { id: string | null; name: string };
  actualStartDate: string | null;
  actualEndDate: string | null;
  timezone: string;
  enabled: boolean;
  reason: string | null;
  entries: PerDiemEntry[];
  suggestedDays: number;
  suggestedTotal: string;
}

export interface ManualPerDiem {
  driverId: string;
  tripId?: string;
  date: string;
  baseRate: string;
  percentage: string;
  notes?: string;
}
