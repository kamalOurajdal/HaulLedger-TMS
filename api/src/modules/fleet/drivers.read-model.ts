import { driverNameSearch } from '../../common/query/driver-name.js';
import { field, recordSorts } from '../../common/query/table-sorting.js';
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
  DriverStatus as FilterDriverStatus,
  EngagementType as FilterEngagementType,
  TripStatus,
} from '../../generated/prisma/enums.js';
import type { Actor } from '../auth/actor.js';
import { activeTrip, tripAssets } from '../trips/trips.includes.js';
import { DriverStatus } from './fleet.enums.js';
import { driverReadRow } from './drivers.response.js';

const config: ReadConfig = {
  deleted: true,
  search: ['employeeNumber', 'email'],
  statuses: Object.values(DriverStatus),
};

export const columns: Record<string, FilterKind> = {
  name: { kind: 'driverName' },
  fullName: { kind: 'driverName' },
  status: {
    kind: 'enum',
    path: ['status'],
    values: Object.values(FilterDriverStatus),
  },
  engagement: {
    kind: 'enum',
    path: ['engagementType'],
    values: Object.values(FilterEngagementType),
  },
  currentTrip: { kind: 'string', path: ['trip_driver', 'some', 'tripNumber'] },
  currentTruck: {
    kind: 'string',
    path: ['trip_driver', 'some', 'truck', 'unitNumber'],
  },
};

export const driverReadOptions: ReadOptions = {
  map: driverReadRow,
  include: {
    perDiemConfig: true,
    trip_driver: { where: activeTrip, take: 1, include: tripAssets },
  },
  sorts: {
    ...recordSorts,
    firstName: field('firstName', 'lastName'),
    name: field('name'),
    status: field('status'),
    engagement: field('engagementType'),
    defaultPay: field('defaultPayRate', 'defaultPayMethod'),
  },
};

export function driverWhere(a: Actor, q: ListQuery): RecordRow {
  const where = readWhere(
    a,
    { ...q, dateFrom: undefined, dateTo: undefined },
    config,
  );

  const nameSearch = driverNameSearch(q.search);

  if (nameSearch) {
    where.OR = [
      ...(Array.isArray(where.OR) ? where.OR : []),
      nameSearch,
    ];
  }

  const conditions: RecordRow[] = [];

  if (q.scope === 'available') {
    conditions.push({
      status: DriverStatus.ACTIVE,
      trip_driver: {
        none: {
          companyId: a.companyId,
          status: TripStatus.IN_PROGRESS,
        },
      },
    });
  }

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