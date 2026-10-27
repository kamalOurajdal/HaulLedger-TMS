import { describe, expect, it, vi } from 'vitest';
import { WorkspaceReadService } from './workspace.module.js';
import type { PrismaService } from '../../database/prisma.service.js';
import type { ProfitabilityService } from '../profitability/profitability.service.js';
import type { Actor } from '../auth/actor.js';

const actor = { companyId: 'company-1' } as Actor;
const query = (extra = {}) =>
  ({
    page: 1,
    pageSize: 10,
    sortBy: 'createdAt',
    sortOrder: 'desc',
    ...extra,
  }) as any;
function service(
  db: Record<string, unknown>,
  trips = vi.fn().mockResolvedValue([]),
) {
  return new WorkspaceReadService(
    db as unknown as PrismaService,
    { trips } as unknown as ProfitabilityService,
  );
}

describe('workspace lazy detail reads', () => {
  it.each([
    'customers',
    'vendors',
    'drivers',
    'trucks',
    'trailers',
    'trips',
    'loads',
  ])(
    'returns only the %s parent and financial summary without calling page()',
    async (name) => {
      const model = name.slice(0, -1);
      const findFirst = vi.fn().mockResolvedValue({ id: 'record-1' });
      const reads = service({ [model]: { findFirst } });
      const summary = { 'record:record-1': { revenue: '500' } };
      vi.spyOn(reads as any, 'financials').mockResolvedValue(summary);
      const page = vi.spyOn(reads, 'page');
      expect(await reads.detail(actor, name, 'record-1')).toEqual({
        data: { id: 'record-1' },
        financials: summary,
      });
      expect(page).not.toHaveBeenCalled();
      expect(findFirst.mock.calls[0][0].where).toMatchObject({
        companyId: actor.companyId,
        id: 'record-1',
      });
    },
  );
  it('filters a document page by its parent without fetching other collections', async () => {
    const document = {
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(0),
    };
    await service({ document }).page(
      actor,
      'documents',
      query({ truckId: 'truck-1', search: 'receipt' }),
    );
    expect(document.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        take: 10,
        skip: 0,
        where: expect.objectContaining({
          companyId: actor.companyId,
          OR: [{ fileName: { contains: 'receipt', mode: 'insensitive' } }],
          AND: [
            { OR: expect.arrayContaining([{ trip: { truckId: 'truck-1' } }]) },
          ],
        }),
      }),
    );
  });
});

