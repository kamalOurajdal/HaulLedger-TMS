import type { AllocationMethod } from '../expenses/expenses.models';

/** JSON company record; decimals and dates retain their API representation. */
export interface Company {
  id: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  dotNumber?: string | null;
  mcNumber?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  zip?: string | null;
  timezone: string;
  currency: string;
  onboardingStep: number;
  onboardingCompletedAt?: string | null;
  operatingCostPerMile: string;
  targetProfitPerMile: string;
  defaultAllocationMethod: AllocationMethod;
  defaultReimbursementPercent: string;
  defaultDeductionPercent: string;
  complianceWarningDays: number;
  createdAt: string;
  updatedAt: string;
}
