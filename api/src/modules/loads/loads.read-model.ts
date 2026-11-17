import { field, recordSorts } from '../../common/query/table-sorting.js';
import { dateRange } from '../../common/dto/query.dto.js';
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

import { LoadStatus as FilterLoadStatus } from '../../generated/prisma/enums.js';
import type { Actor } from '../auth/actor.js';
import { loadReadRow } from './loads.response.js';
import { loadInclude } from '../loads/loads.includes.js';
import { TripLoadStatus } from '../trips/trips.enums.js';
import { Loadscope, LoadStatus, LoadStopType } from './loads.enums.js';

const config: ReadConfig = {
  search: ['loadNumber', 'customerLoadNumber', 'poNumber'],
  fields: ['customerId', 'tripId', 'truckId', 'driverId', 'trailerId'],
  statuses: Object.values(LoadStatus),
};

export const columns: Record<string, FilterKind> = {
  loadNumber: { kind: 'string', path: ['loadNumber'] },
  customer: { kind: 'string', path: ['customer', 'name'] },
  origin: { kind: 'loadOrigin' },
  destination: { kind: 'loadDestination' },
  pickup: { kind: 'loadPickup' },
  delivery: { kind: 'loadDelivery' },
  rate: { kind: 'number', path: ['rate'] },
  rpm: { kind: 'number', path: ['rpm'] },
  truck: { kind: 'loadAssignment', field: 'truck' },
  driver: { kind: 'loadAssignment', field: 'driver' },
  trailer: { kind: 'loadAssignment', field: 'trailer' },
  miles: { kind: 'number', path: ['estimatedRouteMiles'] },
  status: {
    kind: 'enum',
    path: ['status'],
    values: Object.values(FilterLoadStatus),
  },
  dispatch: { kind: 'loadDispatch' },
};

export const loadReadOptions: ReadOptions = {
  include: loadInclude,
  map: loadReadRow,
  sorts: {
    ...recordSorts,
    loadNumber: field('loadNumber'),
    customer: field('customer.name'),
    rate: field('rate'),
    rpm: field('rpm'),
    miles: field('estimatedRouteMiles'),
    status: field('status'),
    name: field('loadNumber'),
    revenue: field('rate'),
  },
};

export function loadWhere(a: Actor, q: ListQuery): RecordRow {
  const where = readWhere(a, q, config);

  if (q.search)
    where.OR.push(
      { customer: { name: { contains: q.search, mode: 'insensitive' } } },
      {
        loadStop_load: {
          some: {
            OR: [
              { city: { contains: q.search, mode: 'insensitive' } },
              { state: { equals: q.search, mode: 'insensitive' } },
            ],
          },
        },
      },
    );
  if (q.dateFrom || q.dateTo) {
    delete where.createdAt;
    where.loadStop_load = {
      some: { type: LoadStopType.PICKUP, appointmentStart: dateRange(q) },
    };
  }
  delete where.tripId;
  delete where.truckId;
  delete where.driverId;
  delete where.trailerId;
  if (q.truckId || q.driverId || q.trailerId)
    where.tripLoad_load = {
      some: {
        status: { not: TripLoadStatus.REMOVED },
        trip: {
          truckId: q.truckId,
          driverId: q.driverId,
          trailerId: q.trailerId,
        },
      },
    };
  if (q.tripId)
    where.tripLoad_load = {
      some: {
        tripId: q.tripId,
        status: { not: TripLoadStatus.REMOVED },
        trip: {
          truckId: q.truckId,
          driverId: q.driverId,
          trailerId: q.trailerId,
        },
      },
    };
  const conditions: RecordRow[] = [];
  if (q.origin)
    conditions.push({
      loadStop_load: {
        some: {
          type: LoadStopType.PICKUP,
          OR: [
            { city: { contains: q.origin, mode: 'insensitive' } },
            { state: { equals: q.origin, mode: 'insensitive' } },
          ],
        },
      },
    });
  if (q.destination)
    conditions.push({
      loadStop_load: {
        some: {
          type: LoadStopType.DELIVERY,
          OR: [
            { city: { contains: q.destination, mode: 'insensitive' } },
            { state: { equals: q.destination, mode: 'insensitive' } },
          ],
        },
      },
    });
  if (conditions.length) where.AND = conditions;

  if (
    q.scope === Loadscope.AVAILABLE ||
    q.scope === Loadscope.HISTORICAL_ASSIGNABLE
  ) {
    where.AND = [
      ...(where.AND ?? []),
      {
        status: {
          in: [
            LoadStatus.DRAFT,
            LoadStatus.AVAILABLE,
            ...(q.scope === Loadscope.HISTORICAL_ASSIGNABLE
              ? [LoadStatus.DELIVERED]
              : []),
          ],
        },
      },
      {
        tripLoad_load: {
          none: {
            status: {
              not: TripLoadStatus.REMOVED,
            },
          },
        },
      },
    ];
  }
  if (q.scope === Loadscope.INVOICE_ELIGIBLE) {
    where.AND = [...(where.AND ?? []), { status: LoadStatus.DELIVERED }];
    where.invoiceLineItem_load = {
      none: {
        invoice: q.invoiceId ? { id: { not: q.invoiceId } } : {},
      },
    };
  }
  const filters = columnFilterWhere(columns, q.filters ?? q.columnFilters);
  if (filters.length)
    where.AND = [...(Array.isArray(where.AND) ? where.AND : []), ...filters];
  return where;
}
