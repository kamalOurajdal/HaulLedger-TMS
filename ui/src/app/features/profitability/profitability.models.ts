export interface FinancialSummary {
  revenue: number;
  expenses: number;
  fuel: number;
  driverCost: number;
  costs: number;
  margin: number;
  operatingResult: number;
  totalMiles: number | null;
  deadheadMiles?: number | null;
  loadedMiles?: number | null;
  deadheadPercentage?: number | null;
  tripsMissingDeadhead?: number;
  revenuePerMile: number | null;
  costPerMile: number | null;
  marginPerMile: number | null;
  directTripCosts: number;
  fleetAssetCosts: number;
  businessOverheadCosts: number;
}
