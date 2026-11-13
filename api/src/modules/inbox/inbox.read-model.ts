import { BadRequestException } from '@nestjs/common';
import { DocumentType } from '../../generated/prisma/enums.js';
import { recordSorts } from '../../common/query/table-sorting.js';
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
  InboxSource as FilterInboxSource,
  InboxStatus as FilterInboxStatus,
} from '../../generated/prisma/enums.js';
import type { Actor } from '../auth/actor.js';
import { InboxStatus } from './inbox.enums.js';
import { inboxLifecycleInclude } from './inbox.lifecycle.js';

const config: ReadConfig = {
  deleted: true,
  search: ['rawText'],
  statuses: Object.values(InboxStatus),
  date: 'receivedAt',
};
export const columns: Record<string, FilterKind> = {
  title: { kind: 'string', path: ['rawText'] },
  status: {
    kind: 'enum',
    path: ['status'],
    values: Object.values(FilterInboxStatus),
  },
  source: {
    kind: 'enum',
    path: ['source'],
    values: Object.values(FilterInboxSource),
  },
};
export const inboxReadOptions: ReadOptions = {
  include: inboxLifecycleInclude,
  sorts: {
    ...recordSorts,
  },
};
export const inboxTabs: Record<string, RecordRow> = {
  All: {},
  'Load Offers': { document: { is: { type: DocumentType.LOAD_OFFER } } },
  Documents: { documentId: { not: null } },
  Receipts: { document: { is: { type: DocumentType.FUEL_RECEIPT } } },
  'Needs Review': {
    status: { in: [InboxStatus.NEW, InboxStatus.NEEDS_REVIEW] },
  },
  Processed: { status: InboxStatus.PROCESSED },
};
export function inboxWhere(a: Actor, q: ListQuery): RecordRow {
  const where = readWhere(a, q, config);
  if (q.scope !== 'archived') where.archivedAt = null;
  else where.archivedAt = { not: null };

  if (q.tab) {
    if (!Object.hasOwn(inboxTabs, q.tab))
      throw new BadRequestException('Unsupported inbox tab.');
    where.AND = [inboxTabs[q.tab]];
  }
  const filters = columnFilterWhere(columns, q.filters ?? q.columnFilters);
  if (filters.length)
    where.AND = [...(Array.isArray(where.AND) ? where.AND : []), ...filters];
  return where;
}
