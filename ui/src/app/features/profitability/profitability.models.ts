export interface FinancialSummary {
  revenue: number;
  expenses: number;
  fuel: number;
  driverCost: number;
  costs: number;
  margin: number;
  operatingResult: number;
  totalMiles: number | null;
  revenuePerMile: number | null;
  costPerMile: number | null;
  marginPerMile: number | null;
  directTripCosts: number;
  fleetAssetCosts: number;
  businessOverheadCosts: number;
}
