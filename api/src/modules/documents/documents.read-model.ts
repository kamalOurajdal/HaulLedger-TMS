import { loadReadRow } from '../loads/loads.response.js';
import {
  columnFilterWhere,
  type FilterKind,
} from '../../common/query/column-filters.js';
import { ListQuery } from '../../common/query/list-query.dto.js';
import {
  readWhere,
  type ReadConfig,
  type ReadOptions,
  type RecordRow,
} from '../../common/query/read-model.js';
import { field } from '../../common/query/table-sorting.js';
import {
  DocumentStatus as FilterDocumentStatus,
  DocumentType as FilterDocumentType,
} from '../../generated/prisma/enums.js';
import type { Actor } from '../auth/actor.js';
import { loadInclude } from '../loads/loads.includes.js';
import { TripLoadStatus } from '../trips/trips.enums.js';
import { tripAssets } from '../trips/trips.includes.js';
import { DocumentStatus } from './documents.enums.js';
import {
  documentLifecycle,
  documentLifecycleInclude,
} from './documents.lifecycle.js';

const config: ReadConfig = {
  deleted: true,
  search: ['fileName'],
  fields: ['loadId', 'tripId'],
  statuses: Object.values(DocumentStatus),
};
export const columns: Record<string, FilterKind> = {
  name: { kind: 'string', path: ['fileName'] },
  fileName: { kind: 'string', path: ['fileName'] },
  type: {
    kind: 'enum',
    path: ['type'],
    values: Object.values(FilterDocumentType),
  },
  date: { kind: 'date', path: ['createdAt'] },
  createdAt: { kind: 'date', path: ['createdAt'] },
  trip: { kind: 'string', path: ['trip', 'tripNumber'] },
  load: { kind: 'string', path: ['load', 'loadNumber'] },
  status: {
    kind: 'enum',
    path: ['status'],
    values: Object.values(FilterDocumentStatus),
  },
};
export const documentReadOptions: ReadOptions = {
  lifecycle: documentLifecycle,
  map: (row) => ({
    ...row,
    ...(row.load ? { load: loadReadRow(row.load) } : {}),
  }),
  include: {
    ...documentLifecycleInclude,
    load: {
      include: {
        ...loadInclude,
        _count: documentLifecycleInclude.load.select._count,
      },
    },
    trip: {
      include: {
        ...tripAssets,
        _count: documentLifecycleInclude.trip.select._count,
      },
    },
  },
  sorts: {
    fileName: field('fileName'),
    type: field('type'),
    tripId: field('tripId'),
    loadId: field('loadId'),
    status: field('status'),
  },
  reports: {},
};
export function documentWhere(a: Actor, q: ListQuery): RecordRow {
  const where = readWhere(a, q, config);

  // Documents inherit their parent through a load, trip, or expense.
  const relations: RecordRow[] = [];
  if (q.customerId)
    relations.push({ load: { customerId: q.customerId, deletedAt: null } });
  if (q.vendorId)
    relations.push({ expense: { vendorId: q.vendorId, deletedAt: null } });
  for (const field of ['truckId', 'trailerId', 'driverId'] as const) {
    if (!q[field]) continue;
    relations.push(
      { trip: { [field]: q[field] } },
      { expense: { [field]: q[field], deletedAt: null } },
      {
        load: {
          deletedAt: null,
          tripLoad_load: {
            some: {
              status: { not: TripLoadStatus.REMOVED },
              trip: { [field]: q[field] },
            },
          },
        },
      },
    );
  }
  if (relations.length) where.AND = [...(where.AND ?? []), { OR: relations }];

  const filters = columnFilterWhere(columns, q.filters ?? q.columnFilters);
  if (filters.length)
    where.AND = [...(Array.isArray(where.AND) ? where.AND : []), ...filters];
  return where;
}
