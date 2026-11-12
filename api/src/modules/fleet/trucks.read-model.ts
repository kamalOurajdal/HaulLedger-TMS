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
import { AssetStatus as FilterAssetStatus, TripStatus } from '../../generated/prisma/enums.js';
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

  const conditions: RecordRow[] = [];

  // Existing Active Fleet behavior
  if (q.purpose === 'active') {
    conditions.push({
      status: { not: AssetStatus.OUT_OF_SERVICE },
    });
  }

  // Trucks that can be used right now
  if (q.purpose === 'available') {
    conditions.push(
      {
        status: AssetStatus.AVAILABLE,
      },
      {
        trip_truck: {
          none: {
            companyId: a.companyId,
            deletedAt: null,
            status: TripStatus.IN_PROGRESS,
          },
        },
      },
    );
  }

  // Ordinary column filters
  conditions.push(
    ...columnFilterWhere(
      columns,
      q.filters ?? q.columnFilters,
    ),
  );

  if (conditions.length) {
    where.AND = [
      ...(Array.isArray(where.AND) ? where.AND : []),
      ...conditions,
    ];
  }

  return where;
}
