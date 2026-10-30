import { VendorType as FilterVendorType } from '../../generated/prisma/enums.js';
import { VendorStatus } from './vendors.enums.js';
import {
  vendorLifecycle,
  vendorLifecycleInclude,
} from './vendors.lifecycle.js';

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
import { field, metric } from '../../common/query/table-sorting.js';
import type { Actor } from '../auth/actor.js';

const config: ReadConfig = {
  deleted: true,
  search: ['name', 'email'],
  statuses: Object.values(VendorStatus),
};
export const columns: Record<string, FilterKind> = {
  name: { kind: 'string', path: ['name'] },
  type: {
    kind: 'enum',
    path: ['type'],
    values: Object.values(FilterVendorType),
  },
  phone: { kind: 'string', path: ['phone'] },
  status: {
    kind: 'enum',
    path: ['status'],
    values: Object.values(VendorStatus),
  },
};
export const vendorReadOptions: ReadOptions = {
  lifecycle: vendorLifecycle,
  include: { ...vendorLifecycleInclude },
  sorts: {
    name: field('name'),
    type: field('type'),
    phone: field('phone'),
    transactions: metric('vendor', 'transactions'),
    spend: metric('vendor', 'spend'),
    status: field('status'),
  },
  reports: {},
};
export function vendorWhere(a: Actor, q: ListQuery): RecordRow {
  const where = readWhere(a, q, config);

  if (q.purpose === 'available') where.status = VendorStatus.ACTIVE;
  const filters = columnFilterWhere(columns, q.filters ?? q.columnFilters);
  if (filters.length)
    where.AND = [...(Array.isArray(where.AND) ? where.AND : []), ...filters];
  return where;
}
