import { isOneOf } from '../../common/domain/enum-values.js';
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
import {
  date,
  field,
  label,
  text,
  type Row,
} from '../../common/query/table-sorting.js';
import { LoadStatus as FilterLoadStatus } from '../../generated/prisma/enums.js';
import type { Actor } from '../auth/actor.js';
import { InvoiceStatus } from '../invoices/invoices.enums.js';
import { loadInclude } from '../loads/loads.includes.js';
import { TripLoadStatus } from '../trips/trips.enums.js';
import {
  LoadPurpose,
  LoadStatus,
  LoadStopType,
  LoadTab,
} from './loads.enums.js';

const stops = (r: Row): Row[] =>
  [...(r.loadStop_load ?? [])].sort((a, b) => a.sequence - b.sequence);

const location = (s?: Row) => (s ? `${s.city}, ${s.state}` : '');

const assignment = (r: Row) =>
  (r.tripLoad_load ?? []).find(
    (l: Row) =>
      !isOneOf(l.status, [TripLoadStatus.REMOVED, TripLoadStatus.COMPLETED]),
  ) ??
  (r.tripLoad_load ?? []).find(
    (l: Row) => l.status === TripLoadStatus.COMPLETED,
  );

const config: ReadConfig = {
  search: ['loadNumber', 'customerLoadNumber', 'poNumber'],
  fields: ['customerId', 'tripId', 'truckId', 'driverId', 'trailerId'],
  deleted: true,
  statuses: Object.values(LoadStatus),
};

export const columns: Record<string, FilterKind> = {
  loadNumber: { kind: 'string', path: ['loadNumber'] },
  customer: { kind: 'string', path: ['customer', 'name'] },
  origin: { kind: 'loadOrigin' },
  destination: { kind: 'loadDestination' },
  pickup: { kind: 'loadPickup' },
  delivery: { kind: 'loadDelivery' },
  stopCount: { kind: 'relationCount', relation: 'loadStop_load' },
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
  sorts: {
    loadNumber: field('loadNumber'),
    customer: field('customer.name'),
    origin: text((r) => location(stops(r)[0])),
    destination: text((r) => location(stops(r).at(-1))),
    pickup: date((r) => stops(r)[0]?.appointmentStart),
    delivery: date((r) => stops(r).at(-1)?.appointmentStart),
    stopCount: field('loadStop_load._count'),
    rate: field('rate'),
    rpm: field('rpm'),
    miles: field('estimatedRouteMiles'),
    status: field('status'),
    dispatch: text((r) => {
      const trip = assignment(r)?.trip;
      return trip ? `${trip.tripNumber} · ${label(trip.truck)}` : '';
    }),
  },
  reports: {
    name: field('loadNumber'),
    revenue: field('rate'),
    miles: field('estimatedRouteMiles'),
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
  const tabs: Record<string, string[]> = {
    [LoadTab.AVAILABLE]: [LoadStatus.AVAILABLE],
    [LoadTab.DISPATCHED]: [
      LoadStatus.DISPATCHED,
      LoadStatus.PICKED_UP,
      LoadStatus.IN_TRANSIT,
    ],
    [LoadTab.DELIVERED]: [LoadStatus.DELIVERED],
    [LoadTab.UNPAID]: [LoadStatus.DELIVERED, LoadStatus.INVOICED],
    [LoadTab.PAID]: [LoadStatus.PAID],
  };
  if (q.tab && Object.hasOwn(tabs, q.tab) && tabs[q.tab]) {
    if (where.status)
      where.AND = [...(where.AND ?? []), { status: where.status }];
    where.status = { in: tabs[q.tab] };
  }
  if (q.tab === LoadTab.NEEDS_ATTENTION)
    where.AND = [
      ...(where.AND ?? []),
      { loadStop_load: { some: { appointmentStart: null } } },
    ];

  if (q.purpose === LoadPurpose.AVAILABLE) {
    where.AND = [
      ...(where.AND ?? []),
      { status: LoadStatus.AVAILABLE },
      {
        tripLoad_load: {
          none: {
            status: {
              notIn: [TripLoadStatus.REMOVED, TripLoadStatus.COMPLETED],
            },
          },
        },
      },
    ];
  }
  if (q.purpose === LoadPurpose.INVOICE_ELIGIBLE) {
    where.AND = [...(where.AND ?? []), { status: LoadStatus.DELIVERED }];
    where.invoiceLineItem_load = {
      none: {
        invoice: {
          deletedAt: null,
          status: { not: InvoiceStatus.VOID },
          ...(q.invoiceId ? { id: { not: q.invoiceId } } : {}),
        },
      },
    };
  }
  const filters = columnFilterWhere(columns, q.filters ?? q.columnFilters);
  if (filters.length)
    where.AND = [...(Array.isArray(where.AND) ? where.AND : []), ...filters];
  return where;
}
