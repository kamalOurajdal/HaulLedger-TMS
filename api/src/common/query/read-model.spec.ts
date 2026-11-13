import { describe, expect, it, vi } from 'vitest';
import { ListQuery } from './list-query.dto.js';
import { readDetail, readPage, type ReadDelegate } from './read-model.js';
import { field } from './table-sorting.js';

const rows = [
  { id: 'a', name: 'Alpha' },
  { id: 'b', name: 'Bravo' },
];
const summaries = {
  'trip:a': { revenue: '100.50', margin: '20.25', totalMiles: null },
  'trip:b': { revenue: '200.50', margin: '40.25', totalMiles: '100' },
};
const delegate = () =>
  ({
    findMany: vi.fn().mockResolvedValue(rows),
    findFirst: vi.fn().mockResolvedValue(rows[0]),
    count: vi.fn().mockResolvedValue(rows.length),
    aggregate: vi.fn(),
  }) satisfies ReadDelegate;
const options = () => ({
  sorts: {
    name: field('name'),
  },
  financialKey: 'trip',
  financials: vi.fn().mockResolvedValue(summaries),
});
const query = (extra = {}) =>
  Object.assign(
    new ListQuery(),
    { page: 1, pageSize: 10, sortBy: 'name', sortOrder: 'asc' },
    extra,
  );

describe('resource financial summaries', () => {
  it('embeds only the matching summary in every database-paged item', async () => {
    const result = await readPage(delegate(), {}, query(), options());
    expect(result.data).toEqual(
      rows.map((row) => ({
        ...row,
        financials: summaries[`trip:${row.id}` as keyof typeof summaries],
      })),
    );
    expect(result).not.toHaveProperty('financials');
    expect(result.meta).toMatchObject({ total: 2, page: 1 });
    expect(rows[0]).not.toHaveProperty('financials');
  });

  it('decorates only the database page and preserves its ordering', async () => {
    const db = delegate();
    db.findMany.mockResolvedValue([rows[1]]);
    const config = options();
    const where = { companyId: 'company-1', name: { contains: 'B' } };
    const result = await readPage(
      db,
      where,
      query({ page: 2, pageSize: 1 }),
      config,
    );
    expect(db.findMany).toHaveBeenCalledExactlyOnceWith({
      where,
      skip: 1,
      take: 1,
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
    expect(db.count).toHaveBeenCalledExactlyOnceWith({ where });
    expect(config.financials).toHaveBeenCalledExactlyOnceWith([rows[1]]);
    expect(result.data).toEqual([
      { ...rows[1], financials: summaries['trip:b'] },
    ]);
    expect(result.meta).toMatchObject({ total: 2, totalPages: 2 });
  });

  it.each(['margin', 'label'])(
    'rejects computed sort %s before fetching any records',
    async (sortBy) => {
      const db = delegate();
      const config = options();
      await expect(readPage(db, {}, query({ sortBy }), config)).rejects.toThrow(
        'Unsupported sort',
      );
      expect(db.findMany).not.toHaveBeenCalled();
      expect(config.financials).not.toHaveBeenCalled();
    },
  );

  it('uses the same financial object for detail responses', async () => {
    expect(await readDetail(delegate(), {}, options())).toEqual({
      data: { ...rows[0], financials: summaries['trip:a'] },
    });
  });

  it('keeps driver statistics and current period with the matching driver', async () => {
    const result = await readDetail(
      delegate(),
      {},
      {
        ...options(),
        financialKey: 'driver',
        financials: async () => ({
          'driver:a': { revenue: '100' },
          'driver-stats:a': { loads: 3 },
          'driver-period:a': { estimatedNet: '80' },
          'driver-stats:b': { loads: 9 },
        }),
      },
    );
    expect(result.data.financials).toEqual({
      revenue: '100',
      stats: { loads: 3 },
      period: { estimatedNet: '80' },
    });
  });

  it('handles empty pages, missing summaries, and resources without financials', async () => {
    const db = delegate();
    db.findMany.mockResolvedValueOnce([]);
    expect((await readPage(db, {}, query(), options())).data).toEqual([]);
    expect(
      (await readDetail(db, {}, { ...options(), financials: async () => ({}) }))
        .data.financials,
    ).toEqual({});
    expect(await readDetail(db, {}, { sorts: {} })).toEqual({ data: rows[0] });
  });
});
