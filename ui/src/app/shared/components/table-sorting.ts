import { FilterableColumn } from './table-filtering';

export interface TableSort {
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export function tableSortField(sort: TableSort, columns: readonly FilterableColumn[]) {
  const index = columns.findIndex((column) => column.field === sort.sortBy);
  return index < 0 ? undefined : `__columnFilters.c${index}`;
}

export function tableSort(
  event: { field?: string; order?: number },
  columns: readonly FilterableColumn[],
): TableSort {
  const index = /^__columnFilters\.c(\d+)$/.exec(event.field ?? '')?.[1];
  const field = index === undefined ? event.field : columns[Number(index)]?.field;
  return field && columns.some((column) => column.field === field) && event.order
    ? { sortBy: field, sortOrder: event.order === -1 ? 'desc' : 'asc' }
    : {};
}
