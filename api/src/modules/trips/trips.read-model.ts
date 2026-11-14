import { field, recordSorts } from '../../common/query/table-sorting.js';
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

import { TripStatus as FilterTripStatus } from '../../generated/prisma/enums.js';
import type { Actor } from '../auth/actor.js';
import { tripInclude } from '../trips/trips.includes.js';
import { TripScope, TripStatus } from './trips.enums.js';
import { driverNameSearch } from '../../common/query/driver-name.js';

const config: ReadConfig = {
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
  status: {
    kind: 'enum',
    path: ['status'],
    values: Object.values(FilterTripStatus),
  },
};
export const tripReadOptions: ReadOptions = {
  include: { ...tripInclude },
  map: (row) => {
    const { _count, ...trip } = row;
    return {
      ...trip,
      loadCount: _count?.tripLoad_trip ?? 0,
      actualMiles: calculateTripMiles(row),
    };
  },
  sorts: {
    ...recordSorts,
    tripNumber: field('tripNumber'),
    name: field('tripNumber'),
    startDate: field('startDate'),
    endDate: field('endDate'),
    truck: field('truck.unitNumber'),
    trailer: field('trailer.unitNumber'),
    driver: field('driver.name'),
    status: field('status'),
  },
};
export function tripWhere(a: Actor, q: ListQuery): RecordRow {
  const where = readWhere(a, q, config);
  const term = typeof q.search === 'string' ? q.search.trim() : '';
  if (term) {
    const driver = driverNameSearch(term);
    where.OR = [
      { tripNumber: { contains: term, mode: 'insensitive' } },
      { truck: { unitNumber: { contains: term, mode: 'insensitive' } } },
      { trailer: { unitNumber: { contains: term, mode: 'insensitive' } } },
      ...(driver ? [{ driver }] : []),
    ];
  }

  if (q.scope === TripScope.AVAILABLE)
    where.status = {
      in: [TripStatus.PLANNED, TripStatus.DISPATCHED, TripStatus.IN_PROGRESS],
    };
  const filters = columnFilterWhere(columns, q.filters ?? q.columnFilters);
  if (filters.length)
    where.AND = [...(Array.isArray(where.AND) ? where.AND : []), ...filters];
  return where;
}
