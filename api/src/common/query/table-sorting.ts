import { BadRequestException } from '@nestjs/common';
import { decimal } from '../domain/money.js';

export type Row = Record<string, any>;
export type Direction = 'asc' | 'desc';
export type Value = (row: Row, financials: Row, warningDays: number) => unknown;
export type SortDefinition =
  // Option 1: Sort directly using database column paths (e.g., ['customer', 'name'])
  | { paths: string[] }
  // Option 2: Sort using a custom calculated value
  | {
      value: Value;
      kind: 'text' | 'number' | 'date';
      financials?: boolean;
      compliance?: boolean;
    };

export const field = (...paths: string[]): SortDefinition => ({ paths });

export const text = (value: Value): SortDefinition => ({ value, kind: 'text' });

export const number = (value: Value, financials = false): SortDefinition => ({
  value,
  kind: 'number',
  financials,
});

export const date = (value: Value): SortDefinition => ({ value, kind: 'date' });
export const label = (row?: Row) =>
  row?.name ??
  row?.unitNumber ??
  row?.loadNumber ??
  row?.tripNumber ??
  [row?.firstName, row?.lastName].filter(Boolean).join(' ');

export const equipment = (r: Row) => label(r.truck ?? r.trailer);

export const metric = (prefix: string, key: string) =>
  number((r, f) => f[`${prefix}:${r.id}`]?.[key] ?? 0, true);

export const driver = field('driver.firstName', 'driver.lastName');

export function financialReportFields(
  prefix: string,
): Record<string, SortDefinition> {
  const costs = number((r, f) => {
    const summary = f[`${prefix}:${r.id}`];
    return decimal(summary?.expenses ?? 0).plus(summary?.driverCost ?? 0);
  }, true);
  return {
    name: text(label),
    revenue: metric(prefix, 'revenue'),
    margin: metric(prefix, 'margin'),
    fuel: metric(prefix, 'fuel'),
    otherDirectCosts: metric(prefix, 'otherDirectCosts'),
    driverCost: metric(prefix, 'driverCost'),
    marginPerMile: metric(prefix, 'marginPerMile'),
    loads: metric(prefix, 'loads'),
    averageRate: metric(prefix, 'averageRate'),
    outstanding: metric(prefix, 'outstanding'),
    revenuePerMile: metric(prefix, 'revenuePerMile'),
    costs,
    expenses: costs,
    miles: metric(prefix, 'totalMiles'),
  };
}

export function tableSort(
  fields: Record<string, SortDefinition>,
  reports: Record<string, SortDefinition> = {},
  sortBy = 'createdAt',
  sortOrder: Direction = 'desc',
) {
  const catalog = sortBy.startsWith('report.') ? reports : fields;
  const key = sortBy.startsWith('report.') ? sortBy.slice(7) : sortBy;
  const definition = ['createdAt', 'updatedAt', 'id'].includes(sortBy)
    ? field(sortBy)
    : Object.hasOwn(catalog, key)
      ? catalog[key]
      : undefined;
  if (!definition || !['asc', 'desc'].includes(sortOrder))
    throw new BadRequestException('Unsupported sort column or direction.');
  if ('paths' in definition) {
    return {
      orderBy: [
        ...definition.paths.map((path) =>
          path
            .split('.')
            .reduceRight<any>((value, key) => ({ [key]: value }), sortOrder),
        ),
        ...(sortBy === 'id' ? [] : [{ id: 'asc' }]),
      ],
    };
  }
  const collator = new Intl.Collator('en', {
    numeric: true,
    sensitivity: 'base',
  });
  return {
    financials: definition.financials ?? false,
    compliance: definition.compliance ?? false,
    sort: (rows: Row[], financials: Row = {}, warningDays = 60) =>
      rows
        .map((row) => ({
          row,
          value: definition.value(row, financials, warningDays),
        }))
        .sort((a, b) => {
          const emptyA = a.value == null || a.value === '',
            emptyB = b.value == null || b.value === '';
          // Missing values always come last, and IDs break ties across page boundaries.
          if (emptyA !== emptyB) return emptyA ? 1 : -1;
          const compared = emptyA
            ? 0
            : definition.kind === 'number'
              ? decimal(String(a.value)).comparedTo(decimal(String(b.value)))
              : definition.kind === 'date'
                ? new Date(a.value as string).getTime() -
                  new Date(b.value as string).getTime()
                : collator.compare(String(a.value), String(b.value));
          return (
            compared * (sortOrder === 'asc' ? 1 : -1) ||
            String(a.row.id).localeCompare(String(b.row.id))
          );
        })
        .map((entry) => entry.row),
  };
}
