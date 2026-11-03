import { loadReadRow } from './loads.response.js';
import { loadInclude } from './loads.includes.js';
import { describe, expect, it, vi } from 'vitest';
import { featureService } from '../../../test/feature-read-fixtures.js';
import type { Actor } from '../auth/actor.js';
import { ListQuery } from '../../common/query/list-query.dto.js';
import { invoiceReadOptions } from '../invoices/invoices.read-model.js';
import { documentReadOptions } from '../documents/documents.read-model.js';

const actor = { companyId: 'company-1' } as Actor;
const link = (id: string, status: string) => ({
  id,
  status,
  loadId: 'load-1',
  tripId: `trip-${id}`,
  trip: {
    id: `trip-${id}`,
    tripNumber: `T-${id}`,
    truck: { unitNumber: 'Truck-1' },
  },
});
const active = link('active', 'DISPATCHED');
const completed = link('completed', 'COMPLETED');
const removed = link('removed', 'REMOVED');
const record = (links: object[]) => ({
  id: 'load-1',
  loadNumber: 'L-1',
  loadStop_load: [],
  tripLoad_load: links,
});

describe('load assignment response', () => {
  it.each([
    { links: [completed, active, removed], expected: active },
    {
      links: [removed, completed, link('older', 'COMPLETED')],
      expected: completed,
    },
    { links: [removed], expected: null },
    { links: [], expected: null },
  ])(
    'returns one assignment in list and detail responses: $expected',
    async ({ links, expected }) => {
      const row = record(links);
      const load = {
        findFirst: vi.fn().mockResolvedValue(row),
        findMany: vi.fn().mockResolvedValue([row]),
        count: vi.fn().mockResolvedValue(1),
      };
      const service = featureService('loads', { load });
      const detail = await service.detail(actor, 'load-1');
      for (const sortBy of ['loadNumber', 'origin']) {
        const page = await service.list(
          actor,
          Object.assign(new ListQuery(), { sortBy, sortOrder: 'asc' }),
        );
        expect(page.data[0]).toEqual(detail.data);
        expect(page.data[0]).not.toHaveProperty('tripLoad_load');
        expect(page.meta.total).toBe(1);
      }
      expect(detail.data.assignment).toEqual(expected);
      expect(row.tripLoad_load).toEqual(links);
      expect(
        load.findFirst.mock.calls[0][0].include.tripLoad_load,
      ).toMatchObject({
        where: { status: { not: 'REMOVED' } },
        orderBy: [{ dispatchedAt: 'desc' }, { id: 'desc' }],
      });
    },
  );

  it('uses the same shape for loads nested in invoices and documents', () => {
    const load = record([completed]);
    const invoice = invoiceReadOptions.map!({
      total: '100',
      status: 'DRAFT',
      invoiceLineItem_invoice: [{ id: 'line-1', load }],
    });
    const document = documentReadOptions.map!({ id: 'document-1', load });
    for (const nested of [
      invoice.invoiceLineItem_invoice[0].load,
      document.load,
    ]) {
      expect(nested.assignment).toEqual(completed);
      expect(nested).not.toHaveProperty('tripLoad_load');
    }
  });
});

describe('load invoice action eligibility', () => {
  it.each([
    ['DELIVERED', [], true],
    ['DELIVERED', [{ id: 'reserved-line' }], false],
    ['DRAFT', [], false],
    ['INVOICED', [], false],
    ['CANCELLED', [], false],
  ])(
    'checks status and effective invoice lines for %s',
    (status, lines, expected) => {
      expect(
        loadReadRow({ ...record([]), status, invoiceLineItem_load: lines })
          .canInvoice,
      ).toBe(expected);
    },
  );
  it('excludes void and deleted invoices when loading eligibility', () => {
    expect(loadInclude.invoiceLineItem_load.where).toEqual({
      invoice: { deletedAt: null, status: { not: 'VOID' } },
    });
  });
});
