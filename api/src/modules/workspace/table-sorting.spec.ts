import { describe, expect, it, vi } from 'vitest';
import { WorkspaceQuery, WorkspaceReadService } from './workspace.module.js';
import { workspaceSort } from './table-sorting.js';
import { ApiValidationPipe } from '../../common/dto/validation.pipe.js';
import { PageQuery } from '../../common/dto/query.dto.js';
import type { Actor } from '../auth/actor.js';
import type { PrismaService } from '../../database/prisma.service.js';
import type { ProfitabilityService } from '../profitability/profitability.service.js';

const actor = { companyId: 'company-1' } as Actor;
const query = (value: Partial<WorkspaceQuery>) =>
  Object.assign(new WorkspaceQuery(), value);
const createService = (delegates: Record<string, unknown>) => {
  const service = new WorkspaceReadService(
    delegates as unknown as PrismaService,
    {} as ProfitabilityService,
  );
  vi.spyOn(service as any, 'financials').mockResolvedValue({});
  return service;
};

describe('workspace sorting', () => {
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
      { type: 'query', metatype: WorkspaceQuery },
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
        { type: 'query', metatype: WorkspaceQuery },
      ),
    ).rejects.toThrow();
    for (const column of [
      '__proto__',
      'constructor',
      'company.password',
      'vendor.password',
    ])
      expect(() => workspaceSort('expenses', column)).toThrow(
        'Unsupported sort',
      );
  });

  it('sorts numeric amounts across multiple pages, preserves filters, and breaks ties by id', async () => {
    const records = Array.from({ length: 25 }, (_, index) => ({
      id: String(index).padStart(2, '0'),
      amount: String((index % 5) * 100),
    }));
    const expense = {
      findMany: vi.fn(async (args) => {
        expect(args.where).toMatchObject({
          companyId: actor.companyId,
          deletedAt: null,
          loadId: 'load-1',
        });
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
    const service = createService({ expense });
    const pages = await Promise.all(
      [1, 2, 3].map((page) =>
        service.page(
          actor,
          'expenses',
          query({ page, sortBy: 'amount', sortOrder: 'asc', loadId: 'load-1' }),
        ),
      ),
    );
    const result = pages.flatMap((page) => page.data);
    expect(result.map((r) => Number(r.amount))).toEqual(
      [...records.map((r) => Number(r.amount))].sort((a, b) => a - b),
    );
    expect(new Set(result.map((r) => r.id)).size).toBe(25);
    expect(pages[2].meta).toMatchObject({ total: 25, totalPages: 3 });
  });

  it('sorts related names in the database instead of relation objects or foreign ids', async () => {
    const expense = {
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(0),
    };
    await createService({ expense }).page(
      actor,
      'expenses',
      query({ sortBy: 'vendor', sortOrder: 'desc' }),
    );
    expect(expense.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        orderBy: [{ vendor: { name: 'desc' } }, { id: 'asc' }],
      }),
    );
  });

  it('sorts computed invoice balances before taking a page using exact decimal values', async () => {
    const invoice = {
      findMany: vi.fn().mockResolvedValue([
        {
          id: 'a',
          total: '9007199254740993.02',
          status: 'PAID',
          paymentAllocation_invoice: [{ amount: '0.01' }],
        },
        {
          id: 'b',
          total: '9007199254740993.01',
          status: 'PAID',
          paymentAllocation_invoice: [{ amount: '0.01' }],
        },
        {
          id: 'c',
          total: '2.00',
          status: 'PAID',
          paymentAllocation_invoice: [],
        },
      ]),
    };
    const result = await createService({ invoice }).page(
      actor,
      'invoices',
      query({ page: 2, pageSize: 1, sortBy: 'balance', sortOrder: 'asc' }),
    );
    expect(result.data.map((r) => r.id)).toEqual(['b']);
    expect(result.meta.total).toBe(3);
    expect(invoice.findMany.mock.calls[0][0]).not.toHaveProperty('take');
  });

  it('sorts route endpoints by stop sequence with empty routes last', () => {
    const records = [
      { id: 'z', loadStop_load: [] },
      {
        id: 'a',
        loadStop_load: [
          { sequence: 2, city: 'Austin', state: 'TX' },
          { sequence: 1, city: 'Dallas', state: 'TX' },
        ],
      },
      {
        id: 'b',
        loadStop_load: [{ sequence: 1, city: 'Boston', state: 'MA' }],
      },
    ];
    expect(
      workspaceSort('loads', 'origin', 'asc').sort!(records).map((r) => r.id),
    ).toEqual(['b', 'a', 'z']);
    expect(
      workspaceSort('loads', 'origin', 'desc').sort!(records).map((r) => r.id),
    ).toEqual(['a', 'b', 'z']);
  });

  it('supports invoice payment pages with tenant scope and backend sorting', async () => {
    const payment = {
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(0),
    };
    await createService({ payment }).page(
      actor,
      'payments',
      query({ invoiceId: 'invoice-1', sortBy: 'paymentDate' }),
    );
    expect(payment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          companyId: actor.companyId,
          deletedAt: null,
          paymentAllocation_payment: { some: { invoiceId: 'invoice-1' } },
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
    await createService({ expense }).page(
      actor,
      'expenses',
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
  it('sorts financial report rows over all matches before pagination', async () => {
    const trip = {
      findMany: vi
        .fn()
        .mockResolvedValue([
          { id: 'first' },
          { id: 'second' },
          { id: 'third' },
        ]),
    };
    const service = createService({ trip });
    vi.mocked((service as any).financials).mockImplementation(
      async (_actor: unknown, _name: unknown, rows: any[]) =>
        Object.fromEntries(
          rows.map((row) => [
            'trip:' + row.id,
            {
              revenue: 1000,
              profit: (
                { first: 100, second: 500, third: 200 } as Record<
                  string,
                  number
                >
              )[row.id],
            },
          ]),
        ),
    );
    const result = await service.page(
      actor,
      'trips',
      query({ sortBy: 'report.costs', sortOrder: 'asc', pageSize: 1, page: 2 }),
    );
    expect(result.data.map((r) => r.id)).toEqual(['third']);
    expect(result.meta.total).toBe(3);
  });
});
