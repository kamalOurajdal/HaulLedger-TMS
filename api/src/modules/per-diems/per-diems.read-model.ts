import {
  perDiemLifecycle,
  perDiemLifecycleInclude,
} from './per-diems.lifecycle.js';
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
import type { Actor } from '../auth/actor.js';
import { tripAssets } from '../trips/trips.includes.js';
import { PerDiemStatus } from './per-diems.enums.js';

const config: ReadConfig = {
  deleted: true,
  search: [],
  fields: ['driverId', 'tripId'],
  statuses: Object.values(PerDiemStatus),
  date: 'date',
};
export const columns: Record<string, FilterKind> = {
  driver: { kind: 'driverName', nested: true },
  date: { kind: 'date', path: ['date'] },
  trip: { kind: 'string', path: ['trip', 'tripNumber'] },
  amount: { kind: 'number', path: ['amount'] },
  rate: { kind: 'number', path: ['dailyRate'] },
  dailyRate: { kind: 'number', path: ['dailyRate'] },
  settlement: { kind: 'string', path: ['settlement', 'settlementNumber'] },
  status: { kind: 'enum', path: ['status'] },
};
export const perDiemReadOptions: ReadOptions = {
  lifecycle: perDiemLifecycle,
  include: {
    driver: true,
    trip: { include: tripAssets },
    ...perDiemLifecycleInclude,
  },
  sorts: {},
  reports: {},
};
export function perDiemWhere(a: Actor, q: ListQuery): RecordRow {
  const where = readWhere(a, q, config);

  const filters = columnFilterWhere(columns, q.filters ?? q.columnFilters);
  if (filters.length)
    where.AND = [...(Array.isArray(where.AND) ? where.AND : []), ...filters];
  return where;
}
