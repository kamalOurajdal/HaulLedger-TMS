import { describe, expect, it } from 'vitest';
import { featureColumnFilters as columnFilterWhere } from '../../../test/feature-read-fixtures.js';
import { parseColumnFilters } from './column-filters.js';

describe('column filters', () => {
  it('accepts canonical record fields used by the UI', () => {
    for (const [resource, field, value] of [
      ['expenses', 'paidBy', 'COMPANY'],
      ['payments', 'method', 'ACH'],
    ]) {
      expect(
        columnFilterWhere(
          resource,
          JSON.stringify([{ field, matchMode: 'equals', value }]),
        ),
      ).toEqual([{ [field]: value }]);
    }
    expect(
      columnFilterWhere(
        'documents',
        JSON.stringify([
          { field: 'createdAt', matchMode: 'dateIs', value: '2026-10-20' },
        ]),
      ),
    ).toEqual(
      columnFilterWhere(
        'documents',
        JSON.stringify([
          { field: 'date', matchMode: 'dateIs', value: '2026-10-20' },
        ]),
      ),
    );
  });
  it('parses a valid filter list', () => {
    expect(
      parseColumnFilters(
        JSON.stringify([
          { field: 'loadNumber', matchMode: 'contains', value: 'HL' },
        ]),
      ),
    ).toEqual([{ field: 'loadNumber', matchMode: 'contains', value: 'HL' }]);
  });

  it('rejects invalid JSON and unknown match modes', () => {
    expect(() => parseColumnFilters('{')).toThrow('Invalid filters JSON');
    expect(() =>
      parseColumnFilters(
        JSON.stringify([
          { field: 'loadNumber', matchMode: 'regex', value: 'x' },
        ]),
      ),
    ).toThrow('Invalid filter');
  });

  it('filters loads by number and customer', () => {
    expect(
      columnFilterWhere(
        'loads',
        JSON.stringify([
          { field: 'loadNumber', matchMode: 'contains', value: 'HL-10' },
          { field: 'customer', matchMode: 'contains', value: 'Summit' },
        ]),
      ),
    ).toEqual([
      { loadNumber: { contains: 'HL-10', mode: 'insensitive' } },
      { customer: { name: { contains: 'Summit', mode: 'insensitive' } } },
    ]);
  });

  it.each([
    ['loads', 'stopCount'],
    ['trips', 'loadCount'],
    ['maintenance', 'cost'],
    ['invoices', 'balance'],
    ['trips', 'margin'],
    ['expenses', 'adjustment'],
    ['expenses', 'status'],
    ['fuel', 'status'],
    ['maintenance', 'status'],
  ])('rejects computed %s filter %s', (resource, field) => {
    expect(() =>
      columnFilterWhere(
        resource,
        JSON.stringify([{ field, matchMode: 'equals', value: 4 }]),
      ),
    ).toThrow('Unsupported filter field');
  });

  it('filters a pickup city and a numeric rate', () => {
    expect(
      columnFilterWhere(
        'loads',
        JSON.stringify([
          { field: 'origin', matchMode: 'contains', value: 'Dallas' },
          { field: 'rate', matchMode: 'gte', value: 2000 },
        ]),
      ),
    ).toEqual([
      {
        loadStop_load: {
          some: {
            type: 'PICKUP',
            OR: [
              { city: { contains: 'Dallas', mode: 'insensitive' } },
              { state: { contains: 'Dallas', mode: 'insensitive' } },
            ],
          },
        },
      },
      { rate: { gte: 2000 } },
    ]);
  });

  it('filters a driver by full name in either order', () => {
    expect(
      columnFilterWhere(
        'drivers',
        JSON.stringify([
          { field: 'name', matchMode: 'contains', value: 'Smith John' },
        ]),
      ),
    ).toEqual([
      {
        OR: [
          { name: { contains: 'Smith John', mode: 'insensitive' } },
          { name: { contains: 'John Smith', mode: 'insensitive' } },
        ],
      },
    ]);
    expect(
      columnFilterWhere(
        'trips',
        JSON.stringify([
          { field: 'driver', matchMode: 'equals', value: 'John Smith' },
        ]),
      ),
    ).toEqual([
      {
        driver: {
          OR: [
            { name: { equals: 'John Smith', mode: 'insensitive' } },
            { name: { equals: 'Smith John', mode: 'insensitive' } },
          ],
        },
      },
    ]);
  });
});
