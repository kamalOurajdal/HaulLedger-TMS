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
import type { Actor } from '../auth/actor.js';
import { tripInclude } from '../trips/trips.includes.js';
import { TripStatus } from './trips.enums.js';

const config: ReadConfig = {
  search: ['tripNumber', 'startLocation', 'endLocation'],
  fields: ['truckId', 'driverId', 'trailerId'],
  statuses: Object.values(TripStatus),
  date: 'startDate',
};
export const columns: Record<string, FilterKind> = {
  tripNumber: { kind: 'string', path: ['tripNumber'] },
  truck: { kind: 'string', path: ['truck', 'unitNumber'] },
  trailer: { kind: 'string', path: ['trailer', 'unitNumber'] },
  driver: { kind: 'driverName', nested: true },
  startLocation: { kind: 'string', path: ['startLocation'] },
  endLocation: { kind: 'string', path: ['endLocation'] },
  loadCount: { kind: 'relationCount', relation: 'tripLoad_trip' },
  status: { kind: 'enum', path: ['status'] },
};
export const tripReadOptions: ReadOptions = {
  include: tripInclude,
  sorts: {
    tripNumber: field('tripNumber'),
    truck: field('truck.unitNumber'),
    trailer: field('trailer.unitNumber'),
    driver,
    startLocation: field('startLocation'),
    endLocation: field('endLocation'),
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

  if (q.origin)
    where.startLocation = { contains: q.origin, mode: 'insensitive' };
  if (q.destination)
    where.endLocation = { contains: q.destination, mode: 'insensitive' };

  if (q.purpose === 'available') where.status = TripStatus.PLANNED;
  const filters = columnFilterWhere(columns, q.filters ?? q.columnFilters);
  if (filters.length)
    where.AND = [...(Array.isArray(where.AND) ? where.AND : []), ...filters];
  return where;
}
