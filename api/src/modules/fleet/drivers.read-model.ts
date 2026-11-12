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
  field,
  financialReportFields,
  label,
  metric,
  text,
} from '../../common/query/table-sorting.js';
import {
  DriverStatus as FilterDriverStatus,
  EngagementType as FilterEngagementType,
  TripStatus,
} from '../../generated/prisma/enums.js';
import type { Actor } from '../auth/actor.js';
import { activeTrip, tripAssets } from '../trips/trips.includes.js';
import {
  driverLifecycle,
  driverLifecycleInclude,
} from './drivers.lifecycle.js';
import { DriverStatus } from './fleet.enums.js';
import { driverReadRow } from './drivers.response.js';

const config: ReadConfig = {
  deleted: true,
  search: ['firstName', 'lastName', 'employeeNumber', 'email'],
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
  lifecycle: driverLifecycle,
  include: {
    ...driverLifecycleInclude,
    perDiemConfig: true,
    trip_driver: { where: activeTrip, take: 1, include: tripAssets },
  },
  sorts: {
    firstName: field('firstName', 'lastName'),
    name: field('firstName', 'lastName'),
    status: field('status'),
    engagement: field('engagementType'),
    currentTruck: text((r) => label(r.currentTrip?.truck) || 'Available'),
    currentTrip: text((r) => r.currentTrip?.tripNumber || 'No Active Trip'),
    loadsThisMonth: metric('driver-stats', 'loads'),
    milesThisMonth: metric('driver-stats', 'miles'),
    defaultPay: field('defaultPayRate', 'defaultPayMethod'),
    compliance: {
      kind: 'text',
      compliance: true,
      value: (r, _f, warningDays) => {
        const today = Date.parse(new Date().toISOString().slice(0, 10));
        const days = [r.cdlExpiration, r.medicalCardExpiration].map((d) =>
          d ? Math.round((new Date(d).getTime() - today) / 86400000) : null,
        );
        return days.some((d) => d === null || d < 0)
          ? 'Attention Needed'
          : days.some((d) => d! <= warningDays)
            ? 'Expiring Soon'
            : 'Valid';
      },
    },
  },
  reports: financialReportFields('driver'),
};

export function driverWhere(a: Actor, q: ListQuery): RecordRow {
  const where = readWhere(
    a,
    { ...q, dateFrom: undefined, dateTo: undefined },
    config,
  );

  const conditions: RecordRow[] = [];

  if (q.purpose === 'available') {
    conditions.push({
      status: DriverStatus.ACTIVE,
      trip_driver: {
        none: {
          companyId: a.companyId,
          deletedAt: null,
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
