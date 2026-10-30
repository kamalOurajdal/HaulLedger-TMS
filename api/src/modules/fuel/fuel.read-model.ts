import { FuelStatus } from './fuel.enums.js';
import { operationalCostLifecycle } from '../expenses/operational-cost.lifecycle.js';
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
import { driver, field, text } from '../../common/query/table-sorting.js';
import type { Actor } from '../auth/actor.js';
import { expenseInclude } from '../expenses/expenses.includes.js';
import { tripNumber } from '../trips/trips.includes.js';

const config: ReadConfig = {
  statuses: Object.values(FuelStatus),
  search: ['city', 'state'],
  fields: ['tripId', 'truckId', 'driverId', 'vendorId', 'fuelType', 'state'],
  deleted: true,
  date: 'date',
};
export const columns: Record<string, FilterKind> = {
  status: {
    kind: 'recordStatus',
    field: 'voidedAt',
    active: FuelStatus.RECORDED,
    removed: FuelStatus.VOID,
  },
  date: { kind: 'date', path: ['date'] },
  truck: { kind: 'string', path: ['truck', 'unitNumber'] },
  driver: { kind: 'driverName', nested: true },
  trip: { kind: 'string', path: ['trip', 'tripNumber'] },
  location: { kind: 'fuelLocation' },
  vendor: { kind: 'string', path: ['vendor', 'name'] },
  gallons: { kind: 'number', path: ['gallons'] },
  pricePerGallon: { kind: 'number', path: ['pricePerGallon'] },
  totalAmount: { kind: 'number', path: ['totalAmount'] },
  odometer: { kind: 'number', path: ['odometer'] },
};
export const fuelReadOptions: ReadOptions = {
  lifecycle: operationalCostLifecycle,
  include: {
    truck: true,
    driver: true,
    vendor: true,
    trip: tripNumber,
    expense: { include: expenseInclude },
  },
  map: (row) => ({
    ...row,
    status: row.voidedAt ? FuelStatus.VOID : FuelStatus.RECORDED,
  }),
  sorts: {
    status: text((row) =>
      row.voidedAt ? FuelStatus.VOID : FuelStatus.RECORDED,
    ),
    date: field('date'),
    truck: field('truck.unitNumber'),
    driver,
    trip: field('trip.tripNumber'),
    location: text((r) => `${r.city}, ${r.state || 'State missing'}`),
    vendor: field('vendor.name'),
    gallons: field('gallons'),
    pricePerGallon: field('pricePerGallon'),
    totalAmount: field('totalAmount'),
    odometer: field('odometer'),
  },
  reports: {
    date: field('date'),
    amount: field('totalAmount'),
    description: text(
      (r) =>
        r.description ??
        r.serviceType ??
        [r.city, r.state].filter(Boolean).join(', '),
    ),
    vendor: field('vendor.name'),
    gallons: field('gallons'),
  },
};
export function fuelWhere(a: Actor, q: ListQuery): RecordRow {
  const where = readWhere(a, q, config);
  if (q.status) {
    delete where.status;
    where.voidedAt = q.status === FuelStatus.VOID ? { not: null } : null;
  }

  const filters = columnFilterWhere(columns, q.filters ?? q.columnFilters);
  if (filters.length)
    where.AND = [...(Array.isArray(where.AND) ? where.AND : []), ...filters];
  return where;
}
