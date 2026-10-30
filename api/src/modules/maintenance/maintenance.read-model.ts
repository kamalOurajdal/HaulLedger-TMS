import { MaintenanceStatus } from './maintenance.enums.js';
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
import { equipment, field, text } from '../../common/query/table-sorting.js';
import type { Actor } from '../auth/actor.js';
import { expenseInclude } from '../expenses/expenses.includes.js';

const config: ReadConfig = {
  statuses: Object.values(MaintenanceStatus),
  search: ['serviceType', 'description'],
  fields: ['truckId', 'trailerId', 'vendorId'],
  deleted: true,
  date: 'serviceDate',
};
export const columns: Record<string, FilterKind> = {
  truck: { kind: 'string', path: ['truck', 'unitNumber'] },
  trailer: { kind: 'string', path: ['trailer', 'unitNumber'] },
  status: {
    kind: 'recordStatus',
    field: 'voidedAt',
    active: MaintenanceStatus.RECORDED,
    removed: MaintenanceStatus.VOID,
  },
  serviceDate: { kind: 'date', path: ['serviceDate'] },
  lastServiceDate: { kind: 'date', path: ['serviceDate'] },
  serviceType: { kind: 'string', path: ['serviceType'] },
  equipment: { kind: 'equipment' },
  vendor: { kind: 'string', path: ['vendor', 'name'] },
  odometer: { kind: 'number', path: ['odometer'] },
  cost: { kind: 'number', path: ['cost'] },
};
export const maintenanceReadOptions: ReadOptions = {
  lifecycle: operationalCostLifecycle,
  include: {
    truck: true,
    trailer: true,
    vendor: true,
    expense: { include: expenseInclude },
  },
  map: (row) => ({
    ...row,
    status: row.voidedAt ? MaintenanceStatus.VOID : MaintenanceStatus.RECORDED,
  }),
  sorts: {
    status: text((row) =>
      row.voidedAt ? MaintenanceStatus.VOID : MaintenanceStatus.RECORDED,
    ),
    serviceDate: field('serviceDate'),
    serviceType: field('serviceType'),
    equipment: text(equipment),
    vendor: field('vendor.name'),
    odometer: field('odometer'),
    cost: field('cost'),
    expense: text((r) => (r.expenseId ? 'View expense' : '')),
  },
  reports: {
    date: field('serviceDate'),
    amount: field('cost'),
    description: text(
      (r) =>
        r.description ??
        r.serviceType ??
        [r.city, r.state].filter(Boolean).join(', '),
    ),
    vendor: field('vendor.name'),
  },
};
export function maintenanceWhere(a: Actor, q: ListQuery): RecordRow {
  const where = readWhere(a, q, config);
  if (q.status) {
    delete where.status;
    where.voidedAt = q.status === MaintenanceStatus.VOID ? { not: null } : null;
  }

  const filters = columnFilterWhere(columns, q.filters ?? q.columnFilters);
  if (filters.length)
    where.AND = [...(Array.isArray(where.AND) ? where.AND : []), ...filters];
  return where;
}
