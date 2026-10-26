import type { AllocationMethod } from '../expenses/expenses.models';

export interface FinancialSummary {
  revenue: number;
  expenses: number;
  operatingCost: number;
  driverCost: number;
  profit: number;
  loadedMiles: number;
  deadheadMiles: number;
  totalMiles: number;
  unallocatedCost?: number;
}

export interface ProfitabilitySettings {
  defaultAllocationMethod: AllocationMethod;
  targetProfitPerMile: string;
  operatingCostPerMile: string;
}
