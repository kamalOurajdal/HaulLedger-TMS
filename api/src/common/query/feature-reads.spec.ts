import { describe, expect, it, vi } from 'vitest';
import {
  featureRecord,
  featureService,
} from '../../../test/feature-read-fixtures.js';
import type { Actor } from '../../modules/auth/actor.js';

const actor = { companyId: 'company-1' } as Actor;
const query = (extra = {}) =>
  ({
    page: 1,
    pageSize: 10,
    sortBy: 'createdAt',
    sortOrder: 'desc',
    ...extra,
  }) as any;
describe('feature lazy detail reads', () => {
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
      const record = featureRecord(name, { id: 'record-1' });
      const findFirst = vi.fn().mockResolvedValue(record);
      const reads = featureService(name, { [model]: { findFirst } });
      const summary = {
        [model + ':record-1']: { revenue: '500' },
        'driver-stats:record-1': { loads: 3 },
        'driver-period:record-1': { estimatedNet: '100' },
      };
      if (name !== 'loads')
        vi.spyOn(reads as any, 'financials').mockResolvedValue(summary);
      const page = vi.spyOn(reads, 'list');
      expect(await reads.detail(actor, 'record-1')).toEqual({
        data: {
          ...Object.fromEntries(
            Object.entries(record).filter(
              ([key]) =>
                (name !== 'loads' ||
                  !['tripLoad_load', 'invoiceLineItem_load'].includes(key)) &&
                (name !== 'drivers' || key !== 'trip_driver') &&
                (name !== 'trucks' || key !== 'trip_truck') &&
                (name !== 'trailers' || key !== 'trip_trailer') &&
                (name !== 'trips' || key !== '_count'),
            ),
          ),
          ...(name === 'loads' ? { assignment: null, canInvoice: false } : {}),
          ...(['drivers', 'trucks', 'trailers'].includes(name)
            ? { currentTrip: null }
            : {}),
          ...(name === 'trips'
            ? {
                actualMiles: null,
                deadheadMiles: null,
                loadedMiles: null,
                deadheadPercentage: null,
                loadCount: (record as { _count?: { tripLoad_trip?: number } })
                  ._count?.tripLoad_trip,
              }
            : {}),
          ...(name === 'loads'
            ? {}
            : {
                financials: {
                  revenue: '500',
                  ...(name === 'drivers'
                    ? { stats: { loads: 3 }, period: { estimatedNet: '100' } }
                    : {}),
                },
              }),
        },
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
    await featureService('documents', { document }).list(
      actor,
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

describe('feature filtered list statistics', () => {
  it('aggregates all matching loads even when the requested page contains only ten', async () => {
    const matching = Array.from({ length: 25 }, (_, i) =>
      featureRecord('loads', {
        id: String(i),
        status: 'DISPATCHED',
        rate: 1000,
        estimatedRouteMiles: 500,
      }),
    );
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
    const reads = featureService('loads', { load });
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
    const page = await reads.list(actor, filters);
    const stats = await reads.stats(actor, filters);
    expect(page.data).toHaveLength(10);
    expect(stats).toEqual({ active: 25, delivered: 0, revenue: 25000, rpm: 2 });
    const listWhere = load.findMany.mock.calls[0][0].where;
    expect(load.aggregate).toHaveBeenCalledWith({
      where: { AND: [listWhere, {}] },
      _sum: { rate: true, estimatedRouteMiles: true },
    });
    expect(listWhere).toMatchObject({
      companyId: actor.companyId,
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
    const reads = featureService('payments', { payment });
    const filters = query({
      customerId: 'customer-2',
      search: 'check',
      filters: JSON.stringify([
        { field: 'amount', value: 100, matchMode: 'gte' },
      ]),
    });
    await reads.list(actor, filters);
    expect(await reads.stats(actor, filters)).toEqual({
      total: 750,
    });
    expect(payment.aggregate.mock.calls[0][0].where.AND[0]).toEqual(
      payment.findMany.mock.calls[0][0].where,
    );
  });
  it('preserves fuel-specific filters for both lists and statistics', async () => {
    const fuelTransaction = {
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(0),
      aggregate: vi.fn().mockResolvedValue({ _sum: {} }),
    };
    const reads = featureService('fuel', { fuelTransaction });
    const filters = query({
      fuelType: 'DEF',
      state: 'TX',
      vendorId: 'vendor-1',
    });
    await reads.list(actor, filters);
    await reads.stats(actor, filters);
    const where = fuelTransaction.findMany.mock.calls[0][0].where;
    expect(where).toMatchObject({
      companyId: actor.companyId,
      deletedAt: null,
      fuelType: 'DEF',
      state: 'TX',
      vendorId: 'vendor-1',
    });
    expect(fuelTransaction.aggregate.mock.calls[0][0].where.AND[0]).toEqual(
      where,
    );
  });
  it('returns zero metrics for an empty filtered result', async () => {
    const load = {
      aggregate: vi
        .fn()
        .mockResolvedValue({ _sum: { rate: null, estimatedRouteMiles: null } }),
      count: vi.fn().mockResolvedValue(0),
    };
    expect(
      await featureService('loads', { load }).stats(actor, query()),
    ).toEqual({
      active: 0,
      delivered: 0,
      revenue: 0,
      rpm: 0,
    });
  });
  it('counts payments belonging to the filtered invoices', async () => {
    const invoice = {
      findMany: vi.fn().mockResolvedValue([
        {
          status: 'SENT',
          dueDate: new Date('2099-01-01'),
          total: '500',
          payments: [{ amount: '100', paymentDate: new Date() }],
        },
      ]),
    };
    expect(
      await featureService('invoices', { invoice }).stats(
        actor,
        query({ customerId: 'customer-1' }),
      ),
    ).toEqual({ outstanding: 400, due: 0, overdue: 0, paid: 100 });
    expect(invoice.findMany.mock.calls[0][0].where).toMatchObject({
      companyId: actor.companyId,
      customerId: 'customer-1',
    });
  });
  it.each([
    ['loads', 'load', ['active', 'delivered', 'revenue', 'rpm']],
    ['trips', 'trip', ['active', 'total', 'miles', 'margin']],
    ['trucks', 'truck', ['total', 'onRoad', 'margin', 'mpg']],
    ['trailers', 'trailer', ['total', 'assigned', 'margin', 'inspectionsDue']],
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
      const reads = featureService(resource, {
        [model]: delegate,
        ...(model === 'driverSettlement' ? {} : { driverSettlement: delegate }),
        expense: delegate,
        driverExpenseAdjustment: delegate,
        maintenanceSchedule: delegate,
        company: {
          findUniqueOrThrow: vi
            .fn()
            .mockResolvedValue({ complianceWarningDays: 60 }),
        },
      });
      if ('financials' in reads)
        vi.spyOn(reads as any, 'financials').mockResolvedValue({});
      const result = await reads.stats(actor, query({ search: 'no matches' }));
      expect(Object.keys(result).sort()).toEqual([...keys].sort());
      expect(
        Object.entries(result).every(([key, value]) =>
          resource === 'trucks' && key === 'mpg'
            ? value === null
            : Number(value) === 0,
        ),
      ).toBe(true);
    },
  );
});

describe('invoice-eligible load reads', () => {
  it.each([undefined, 'invoice-1'])(
    'uses the current invoice schema and preserves the editing exception (%s)',
    async (invoiceId) => {
      const load = {
        findMany: vi.fn().mockResolvedValue([]),
        count: vi.fn().mockResolvedValue(0),
      };
      await featureService('loads', { load }).list(
        actor,
        query({
          scope: 'invoice-eligible',
          customerId: 'customer-1',
          pageSize: 100,
          invoiceId,
        }),
      );
      const where = {
        companyId: actor.companyId,
        customerId: 'customer-1',
        AND: [{ status: 'DELIVERED' }],
        invoiceLineItem_load: {
          none: {
            invoice: invoiceId ? { id: { not: invoiceId } } : {},
          },
        },
      };
      expect(load.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where, take: 100 }),
      );
      expect(load.count).toHaveBeenCalledWith({ where });
    },
  );
});
