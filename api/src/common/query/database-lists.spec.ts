import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import ts from 'typescript';
import { describe, expect, it, vi } from 'vitest';
import {
  options,
  columns,
  featureRecord,
  featureService,
} from '../../../test/feature-read-fixtures.js';
import { PageQuery, pageArgs } from '../dto/query.dto.js';
import { ApiValidationPipe } from '../dto/validation.pipe.js';
import { columnFilterWhere } from './column-filters.js';
import { ListQuery } from './list-query.dto.js';
import { readPage, type ReadDelegate } from './read-model.js';
import { field, recordSorts, tableSort } from './table-sorting.js';
import { expenseWhere } from '../../modules/expenses/expenses.read-model.js';
import { inboxWhere, inboxTabs } from '../../modules/inbox/inbox.read-model.js';
import type { Actor } from '../../modules/auth/actor.js';

const actor = { companyId: 'tenant-1' } as Actor;
const query = (extra = {}) => Object.assign(new ListQuery(), extra);
const modelNames: Record<keyof typeof options, string> = {
  loads: 'Load',
  trips: 'Trip',
  trucks: 'Truck',
  trailers: 'Trailer',
  drivers: 'Driver',
  customers: 'Customer',
  vendors: 'Vendor',
  expenses: 'Expense',
  fuel: 'FuelTransaction',
  maintenance: 'MaintenanceRecord',
  'maintenance-schedules': 'MaintenanceSchedule',
  invoices: 'Invoice',
  payments: 'Payment',
  settlements: 'DriverSettlement',
  'per-diems': 'PerDiemEntry',
  documents: 'Document',
  inbox: 'InboxItem',
  'expense-categories': 'ExpenseCategory',
};
const resources = Object.keys(options) as (keyof typeof options)[];

// Read the actual schema, including models that have no updatedAt/id columns.
const schemaDir = resolve('prisma/schema');
const schema = readdirSync(schemaDir)
  .filter((file) => file.endsWith('.prisma'))
  .map((file) => readFileSync(resolve(schemaDir, file), 'utf8'))
  .join('\n');
const models = Object.fromEntries(
  [...schema.matchAll(/model (\w+) \{([^}]+)\}/g)].map(([, name, body]) => [
    name,
    Object.fromEntries(
      [...body.matchAll(/^\s+(\w+)\s+(\w+)(\[\]|\?)?/gm)].map(
        ([, name, type, modifier]) => [name, { type, list: modifier === '[]' }],
      ),
    ),
  ]),
);

