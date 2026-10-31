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
import { financialReportFields } from '../../common/query/table-sorting.js';
import { AssetStatus as FilterAssetStatus } from '../../generated/prisma/enums.js';
import type { Actor } from '../auth/actor.js';
import { activeTrip, tripAssets } from '../trips/trips.includes.js';
import { AssetStatus } from './fleet.enums.js';
import { truckLifecycle, truckLifecycleInclude } from './trucks.lifecycle.js';
import { truckReadRow } from './trucks.response.js';

const config: ReadConfig = {
  deleted: true,
  search: ['unitNumber', 'vin', 'plate'],
  statuses: Object.values(AssetStatus),
};
export const columns: Record<string, FilterKind> = {
  unitNumber: { kind: 'string', path: ['unitNumber'] },
  name: { kind: 'string', path: ['unitNumber'] },
  vin: { kind: 'string', path: ['vin'] },
  plate: { kind: 'string', path: ['plate'] },
  plateNumber: { kind: 'string', path: ['plate'] },
  status: {
    kind: 'enum',
    path: ['status'],
    values: Object.values(FilterAssetStatus),
  },
};
export const truckReadOptions: ReadOptions = {
  map: truckReadRow,
  lifecycle: truckLifecycle,
  include: {
    ...truckLifecycleInclude,
    trip_truck: { where: activeTrip, take: 1, include: tripAssets },
  },
  sorts: {},
  reports: financialReportFields('truck'),
};
export function truckWhere(a: Actor, q: ListQuery): RecordRow {
  const where = readWhere(
    a,
    { ...q, dateFrom: undefined, dateTo: undefined },
    config,
  );

  if (q.purpose === 'active')
    where.status = { not: AssetStatus.OUT_OF_SERVICE };
  if (q.purpose === 'available') {
    where.status = AssetStatus.AVAILABLE;
    where.trip_truck = { none: activeTrip };
  }
  const filters = columnFilterWhere(columns, q.filters ?? q.columnFilters);
  if (filters.length)
    where.AND = [...(Array.isArray(where.AND) ? where.AND : []), ...filters];
  return where;
}
