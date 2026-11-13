import { field, recordSorts } from '../../common/query/table-sorting.js';
import { CustomerType as FilterCustomerType } from '../../generated/prisma/enums.js';
import { CustomerStatus } from './customers.enums.js';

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

const config: ReadConfig = {
  deleted: true,
  search: ['name', 'mcNumber', 'contactName', 'email'],
  statuses: Object.values(CustomerStatus),
};
export const columns: Record<string, FilterKind> = {
  name: { kind: 'string', path: ['name'] },
  type: {
    kind: 'enum',
    path: ['type'],
    values: Object.values(FilterCustomerType),
  },
  mcNumber: { kind: 'string', path: ['mcNumber'] },
  status: {
    kind: 'enum',
    path: ['status'],
    values: Object.values(CustomerStatus),
  },
};
export const customerReadOptions: ReadOptions = {
  sorts: {
    ...recordSorts,
    name: field('name'),
    type: field('type'),
    mcNumber: field('mcNumber'),
    status: field('status'),
  },
};
export function customerWhere(a: Actor, q: ListQuery): RecordRow {
  const where = readWhere(
    a,
    { ...q, dateFrom: undefined, dateTo: undefined },
    config,
  );

  if (q.scope === 'available') where.status = CustomerStatus.ACTIVE;
  const filters = columnFilterWhere(columns, q.filters ?? q.columnFilters);
  if (filters.length)
    where.AND = [...(Array.isArray(where.AND) ? where.AND : []), ...filters];
  return where;
}
