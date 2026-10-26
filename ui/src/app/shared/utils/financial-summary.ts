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
    expenses: Number(
      r['expenses'] ?? Number(r['directExpenses'] ?? 0) + Number(r['allocatedExpenses'] ?? 0),
    ),
    driverCost: Number(r['driverCost'] ?? 0),
    operatingCost: Number(r['operatingCost'] ?? r['operatingAndPerDiemCost'] ?? 0),
    profit: Number(r['profit'] ?? 0),
    loadedMiles: Number(r['loadedMiles'] ?? r['attributableMiles'] ?? 0),
    deadheadMiles: Number(r['deadheadMiles'] ?? 0),
    totalMiles: Number(r['totalMiles'] ?? r['attributableMiles'] ?? 0),
    unallocatedCost: Number(r['unallocatedAmount'] ?? 0),
  };
}