describe('workspace filtered list statistics', () => {
  it('aggregates all matching loads even when the requested page contains only ten', async () => {
    const matching = Array.from({ length: 25 }, (_, i) => ({
      id: String(i),
      status: 'DISPATCHED',
      rate: 1000,
      estimatedRouteMiles: 500,
    }));
    const load = {
      findMany: vi.fn(async (_args: any) => matching.slice(0, 10)),
      count: vi.fn(async ({ where }) =>
        where.AND?.[1]?.status === 'DELIVERED' ? 0 : matching.length,
      ),
      aggregate: vi.fn(async (_args: any) => ({
        _sum: {
          rate: matching.reduce((s, r) => s + r.rate, 0),
          estimatedRouteMiles: matching.reduce(
            (s, r) => s + r.estimatedRouteMiles,
            0,
          ),
        },
      })),
    };
    const reads = service({ load });
    vi.spyOn(reads as any, 'financials').mockResolvedValue({});
    const filters = query({
      tab: 'Dispatched',
      search: 'Acme',
      origin: 'TX',
      destination: 'CA',
      dateFrom: new Date('2026-10-01'),
      dateTo: new Date('2026-10-31'),
      customerId: 'customer-1',
      page: 2,
      pageSize: 10,
    });
    const page = await reads.page(actor, 'loads', filters);
    const stats = await reads.stats(actor, 'loads', filters);
    expect(page.data).toHaveLength(10);
    expect(stats).toEqual({ active: 25, delivered: 0, revenue: 25000, rpm: 2 });
    const listWhere = load.findMany.mock.calls[0][0].where;
    expect(load.aggregate).toHaveBeenCalledWith({
      where: { AND: [listWhere, {}] },
      _sum: { rate: true, estimatedRouteMiles: true },
    });
    expect(listWhere).toMatchObject({
      companyId: actor.companyId,
      deletedAt: null,
      customerId: 'customer-1',
      status: { in: ['DISPATCHED', 'PICKED_UP', 'IN_TRANSIT'] },
      loadStop_load: {
        some: {
          type: 'PICKUP',
          appointmentStart: { gte: filters.dateFrom, lte: filters.dateTo },
        },
      },
    });
    expect(load.findMany).toHaveBeenCalledTimes(1);
  });
  it('uses column filters for stats as well as pages', async () => {
    const payment = {
      aggregate: vi.fn().mockResolvedValue({ _sum: { amount: 750 } }),
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(0),
    };
    const reads = service({ payment });
    const filters = query({
      customerId: 'customer-2',
      search: 'check',
      filters: JSON.stringify([
        { field: 'amount', value: 100, matchMode: 'gte' },
      ]),
    });
    await reads.page(actor, 'payments', filters);
    expect(await reads.stats(actor, 'payments', filters)).toEqual({
      total: 750,
    });
    expect(payment.aggregate.mock.calls[0][0].where.AND[0]).toEqual(
      payment.findMany.mock.calls[0][0].where,
    );
  });
  it('returns zero metrics for an empty filtered result', async () => {
    const load = {
      aggregate: vi
        .fn()
        .mockResolvedValue({ _sum: { rate: null, estimatedRouteMiles: null } }),
      count: vi.fn().mockResolvedValue(0),
    };
    expect(await service({ load }).stats(actor, 'loads', query())).toEqual({
      active: 0,
      delivered: 0,
      revenue: 0,
      rpm: 0,
    });
  });
  it('counts payments allocated to filtered invoices without counting the rest of a split payment', async () => {
    const invoice = {
      findMany: vi.fn().mockResolvedValue([
        {
          status: 'SENT',
          dueDate: new Date('2099-01-01'),
          total: '500',
          paymentAllocation_invoice: [
            { amount: '100', payment: { paymentDate: new Date() } },
          ],
        },
      ]),
    };
    expect(
      await service({ invoice }).stats(
        actor,
        'invoices',
        query({ customerId: 'customer-1' }),
      ),
    ).toEqual({ outstanding: 400, due: 0, overdue: 0, paid: 100 });
    expect(invoice.findMany.mock.calls[0][0].where).toMatchObject({
      companyId: actor.companyId,
      customerId: 'customer-1',
      deletedAt: null,
    });
  });
  it('does not expose stats for an arbitrary model', async () => {
    await expect(service({}).stats(actor, 'company', query())).rejects.toThrow(
      'Stats are not available',
    );
  });
  it.each([
    ['loads', 'load', ['active', 'delivered', 'revenue', 'rpm']],
    ['trips', 'trip', ['active', 'total', 'miles', 'deadhead', 'profit']],
    ['trucks', 'truck', ['total', 'onRoad', 'profit', 'mpg']],
    ['trailers', 'trailer', ['total', 'assigned', 'profit', 'inspectionsDue']],
    [
      'drivers',
      'driver',
      [
        'activeCount',
        'onTripCount',
        'availableCount',
        'attentionCount',
        'pendingSettlements',
      ],
    ],
    ['expenses', 'expense', ['total', 'adjustments', 'missing']],
    ['invoices', 'invoice', ['outstanding', 'due', 'overdue', 'paid']],
    ['fuel', 'fuelTransaction', ['spend', 'gallons', 'pricePerGallon']],
    ['payments', 'payment', ['total']],
    ['settlements', 'driverSettlement', ['pending', 'paid', 'total']],
    ['maintenance', 'maintenanceRecord', ['cost', 'due', 'total']],
  ] as const)(
    'returns exactly the existing %s card metrics',
    async (resource, model, keys) => {
      const delegate = {
        findMany: vi.fn().mockResolvedValue([]),
        count: vi.fn().mockResolvedValue(0),
        aggregate: vi.fn().mockResolvedValue({ _sum: {} }),
      };
      const reads = service({
        [model]: delegate,
        ...(model === 'driverSettlement' ? {} : { driverSettlement: delegate }),
        driverExpenseAdjustment: delegate,
        maintenanceSchedule: delegate,
        company: {
          findUniqueOrThrow: vi
            .fn()
            .mockResolvedValue({ complianceWarningDays: 60 }),
        },
      });
      vi.spyOn(reads as any, 'financials').mockResolvedValue({});
      const result = await reads.stats(
        actor,
        resource,
        query({ search: 'no matches' }),
      );
      expect(Object.keys(result).sort()).toEqual([...keys].sort());
      expect(Object.values(result).every((value) => value === 0)).toBe(true);
    },
  );
});
