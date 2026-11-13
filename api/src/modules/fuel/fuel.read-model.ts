import { field, recordSorts } from '../../common/query/table-sorting.js';
import { FuelStatus } from './fuel.enums.js';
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
import { expenseInclude } from '../expenses/expenses.includes.js';
import { tripNumber } from '../trips/trips.includes.js';

const config: ReadConfig = {
  search: ['city', 'state'],
  fields: ['tripId', 'truckId', 'driverId', 'vendorId', 'fuelType', 'state'],
  deleted: true,
  date: 'date',
};
export const columns: Record<string, FilterKind> = {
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
  include: {
    truck: true,
    driver: true,
    vendor: true,
    trip: tripNumber,
    expense: { include: expenseInclude },
  },
  map: (row) => ({
    ...row,
    status: FuelStatus.RECORDED,
  }),
  sorts: {
    ...recordSorts,
    date: field('date'),
    truck: field('truck.unitNumber'),
    driver: field('driver.firstName', 'driver.lastName'),
    trip: field('trip.tripNumber'),
    location: field('city', 'state'),
    vendor: field('vendor.name'),
    gallons: field('gallons'),
    pricePerGallon: field('pricePerGallon'),
    totalAmount: field('totalAmount'),
    odometer: field('odometer'),
    amount: field('totalAmount'),
  },
};
export function fuelWhere(a: Actor, q: ListQuery): RecordRow {
  const where = readWhere(a, q, config);

  const filters = columnFilterWhere(columns, q.filters ?? q.columnFilters);
  if (filters.length)
    where.AND = [...(Array.isArray(where.AND) ? where.AND : []), ...filters];
  return where;
}
