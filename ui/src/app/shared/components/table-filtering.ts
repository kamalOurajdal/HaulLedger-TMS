import type { FilterMetadata } from 'primeng/api';
import { statusMetadata } from '../../core/config/domain-metadata';
import { enumFilterOptions } from '../../core/config/domain-options';

export type ColumnFilterType = 'text' | 'numeric' | 'date' | 'select';
export interface ColumnFilterOption {
  label: string;
  value: string | number | boolean;
}
export interface FilterableColumn {
  field: string;
  label: string;
  type?: string;
  filter?: false | { type: ColumnFilterType; options?: ColumnFilterOption[] };
}
export interface TableColumnFilterModel {
  field: string;
  label: string;
  type: ColumnFilterType;
  enabled: boolean;
  currency?: string;
  options: ColumnFilterOption[];
}

const selectionFields = new Set([
  'status',
  'type',
  'customer',
  'vendor',
  'driver',
  'truck',
  'trailer',
  'equipment',
  'category',
  'paidByType',
  'paymentMethod',
  'serviceType',
  'state',
  'jurisdiction',
]);

export function columnFilterType(column: FilterableColumn): ColumnFilterType {
  if (column.filter) return column.filter.type;
  if (column.type === 'money' || column.type === 'number') return 'numeric';
  if (column.type === 'date' || /date$/i.test(column.field)) return 'date';
  if (column.type === 'status' || selectionFields.has(column.field)) return 'select';
  return 'text';
}

export function fieldValue(row: Record<string, any>, field: string): unknown {
  return field.split('.').reduce((value, key) => value?.[key], row);
}

export function filterValue(value: unknown, type: ColumnFilterType): unknown {
  if (value === null || value === undefined || value === '') return null;
  if (type === 'date') {
    // Calendar-only dates must stay on their authored day in every time zone.
    const date =
      value instanceof Date
        ? new Date(value)
        : typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
          ? new Date(
              Number(value.slice(0, 4)),
              Number(value.slice(5, 7)) - 1,
              Number(value.slice(8, 10)),
            )
          : new Date(String(value));
    return Number.isNaN(date.getTime()) ? null : date;
  }
  if (type === 'numeric') {
    if (typeof value !== 'number' && typeof value !== 'string') return null;
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
  }
  return type === 'text' ? String(value) : value;
}

export interface ColumnFilterCatalog {
  resource?: string;
  records?: Record<string, readonly (string | number | boolean)[]>;
}

function pageOptions(column: FilterableColumn, rows: readonly Record<string, any>[]) {
  return [...new Set(rows.map((row) => fieldValue(row, column.field)))]
    .filter(
      (value): value is string | number | boolean =>
        value !== '' && ['string', 'number', 'boolean'].includes(typeof value),
    )
    .map((value) => ({
      value,
      label:
        typeof value === 'boolean'
          ? value
            ? 'Yes'
            : 'No'
          : column.type === 'status'
            ? statusMetadata(String(value)).label
            : String(value),
    }))
    .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
}

function recordOptions(values: readonly (string | number | boolean)[] = []) {
  return [...new Set(values.filter((value) => value !== '' && value !== null && value !== undefined))]
    .map((value) => ({
      value,
      label: typeof value === 'boolean' ? (value ? 'Yes' : 'No') : String(value),
    }))
    .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
}

function mergeOptions(...lists: ColumnFilterOption[][]) {
  const seen = new Set<string>();
  return lists.flat().filter((option) => {
    const key = String(option.value);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function buildColumnFilters(
  columns: readonly FilterableColumn[],
  rows: readonly Record<string, any>[] = [],
  catalog: ColumnFilterCatalog = {},
): TableColumnFilterModel[] {
  return columns.map((column, index) => {
    const type = columnFilterType(column);
    const explicit = column.filter && column.filter.options ? column.filter.options : undefined;
    const enums = enumFilterOptions(catalog.resource ?? '', column.field);
    const records = catalog.records?.[column.field]
      ? recordOptions(catalog.records[column.field])
      : [];
    return {
      field: `__columnFilters.c${index}`,
      label: column.label,
      type,
      enabled: column.filter !== false,
      currency: column.type === 'money' ? 'USD' : undefined,
      options:
        explicit ??
        (enums?.length || records.length
          ? mergeOptions(enums ?? [], records)
          : pageOptions(column, rows)),
    };
  });
}

export function prepareTableRows<T extends Record<string, any>>(
  rows: readonly T[],
  columns: readonly FilterableColumn[],
) {
  return rows.map((row) => ({
    ...row,
    __source: row,
    __columnFilters: Object.fromEntries(
      columns.map((column, index) => [
        `c${index}`,
        filterValue(fieldValue(row, column.field), columnFilterType(column)),
      ]),
    ),
  }));
}

export function serializeColumnFilters(
  filters: Record<string, FilterMetadata | FilterMetadata[] | undefined> = {},
  columns: readonly FilterableColumn[],
) {
  return columns.flatMap((column, index) => {
    const meta = filters[`__columnFilters.c${index}`];
    return (Array.isArray(meta) ? meta : meta ? [meta] : [])
      .filter(
        (filter) =>
          filter?.value !== null &&
          filter?.value !== undefined &&
          filter?.value !== '' &&
          (!Array.isArray(filter.value) || filter.value.length > 0),
      )
      .map((filter) => ({
        field: column.field,
        matchMode: filter.matchMode || defaultMatchMode(columnFilterType(column)),
        value: serializeFilterValue(filter.value, columnFilterType(column)),
      }));
  });
}

function defaultMatchMode(type: ColumnFilterType) {
  if (type === 'select') return 'in';
  if (type === 'date') return 'dateIs';
  if (type === 'numeric') return 'equals';
  return 'contains';
}

function serializeFilterValue(value: unknown, type: ColumnFilterType): unknown {
  if (Array.isArray(value)) return value.map((item) => serializeFilterValue(item, type));
  if (type === 'date') {
    const date =
      value instanceof Date
        ? value
        : typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)
          ? new Date(`${value.slice(0, 10)}T00:00:00`)
          : new Date(String(value ?? ''));
    return Number.isNaN(date.getTime())
      ? value
      : `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }
  if (type === 'numeric') {
    const number = Number(value);
    return Number.isFinite(number) ? number : value;
  }
  return value;
}

export function activeColumnFilters(
  filters: Record<string, FilterMetadata | FilterMetadata[] | undefined> = {},
) {
  return Object.values(filters).filter((value) =>
    (Array.isArray(value) ? value : [value]).some(
      (filter) =>
        filter?.value !== null &&
        filter?.value !== undefined &&
        filter?.value !== '' &&
        (!Array.isArray(filter?.value) || filter.value.length > 0),
    ),
  ).length;
}
