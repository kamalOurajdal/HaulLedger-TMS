import { calculateTripMiles } from '../../common/domain/trip-mileage.js';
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
  driver,
  field,
  financialReportFields,
  metric,
} from '../../common/query/table-sorting.js';
import { TripStatus as FilterTripStatus } from '../../generated/prisma/enums.js';
import type { Actor } from '../auth/actor.js';
import { tripInclude } from '../trips/trips.includes.js';
import { TripStatus } from './trips.enums.js';
import { tripLifecycle, tripLifecycleInclude } from './trips.lifecycle.js';

const config: ReadConfig = {
  deleted: true,
  search: ['tripNumber'],
  fields: ['truckId', 'driverId', 'trailerId'],
  statuses: Object.values(TripStatus),
  date: 'startDate',
};
export const columns: Record<string, FilterKind> = {
  tripNumber: { kind: 'string', path: ['tripNumber'] },
  startDate: { kind: 'date', path: ['startDate'] },
  endDate: { kind: 'date', path: ['endDate'] },
  truck: { kind: 'string', path: ['truck', 'unitNumber'] },
  trailer: { kind: 'string', path: ['trailer', 'unitNumber'] },
  driver: { kind: 'driverName', nested: true },
  loadCount: { kind: 'relationCount', relation: 'tripLoad_trip' },
  status: {
    kind: 'enum',
    path: ['status'],
    values: Object.values(FilterTripStatus),
  },
};
export const tripReadOptions: ReadOptions = {
  include: { ...tripInclude, ...tripLifecycleInclude },
  lifecycle: tripLifecycle,
  map: (row) => ({ ...row, actualMiles: calculateTripMiles(row) }),
  sorts: {
    tripNumber: field('tripNumber'),
    startDate: field('startDate'),
    endDate: field('endDate'),
    truck: field('truck.unitNumber'),
    trailer: field('trailer.unitNumber'),
    driver,
    loadCount: field('tripLoad_trip._count'),
    totalMiles: metric('trip', 'totalMiles'),
    margin: metric('trip', 'margin'),
    status: field('status'),
  },
  reports: {
    ...financialReportFields('trip'),
    startDate: field('startDate'),
    endDate: field('endDate'),
    truck: field('truck.unitNumber'),
    driver,
    loads: field('tripLoad_trip._count'),
  },
};
export function tripWhere(a: Actor, q: ListQuery): RecordRow {
  const where = readWhere(a, q, config);

  if (q.scope === 'available')
    where.status = { in: [TripStatus.PLANNED, TripStatus.DISPATCHED, TripStatus.IN_PROGRESS] };
  const filters = columnFilterWhere(columns, q.filters ?? q.columnFilters);
  if (filters.length)
    where.AND = [...(Array.isArray(where.AND) ? where.AND : []), ...filters];
  return where;
}