describe('database-only resource list contract', () => {
  it.each(resources)(
    '%s exposes only scalar or to-one sort paths supported by its model',
    (resource) => {
      expect(options[resource]).not.toHaveProperty('reports');
      for (const definition of Object.values(options[resource].sorts)) {
        expect(Object.keys(definition)).toEqual(['paths']);
        expect(definition.paths.length).toBeGreaterThan(0);
        for (const path of definition.paths) {
          let model = models[modelNames[resource]];
          const parts = path.split('.');
          parts.forEach((part, index) => {
            const column = model[part];
            expect(column, `${resource}.${path}`).toBeDefined();
            expect(
              column.list,
              `${resource}.${path} must not aggregate a to-many relation`,
            ).toBe(false);
            if (index === parts.length - 1)
              expect(models[column.type]).toBeUndefined();
            else {
              expect(models[column.type]).toBeDefined();
              model = models[column.type];
            }
          });
        }
      }
    },
  );

  it.each(resources)(
    '%s always sends bounded pagination and ordering to the database',
    async (resource) => {
      const row = featureRecord(resource, {
        id: 'page-row',
        expenses: [],
        payments: [],
        total: '100',
        status: 'DRAFT',
        dueDate: new Date(),
      });
      const db = {
        findMany: vi.fn().mockResolvedValue([row]),
        findFirst: vi.fn(),
        count: vi.fn().mockResolvedValue(25),
        aggregate: vi.fn(),
      } satisfies ReadDelegate;
      const financials = vi.fn().mockResolvedValue({});
      const where = { companyId: actor.companyId };
      const page = await readPage(db, where, query({ page: 3 }), {
        ...options[resource],
        financials,
      });
      expect(db.findMany).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          where,
          skip: 20,
          take: 10,
          orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        }),
      );
      expect(db.count).toHaveBeenCalledExactlyOnceWith({ where });
      expect(financials).toHaveBeenCalledExactlyOnceWith([row]);
      expect(page.meta).toEqual({
        page: 3,
        pageSize: 10,
        total: 25,
        totalPages: 3,
      });
    },
  );

  it.each(['asc', 'desc'] as const)(
    'supports scalar and relation %s sorting with deterministic ties',
    (direction) => {
      expect(
        tableSort({ amount: field('amount') }, 'amount', direction).orderBy,
      ).toEqual([{ amount: direction }, { id: 'asc' }]);
      expect(
        tableSort(
          { driver: field('driver.firstName', 'driver.lastName') },
          'driver',
          direction,
        ).orderBy,
      ).toEqual([
        { driver: { firstName: direction } },
        { driver: { lastName: direction } },
        { id: 'asc' },
      ]);
      expect(tableSort(recordSorts, 'id', direction).orderBy).toEqual([
        { id: direction },
      ]);
    },
  );

  it('does not implicitly allow built-in columns absent from the catalog', () => {
    for (const sortBy of [
      'createdAt',
      'updatedAt',
      'id',
      'unknown',
      'constructor',
    ])
      expect(() => tableSort({ name: field('name') }, sortBy)).toThrow(
        'Unsupported sort',
      );
    expect(tableSort(recordSorts).orderBy).toEqual([
      { createdAt: 'desc' },
      { id: 'asc' },
    ]);
  });

  it.each([
    { pageSize: 101 },
    { pageSize: 0 },
    { pageSize: -1 },
    { pageSize: 1.5 },
    { page: 0 },
    { page: Number.MAX_SAFE_INTEGER },
    { pageSize: Infinity },
  ])('rejects invalid pagination before querying: %j', async (extra) => {
    const findMany = vi.fn();
    await expect(
      readPage(
        { findMany } as unknown as ReadDelegate,
        {},
        query(extra),
        options.expenses,
      ),
    ).rejects.toThrow('Invalid pagination');
    expect(findMany).not.toHaveBeenCalled();
  });

  it('validates public pagination and search limits', async () => {
    const pipe = new ApiValidationPipe();
    for (const value of [
      { pageSize: 101 },
      { page: -1 },
      { search: 'x'.repeat(101) },
    ])
      await expect(
        pipe.transform(value, { type: 'query', metatype: ListQuery }),
      ).rejects.toThrow();
    expect(
      pageArgs(Object.assign(new PageQuery(), { pageSize: 100, page: 2 })),
    ).toEqual({ skip: 100, take: 100 });
  });

  it('combines related, date, numeric and enum predicates beneath tenant scope', () => {
    const where = expenseWhere(
      actor,
      query({
        search: 'toll',
        filters: JSON.stringify([
          { field: 'vendor', matchMode: 'contains', value: 'Acme' },
          { field: 'date', matchMode: 'gte', value: '2026-10-01' },
          { field: 'amount', matchMode: 'gte', value: 100 },
          { field: 'paidBy', matchMode: 'in', value: ['COMPANY'] },
        ]),
      }),
    );
    expect(where).toMatchObject({
      companyId: actor.companyId,
      OR: [{ description: { contains: 'toll', mode: 'insensitive' } }],
      AND: [
        { vendor: { name: { contains: 'Acme', mode: 'insensitive' } } },
        { date: { gte: expect.any(Date) } },
        { amount: { gte: 100 } },
        { paidBy: { in: ['COMPANY'] } },
      ],
    });
    for (const field of ['companyId', 'OR', '__proto__', 'margin'])
      expect(() =>
        expenseWhere(
          actor,
          query({
            filters: JSON.stringify([
              { field, matchMode: 'equals', value: 'tenant-2' },
            ]),
          }),
        ),
      ).toThrow('Unsupported filter field');
  });

  it.each([
    '{',
    '{}',
    JSON.stringify(
      Array(33).fill({ field: 'amount', matchMode: 'equals', value: 1 }),
    ),
    JSON.stringify([
      { field: 'amount', matchMode: 'equals', value: 1, OR: [] },
    ]),
    JSON.stringify([
      { field: 'amount', matchMode: 'equals', value: { gt: 0 } },
    ]),
    JSON.stringify([{ field: 'amount', matchMode: 'contains', value: 1 }]),
    JSON.stringify([{ field: 'paidBy', matchMode: 'in', value: ['FORGED'] }]),
    JSON.stringify([
      { field: 'amount', matchMode: 'in', value: Array(101).fill(1) },
    ]),
    JSON.stringify([
      { field: 'description', matchMode: 'equals', value: 'x'.repeat(16000) },
    ]),
  ])('rejects malformed or expensive filter input', (raw) => {
    expect(() => columnFilterWhere(columns.expenses, raw)).toThrow();
  });

  it.each(Object.keys(inboxTabs))(
    'filters inbox tab %s in the database',
    (tab) => {
      expect(inboxWhere(actor, query({ tab }))).toMatchObject({
        companyId: actor.companyId,
        deletedAt: null,
        archivedAt: null,
        AND: [inboxTabs[tab]],
      });
    },
  );

  it('rejects maintenance cost filtering before querying expenses or records', async () => {
    const findMany = vi.fn(),
      groupBy = vi.fn();
    const service = featureService('maintenance', {
      maintenanceRecord: { findMany },
      expense: { groupBy },
    });
    await expect(
      service.list(
        actor,
        query({
          filters: JSON.stringify([
            { field: 'cost', matchMode: 'gte', value: 100 },
          ]),
        }),
      ),
    ).rejects.toThrow('Unsupported filter field');
    expect(findMany).not.toHaveBeenCalled();
    expect(groupBy).not.toHaveBeenCalled();
  });
});

