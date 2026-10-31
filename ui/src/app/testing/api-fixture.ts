import { of, throwError } from 'rxjs';
import { ApiRecord } from '../data-access/http/api-types';
import * as seed from './records';

/** Raw API responses for route smoke tests using real, independent feature services. */
export function apiFixture() {
  const source = seed as unknown as Record<string, ApiRecord[]>;
  const rows = (resource: string): ApiRecord[] => {
    const key = collectionKey(resource);
    return (source[key === 'tripLoadLinks' ? 'tripLoads' : key] ?? []).map((row) => ({
      ...row,
      ...(key === 'loads'
        ? {
            assignment: null,
            loadStop_load: rows('loadStops').filter((stop) => stop['loadId'] === row['id']),
          }
        : {}),
    }));
  };
  const page = (resource: string) => {
    const data = rows(resource);
    return {
      data,
      meta: { page: 1, pageSize: 25, total: data.length, totalPages: data.length ? 1 : 0 },
    };
  };
  const response = (url: string) => {
    const [resource, id] = url.split('/');
    if (url === 'dashboard')
      return { recentLoads: page('loads'), recentTrips: page('trips'), finance: {} };
    if (url.startsWith('per-diems/trips/'))
      return { enabled: false, entries: [], driver: { name: '' } };
    if (url === 'per-diems') return { ...page(''), summary: {} };
    if (['reports', 'profitability', 'companies'].includes(resource))
      return { ...page(''), lines: [], totals: {} };
    if (!id) return page(resource);
    if (id === 'stats') {
      const metrics: Record<string, string[]> = {
        loads: ['active', 'delivered', 'revenue', 'rpm'],
        trips: ['active', 'total', 'miles', 'margin'],
        trucks: ['total', 'onRoad', 'margin', 'mpg'],
        trailers: ['total', 'assigned', 'margin', 'inspectionsDue'],
        drivers: [
          'activeCount',
          'onTripCount',
          'availableCount',
          'attentionCount',
          'pendingSettlements',
        ],
        expenses: ['total', 'adjustments', 'missing'],
        invoices: ['outstanding', 'due', 'overdue', 'paid'],
        fuel: ['spend', 'gallons', 'pricePerGallon'],
        payments: ['total'],
        settlements: ['pending', 'paid', 'total'],
        maintenance: ['cost', 'due', 'total'],
      };
      return Object.fromEntries((metrics[resource] ?? []).map((key) => [key, 0]));
    }
    const data = rows(resource).find((row) => row['id'] === id);
    if (!data) throw Object.assign(new Error('Record not found'), { status: 404 });
    return { data };
  };
  return {
    get: vi.fn((url: string) => {
      try {
        return of(response(url));
      } catch (error) {
        return throwError(() => error);
      }
    }),
    post: vi.fn(() => of({})),
    patch: vi.fn(() => of({})),
    delete: vi.fn(() => of({})),
  };
}

function collectionKey(resource: string) {
  const keys: Record<string, string> = {
    fuel: 'fuels',
    'per-diems': 'perDiems',
    'expense-categories': 'expenseCategories',
    'maintenance-schedules': 'schedules',
  };
  return keys[resource] ?? resource;
}
