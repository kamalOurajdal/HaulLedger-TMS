import { of, throwError } from 'rxjs';
import { ApiRecord, collectionKey } from '../data-access/http/api-types';
import * as seed from './records';

/** Raw API responses for route smoke tests using real, independent feature services. */
export function apiFixture() {
  const source = seed as unknown as Record<string, ApiRecord[]>;
  const rows = (resource: string): ApiRecord[] => {
    const key = collectionKey(resource);
    return (source[key === 'tripLoadLinks' ? 'tripLoads' : key] ?? []).map((row) => ({
      ...row,
      ...(key === 'loads'
        ? { loadStop_load: rows('loadStops').filter((stop) => stop['loadId'] === row['id']) }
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
    const [, resource, id] = url.split('/');
    if (url === 'workspace/dashboard')
      return { recentLoads: page('loads'), recentTrips: page('trips'), finance: {} };
    if (!url.startsWith('workspace/')) return { ...page(''), lines: [], totals: {} };
    if (!id) return page(resource);
    const data = rows(resource).find((row) => row['id'] === id);
    if (!data) throw Object.assign(new Error('Record not found'), { status: 404 });
    const related = Object.fromEntries(
      [
        'loads',
        'loadStops',
        'trips',
        'tripLoadLinks',
        'tripStops',
        'tripSegments',
        'trucks',
        'trailers',
        'drivers',
        'customers',
        'vendors',
        'expenses',
        'fuel',
        'invoices',
        'invoiceLines',
        'payments',
        'settlements',
        'settlementLines',
        'documents',
      ]
        .filter((key) => key !== resource)
        .map((key) => [key, page(key)]),
    );
    return { data, related, financials: {} };
  };
  return {
    read: vi.fn(async (url: string) => response(url)),
    get: vi.fn((url: string) => {
      try {
        return of(response(url));
      } catch (error) {
        return throwError(() => error);
      }
    }),
    command: vi.fn().mockResolvedValue({}),
  };
}