// Parse the UI catalog without importing Angular into the backend test runtime.
describe('frontend/backend catalog agreement', () => {
  const path = resolve(
    '../ui/src/app/shared/components/resource-filters/resource-filter-registry.ts',
  );
  const source = ts.createSourceFile(
    path,
    readFileSync(path, 'utf8'),
    ts.ScriptTarget.Latest,
    true,
  );
  it('every resource menu and default uses supported database sorts and filters', () => {
    let inspected = 0;
    const visit = (node: ts.Node) => {
      if (
        ts.isPropertyAssignment(node) &&
        ts.isComputedPropertyName(node.name) &&
        ts.isObjectLiteralExpression(node.initializer)
      ) {
        const enumKey = node.name.expression
          .getText(source)
          .replace('AppRessource.', '');
        const resource = (
          enumKey === 'EXPENCE_CATEGORIES'
            ? 'expense-categories'
            : enumKey.toLowerCase().replaceAll('_', '-')
        ) as keyof typeof options;
        const config = options[resource];
        expect(config, resource).toBeDefined();
        inspected++;
        for (const prop of node.initializer.properties) {
          if (!ts.isPropertyAssignment(prop)) continue;
          const name = prop.name.getText(source);
          if (
            (name === 'sorts' || name === 'filters') &&
            ts.isArrayLiteralExpression(prop.initializer)
          ) {
            for (const entry of prop.initializer.elements) {
              if (!ts.isObjectLiteralExpression(entry)) continue;
              const key = entry.properties.find(
                (p) =>
                  ts.isPropertyAssignment(p) &&
                  p.name.getText(source) ===
                    (name === 'sorts' ? 'value' : 'key'),
              ) as ts.PropertyAssignment;
              const value = (key.initializer as ts.StringLiteral).text;
              expect(
                Object.hasOwn(
                  name === 'sorts' ? config.sorts : columns[resource],
                  value,
                ),
                `${resource}.${name}.${value}`,
              ).toBe(true);
            }
          }
          if (
            name === 'defaultSort' &&
            ts.isObjectLiteralExpression(prop.initializer)
          ) {
            const key = prop.initializer.properties.find(
              (p) =>
                ts.isPropertyAssignment(p) &&
                p.name.getText(source) === 'sortBy',
            ) as ts.PropertyAssignment;
            expect(
              Object.hasOwn(
                config.sorts,
                (key.initializer as ts.StringLiteral).text,
              ),
            ).toBe(true);
          }
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
    expect(inspected).toBe(resources.length);
  });
});
