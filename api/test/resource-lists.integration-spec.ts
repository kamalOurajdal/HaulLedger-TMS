import { ConfigService } from '@nestjs/config';
import { beforeAll, afterAll, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../src/database/prisma.service.js';
import { ListQuery } from '../src/common/query/list-query.dto.js';
import { readPage, type ReadDelegate } from '../src/common/query/read-model.js';
import { columnFilterWhere } from '../src/common/query/column-filters.js';
import {
  expenseReadOptions,
  expenseWhere,
} from '../src/modules/expenses/expenses.read-model.js';
import { maintenanceReadOptions } from '../src/modules/maintenance/maintenance.read-model.js';
import { invoiceReadOptions } from '../src/modules/invoices/invoices.read-model.js';
import { options, columns } from './feature-read-fixtures.js';
import { fixture } from './fixtures.js';

let db: PrismaService;
let first: Awaited<ReturnType<typeof fixture>>;
let other: Awaited<ReturnType<typeof fixture>>;
const query = (value = {}) => Object.assign(new ListQuery(), value);
const delegates: Record<keyof typeof options, keyof PrismaService> = {
  loads: 'load',
  trips: 'trip',
  trucks: 'truck',
  trailers: 'trailer',
  drivers: 'driver',
  customers: 'customer',
  vendors: 'vendor',
  expenses: 'expense',
  fuel: 'fuelTransaction',
  maintenance: 'maintenanceRecord',
  'maintenance-schedules': 'maintenanceSchedule',
  invoices: 'invoice',
  payments: 'payment',
  settlements: 'driverSettlement',
  'per-diems': 'perDiemEntry',
  documents: 'document',
  inbox: 'inboxItem',
  'expense-categories': 'expenseCategory',
};
beforeAll(async () => {
  db = new PrismaService(
    new ConfigService({ DATABASE_URL: process.env.TEST_DATABASE_URL }),
  );
  await db.$connect();
  first = await fixture(db);
  other = await fixture(db);
  for (const tenant of [first, other]) {
    await db.expense.createMany({
      data: Array.from({ length: 25 }, (_, index) => ({
        companyId: tenant.actor.companyId,
        date: new Date('2026-11-01'),
        amount: String(((index % 5) + 1) * 100),
        categoryId: tenant.categories[index % 2 ? 'OTHER' : 'PARKING'],
        description: 'toll',
        paidBy: 'COMPANY' as const,
      })),
    });
  }
});
afterAll(async () => {
  await db?.$disconnect();
});

describe('PostgreSQL resource listing', () => {
  it('filters and sorts before LIMIT/OFFSET with stable page boundaries and tenant isolation', async () => {
    const filters = JSON.stringify([
      { field: 'description', matchMode: 'contains', value: 'toll' },
      { field: 'category', matchMode: 'contains', value: 'PARK' },
      { field: 'date', matchMode: 'gte', value: '2026-10-31' },
      { field: 'amount', matchMode: 'gte', value: 100 },
      { field: 'paidBy', matchMode: 'in', value: ['COMPANY'] },
    ]);
    const q = query({
      filters,
      sortBy: 'amount',
      sortOrder: 'asc',
      pageSize: 3,
    });
    const where = expenseWhere(first.actor, q);
    const expected = await db.expense.findMany({
      where,
      orderBy: [{ amount: 'asc' }, { id: 'asc' }],
      take: 100,
    });
    const spy = vi.spyOn(db.expense, 'findMany');
    const rows = [];
    for (let page = 1; page <= Math.ceil(expected.length / 3); page++) {
      const result = await readPage(
        db.expense,
        where,
        { ...q, page },
        expenseReadOptions,
      );
      expect(result.meta.total).toBe(expected.length);
      rows.push(...result.data);
    }
    expect(rows.map((row) => row.id)).toEqual(expected.map((row) => row.id));
    expect(new Set(rows.map((row) => row.id)).size).toBe(rows.length);
    expect(rows.every((row) => row.companyId === first.actor.companyId)).toBe(
      true,
    );
    for (const [args] of spy.mock.calls)
      expect(args).toMatchObject({ take: 3, where });
    spy.mockRestore();
    const descending = await readPage(
      db.expense,
      where,
      { ...q, sortOrder: 'desc' },
      expenseReadOptions,
    );
    expect(Number(descending.data[0].amount)).toBe(500);
  });

  it('orders by a related scalar in PostgreSQL', async () => {
    const q = query({ sortBy: 'category', sortOrder: 'asc', pageSize: 100 });
    const result = await readPage(
      db.expense,
      expenseWhere(first.actor, q),
      q,
      expenseReadOptions,
    );
    const names = result.data.map((row) => row.category.name);
    expect(names).toEqual([...names].sort());
  });

  it('retains calculated invoice balances and maintenance costs without computed sorting', async () => {
    const companyId = first.actor.companyId;
    const invoice = await db.invoice.create({
      data: {
        companyId,
        customerId: first.customer.id,
        invoiceNumber: 'QUERY-TEST',
        invoiceDate: new Date('2026-11-01'),
        dueDate: new Date('2026-12-01'),
        subtotal: '100',
        adjustments: '0',
        total: '100',
        status: 'PARTIALLY_PAID',
      },
    });
    await db.payment.create({
      data: {
        companyId,
        invoiceId: invoice.id,
        customerId: first.customer.id,
        paymentDate: new Date('2026-11-02'),
        amount: '25',
        method: 'ACH',
      },
    });
    const record = await db.maintenanceRecord.create({
      data: {
        companyId,
        serviceType: 'Oil',
        serviceDate: new Date('2026-11-01'),
        truckId: first.truck.id,
      },
    });
    await db.expense.create({
      data: {
        companyId,
        date: new Date('2026-11-01'),
        amount: '40',
        categoryId: first.categories.MAINTENANCE,
        maintenanceRecordId: record.id,
      },
    });
    const invoices = await readPage(
      db.invoice,
      { companyId, id: invoice.id },
      query(),
      invoiceReadOptions,
    );
    expect(String(invoices.data[0].paidAmount)).toBe('25');
    expect(String(invoices.data[0].balance)).toBe('75');
    const maintenance = await readPage(
      db.maintenanceRecord,
      { companyId, id: record.id },
      query(),
      maintenanceReadOptions,
    );
    expect(maintenance.data[0].cost).toBe('40.00');
  });

  it.each(Object.keys(options) as (keyof typeof options)[])(
    'executes every supported %s sort and filter against the actual schema',
    async (resource) => {
      const delegate = db[delegates[resource]] as unknown as ReadDelegate;
      for (const sortBy of Object.keys(options[resource].sorts)) {
        const result = await readPage(
          delegate,
          { companyId: first.actor.companyId },
          query({ sortBy, pageSize: 1 }),
          options[resource],
        );
        expect(result.data.length).toBeLessThanOrEqual(1);
      }
      for (const [field, spec] of Object.entries(columns[resource])) {
        const dateKind = ['date', 'loadPickup', 'loadDelivery'].includes(
          spec.kind,
        );
        const value =
          spec.kind === 'enum'
            ? spec.values![0]
            : spec.kind === 'number'
              ? 1
              : dateKind
                ? '2026-11-01'
                : 'probe';
        const AND = columnFilterWhere(
          columns[resource],
          JSON.stringify([{ field, matchMode: 'equals', value }]),
        );
        await delegate.findMany({
          where: { companyId: first.actor.companyId, AND },
          take: 1,
        });
      }
    },
  );
});
