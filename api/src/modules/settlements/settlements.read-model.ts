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

import { SettlementStatus as FilterSettlementStatus } from '../../generated/prisma/enums.js';
import type { Actor } from '../auth/actor.js';
import { loadNumber } from '../loads/loads.includes.js';
import { SettlementStatus } from './settlements.enums.js';

const config: ReadConfig = {
  search: ['settlementNumber'],
  fields: ['driverId'],
  statuses: Object.values(SettlementStatus),
  date: 'periodStart',
};
export const columns: Record<string, FilterKind> = {
  settlementNumber: { kind: 'string', path: ['settlementNumber'] },
  driver: { kind: 'driverName', nested: true },
  periodStart: { kind: 'date', path: ['periodStart'] },
  periodEnd: { kind: 'date', path: ['periodEnd'] },
  grossPay: { kind: 'number', path: ['grossPay'] },
  reimbursements: { kind: 'number', path: ['reimbursements'] },
  perDiem: { kind: 'number', path: ['perDiem'] },
  deductions: { kind: 'number', path: ['deductions'] },
  netPay: { kind: 'number', path: ['netPay'] },
  status: {
    kind: 'enum',
    path: ['status'],
    values: Object.values(FilterSettlementStatus),
  },
};
export const settlementReadOptions: ReadOptions = {
  include: {
    driver: true,
    settlementLineItem_settlement: { include: { load: loadNumber } },
  },
  sorts: {
    ...recordSorts,
    settlementNumber: field('settlementNumber'),
    driver: field('driver.firstName', 'driver.lastName'),
    period: field('periodStart', 'periodEnd'),
    periodStart: field('periodStart'),
    periodEnd: field('periodEnd'),
    grossPay: field('grossPay'),
    reimbursements: field('reimbursements'),
    perDiem: field('perDiem'),
    deductions: field('deductions'),
    netPay: field('netPay'),
    status: field('status'),
    paidDate: field('paidDate'),
  },
};
export function settlementWhere(a: Actor, q: ListQuery): RecordRow {
  const where = readWhere(a, q, config);

  const filters = columnFilterWhere(columns, q.filters ?? q.columnFilters);
  if (filters.length)
    where.AND = [...(Array.isArray(where.AND) ? where.AND : []), ...filters];
  return where;
}
