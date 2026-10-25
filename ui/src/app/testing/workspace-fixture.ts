import { signal } from '@angular/core';
import * as seed from '../data-access/mock/seed';
/** Route smoke tests consume already-mapped records, like the HTTP repository. */
export function workspaceFixture() {
  const source = seed as unknown as Record<string, unknown[]>;
  const collection = (key: string) => source[key === 'tripLoadLinks' ? 'tripLoads' : key] ?? [];
  const detailId = signal('');
  const fixture = {
    resource: signal(''),
    detailId,
    loading: signal(false),
    error: signal(''),
    notFound: signal(false),
    query: signal({}),
    columnFilters: signal(''),
    selectors: signal({}),
    relatedPages: signal({}),
    meta: signal({ page: 1, pageSize: 25, total: 0, totalPages: 0 }),
    financials: signal({}),
    dashboard: signal({}),
    all: collection,
    view: (key: string) => (detailId() === 'missing' ? [] : collection(key)),
    route: vi.fn(async (resource: string, id = '') => {
      fixture.resource.set(resource);
      detailId.set(id);
      fixture.notFound.set(id === 'missing');
    }),
    options: vi.fn().mockResolvedValue([]),
    loadPage: vi.fn().mockResolvedValue(undefined),
    setColumnFilters: vi.fn().mockResolvedValue(undefined),
    refresh: vi.fn().mockResolvedValue(undefined),
    read: vi.fn().mockResolvedValue({ data: [], meta: { total: 0 }, lines: [], totals: {} }),
    command: vi.fn().mockResolvedValue({}),
  };
  return fixture;
}
