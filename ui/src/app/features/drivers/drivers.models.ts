import type { RecordState } from '../../domain/models/record-state';
import type { DriverExpenseAdjustment, Expense } from '../expenses/expenses.models';
import type { FuelTransaction } from '../fuel/fuel.models';
import type { DriverPerDiemConfig, PerDiemEntry } from '../per-diems/per-diems.models';
import type { DriverSettlement } from '../settlements/settlements.models';
import type { Trip } from '../trips/trips.models';

export type DriverStatus = 'ACTIVE' | 'INACTIVE' | 'ON_LEAVE';

export type DriverPayMethod =
  'PER_MILE' | 'PERCENTAGE' | 'FLAT_RATE' | 'HOURLY' | 'SALARY' | 'CUSTOM';

export type SalaryPeriod = 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY' | 'YEARLY';

export type ExpirationStatus = 'VALID' | 'EXPIRING_SOON' | 'EXPIRED' | 'MISSING';

/** JSON record returned by the API. Decimal and date values remain strings. */
export interface Driver extends RecordState {
  financials?: Record<string, any>;
  perDiemConfig?: DriverPerDiemConfig | null;
  id: string;
  companyId: string;
  firstName: string;
  lastName: string;
  name: string;
  phone?: string | null;
  email?: string | null;
  employeeNumber?: string | null;
  engagementType: 'EMPLOYEE' | 'CONTRACTOR' | 'OWNER_OPERATOR';
  status: 'ACTIVE' | 'INACTIVE' | 'ON_LEAVE';
  hireDate?: string | null;
  notes?: string | null;
  flatRateUnit?: 'PER_LOAD' | 'PER_TRIP' | null;
  salaryPeriod?: string | null;
  customPayDescription?: string | null;
  payNotes?: string | null;
  cdlNumber?: string | null;
  cdlState?: string | null;
  cdlExpiration?: string | null;
  medicalCardExpiration?: string | null;
  defaultPayMethod: 'PER_MILE' | 'PERCENTAGE' | 'FLAT_RATE' | 'HOURLY' | 'SALARY' | 'CUSTOM';
  defaultPayRate: string;
  defaultReimbursementPercent: string;
  defaultDeductionPercent: string;
  userId?: string | null;
  createdAt: string;
  updatedAt: string;
  currentTrip?: Trip | null;
  expense_driver?: Expense[];
  driverExpenseAdjustment_driver?: DriverExpenseAdjustment[];
  fuelTransaction_driver?: FuelTransaction[];
  driverSettlement_driver?: DriverSettlement[];
  perDiemEntry_driver?: PerDiemEntry[];
}

export interface DriverDefaults {
  defaultReimbursementPercent: string;
  defaultDeductionPercent: string;
  complianceWarningDays: number;
}

/** Request body accepted by the drivers API. */
export interface CreateDriverInput {
  perDiemConfig?: DriverPerDiemConfigInput | null;
  firstName: string;
  lastName: string;
  phone?: string | null;
  email?: string | null;
  employeeNumber?: string | null;
  engagementType?: ('EMPLOYEE' | 'CONTRACTOR' | 'OWNER_OPERATOR') | null;
  status?: ('ACTIVE' | 'INACTIVE' | 'ON_LEAVE') | null;
  hireDate?: string | null;
  notes?: string | null;
  flatRateUnit?: 'PER_LOAD' | 'PER_TRIP' | null;
  salaryPeriod?: string | null;
  customPayDescription?: string | null;
  payNotes?: string | null;
  cdlNumber?: string | null;
  cdlState?: string | null;
  cdlExpiration?: string | null;
  medicalCardExpiration?: string | null;
  defaultPayMethod?:
    ('PER_MILE' | 'PERCENTAGE' | 'FLAT_RATE' | 'HOURLY' | 'SALARY' | 'CUSTOM') | null;
  defaultPayRate?: string | null;
  defaultReimbursementPercent?: string | null;
  defaultDeductionPercent?: string | null;
  userId?: string | null;
}

/** Request body accepted by the drivers API. */
export interface UpdateDriverInput {
  perDiemConfig?: DriverPerDiemConfigInput | null;
  firstName?: string | null;
  lastName?: string | null;
  phone?: string | null;
  email?: string | null;
  employeeNumber?: string | null;
  engagementType?: ('EMPLOYEE' | 'CONTRACTOR' | 'OWNER_OPERATOR') | null;
  status?: ('ACTIVE' | 'INACTIVE' | 'ON_LEAVE') | null;
  hireDate?: string | null;
  notes?: string | null;
  flatRateUnit?: 'PER_LOAD' | 'PER_TRIP' | null;
  salaryPeriod?: string | null;
  customPayDescription?: string | null;
  payNotes?: string | null;
  cdlNumber?: string | null;
  cdlState?: string | null;
  cdlExpiration?: string | null;
  medicalCardExpiration?: string | null;
  defaultPayMethod?:
    ('PER_MILE' | 'PERCENTAGE' | 'FLAT_RATE' | 'HOURLY' | 'SALARY' | 'CUSTOM') | null;
  defaultPayRate?: string | null;
  defaultReimbursementPercent?: string | null;
  defaultDeductionPercent?: string | null;
  userId?: string | null;
}

/** Request body accepted by the drivers API. */
export interface DriverPerDiemConfigInput {
  enabled: boolean;
  policyMode: 'COMPANY_DEFAULT' | 'CUSTOM';
  customDailyRate?: string | null;
  customDepartureDayPercent?: string | null;
  customFullDayPercent?: string | null;
  customReturnDayPercent?: string | null;
}
