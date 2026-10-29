import type { ApiRecord } from '../../data-access/http/api-types';
import type { FinancialSummary } from '../../features/profitability/profitability.models';
export function financialSummary(raw: ApiRecord = {}): FinancialSummary & ApiRecord {
  const r = Object.fromEntries(
    Object.entries(raw).map(([k, v]) => [
      k,
      typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : v,
    ]),
  );
  return {
    ...r,
    revenue: Number(r['revenue'] ?? 0),
    expenses: Number(r['expenses'] ?? 0),
    fuel: Number(r['fuel'] ?? 0),
    driverCost: Number(r['driverCost'] ?? 0),
    costs: Number(r['costs'] ?? Number(r['expenses'] ?? 0) + Number(r['driverCost'] ?? 0)),
    margin: Number(r['margin'] ?? 0),
    operatingResult: Number(r['operatingResult'] ?? 0),
    totalMiles: r['totalMiles'] == null ? null : Number(r['totalMiles']),
    revenuePerMile: r['revenuePerMile'] == null ? null : Number(r['revenuePerMile']),
    costPerMile: r['costPerMile'] == null ? null : Number(r['costPerMile']),
    marginPerMile: r['marginPerMile'] == null ? null : Number(r['marginPerMile']),
    directTripCosts: Number(r['directTripCosts'] ?? 0),
    fleetAssetCosts: Number(r['fleetAssetCosts'] ?? 0),
    businessOverheadCosts: Number(r['businessOverheadCosts'] ?? 0),
  };
}
