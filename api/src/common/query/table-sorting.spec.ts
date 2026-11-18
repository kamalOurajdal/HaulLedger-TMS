import { describe, expect, it, vi } from 'vitest';
import {
  featureService,
  featureRecord,
  featureSort,
} from '../../../test/feature-read-fixtures.js';
import type { Actor } from '../../modules/auth/actor.js';
import { PageQuery } from '../dto/query.dto.js';
import { ApiValidationPipe } from '../dto/validation.pipe.js';
import { ListQuery } from './list-query.dto.js';

const actor = { companyId: 'company-1' } as Actor;
const query = (value: Partial<ListQuery>) =>
  Object.assign(new ListQuery(), value);
const createService = (name: string, delegates: Record<string, unknown>) => {
  const service = featureService(name, delegates);
  if ('financials' in service)
    vi.spyOn(service, 'financials').mockResolvedValue({});
  return service;
};

describe('feature sorting', () => {
  it('validates column sorting without loosening other API query validation', async () => {
    const pipe = new ApiValidationPipe();
    const result = await pipe.transform(
      {
        sortBy: 'amount',
        sortOrder: 'asc',
        page: '2',
        pageSize: '20',
        columnFilters: '[]',
      },
      { type: 'query', metatype: ListQuery },
    );
    expect(result).toMatchObject({
      sortBy: 'amount',
      sortOrder: 'asc',
      page: 2,
      pageSize: 20,
    });
    await expect(
      pipe.transform(
        { sortBy: 'amount' },
        { type: 'query', metatype: PageQuery },
      ),
    ).rejects.toThrow();
    await expect(
      pipe.transform(
        { sortOrder: 'drop table' },
        { type: 'query', metatype: ListQuery },
      ),
    ).rejects.toThrow();
    for (const column of [
      '__proto__',
      'constructor',
      'company.password',
      'vendor.password',
    ])
      expect(() => featureSort('expenses', column)).toThrow('Unsupported sort');
  });

  it('sorts numeric amounts across multiple pages, preserves filters, and breaks ties by id', async () => {
    const records = Array.from({ length: 25 }, (_, index) =>
      featureRecord('expenses', {
        id: String(index).padStart(2, '0'),
        amount: String((index % 5) * 100),
      }),
    );
    const expense = {
      findMany: vi.fn(async (args) => {
        expect(args.where).toMatchObject({
          companyId: actor.companyId,
          AND: [
            {
              OR: [
                { tripId: 'trip-1' },
                {
                  load: {
                    tripLoad_load: {
                      some: {
                        tripId: 'trip-1',
                        status: { not: 'REMOVED' },
                      },
                    },
                  },
                },
              ],
            },
          ],
        });
        expect(args.where.tripId).toBeUndefined();
        expect(args.orderBy).toEqual([{ amount: 'asc' }, { id: 'asc' }]);
        return [...records]
          .sort(
            (a, b) =>
              Number(a.amount) - Number(b.amount) || a.id.localeCompare(b.id),
          )
          .slice(args.skip, args.skip + args.take);
      }),
      count: vi.fn().mockResolvedValue(25),
    };
    const service = createService('expenses', { expense });
    const pages = await Promise.all(
      [1, 2, 3].map((page) =>
        service.list(
          actor,
          query({ page, sortBy: 'amount', sortOrder: 'asc', tripId: 'trip-1' }),
        ),
      ),
    );
    const result = pages.flatMap((page: any) => page.data);
    expect(result.map((r: any) => Number(r.amount))).toEqual(
      [...records.map((r: any) => Number(r.amount))].sort((a, b) => a - b),
    );
    expect(new Set(result.map((r: any) => r.id)).size).toBe(25);
    expect(pages[2].meta).toMatchObject({ total: 25, totalPages: 3 });
  });

  it('sorts related names in the database instead of relation objects or foreign ids', async () => {
    const expense = {
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(0),
    };
    await createService('expenses', { expense }).list(
      actor,
      query({ sortBy: 'vendor', sortOrder: 'desc' }),
    );
    expect(expense.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        orderBy: [{ vendor: { name: 'desc' } }, { id: 'asc' }],
      }),
    );
  });

  it.each([
    ['invoices', 'balance'],
    ['invoices', 'paid'],
    ['invoices', 'status'],
    ['loads', 'origin'],
    ['loads', 'destination'],
    ['loads', 'stopCount'],
    ['trips', 'margin'],
    ['trips', 'loadCount'],
    ['trips', 'report.costs'],
    ['expenses', 'adjustment'],
    ['maintenance', 'cost'],
    ['drivers', 'compliance'],
    ['vendors', 'spend'],
  ])('rejects unsupported %s sorting by %s', (resource, field) => {
    expect(() => featureSort(resource, field)).toThrow('Unsupported sort');
  });

  it('supports invoice payment pages with tenant scope and backend sorting', async () => {
    const payment = {
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(0),
    };
    await createService('payments', { payment }).list(
      actor,
      query({ invoiceId: 'invoice-1', sortBy: 'paymentDate' }),
    );
    expect(payment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          companyId: actor.companyId,
          invoiceId: 'invoice-1',
        },
        orderBy: [{ paymentDate: 'desc' }, { id: 'asc' }],
      }),
    );
  });

  it('accepts the UI columnFilters query alongside sorting', async () => {
    const expense = {
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(0),
    };
    await createService('expenses', { expense }).list(
      actor,
      query({
        sortBy: 'amount',
        columnFilters: JSON.stringify([
          { field: 'amount', matchMode: 'gte', value: 100 },
        ]),
      }),
    );
    expect(expense.findMany.mock.calls[0][0].where.AND).toContainEqual({
      amount: { gte: 100 },
    });
  });
  it('uses unified database-backed report aliases', () => {
    expect(featureSort('loads', 'revenue', 'asc').orderBy).toEqual([
      { rate: 'asc' },
      { id: 'asc' },
    ]);
    expect(featureSort('trucks', 'name').orderBy).toEqual([
      { unitNumber: 'desc' },
      { id: 'asc' },
    ]);
    expect(() => featureSort('loads', 'report.revenue')).toThrow(
      'Unsupported sort',
    );
  });
});
