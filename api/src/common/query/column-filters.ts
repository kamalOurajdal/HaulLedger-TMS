import { BadRequestException } from '@nestjs/common';
import { LoadStopType } from '../../modules/loads/loads.enums.js';
import { TripLoadStatus } from '../../modules/trips/trips.enums.js';
import { driverNameSearch } from './driver-name.js';
export type ColumnFilterInput = {
  field: string;
  matchMode: string;
  value: unknown;
};

export type FilterKind =
  | { kind: 'string'; path: string[] }
  | { kind: 'number'; path: string[] }
  | { kind: 'date'; path: string[] }
  | { kind: 'enum'; path: string[]; values?: readonly string[] }
  | { kind: 'driverName'; nested?: boolean }
  | { kind: 'loadOrigin' }
  | { kind: 'loadDestination' }
  | { kind: 'loadPickup' }
  | { kind: 'loadDelivery' }
  | { kind: 'loadDispatch' }
  | { kind: 'loadAssignment'; field: 'truck' | 'driver' | 'trailer' }
  | { kind: 'fuelLocation' }
  | { kind: 'equipment' };

const modes = new Set([
  'startsWith',
  'contains',
  'notContains',
  'endsWith',
  'equals',
  'notEquals',
  'lt',
  'lte',
  'gt',
  'gte',
  'dateIs',
  'dateIsNot',
  'dateBefore',
  'dateAfter',
  'in',
]);

function nest(path: string[], value: unknown): Record<string, unknown> {
  return path.reduceRight<unknown>(
    (child, key) => ({ [key]: child }),
    value,
  ) as Record<string, unknown>;
}

function text(mode: string, value: string) {
  const v = value.trim();
  if (!v) return;
  if (mode === 'startsWith') return { startsWith: v, mode: 'insensitive' };
  if (mode === 'endsWith') return { endsWith: v, mode: 'insensitive' };
  if (mode === 'equals') return { equals: v, mode: 'insensitive' };
  if (mode === 'notEquals') return { not: { equals: v, mode: 'insensitive' } };
  if (mode === 'notContains')
    return { not: { contains: v, mode: 'insensitive' } };
  return { contains: v, mode: 'insensitive' };
}

function texts(mode: string, value: unknown) {
  if (mode === 'in' && Array.isArray(value)) {
    const values = value.map((item) => String(item).trim()).filter(Boolean);
    return values.length ? { in: values } : undefined;
  }
  if (typeof value === 'string' || typeof value === 'number')
    return text(mode, String(value));
}

function numberValue(value: unknown) {
  if (typeof value !== 'number' && typeof value !== 'string') return;
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}

function numeric(mode: string, value: unknown) {
  if (mode === 'in' && Array.isArray(value)) {
    const values = value
      .map(numberValue)
      .filter((item): item is number => item !== undefined);
    return values.length ? { in: values } : undefined;
  }
  const number = numberValue(value);
  if (number === undefined) return;
  if (mode === 'lt') return { lt: number };
  if (mode === 'lte') return { lte: number };
  if (mode === 'gt') return { gt: number };
  if (mode === 'gte') return { gte: number };
  if (mode === 'notEquals') return { not: number };
  return number;
}

function dayRange(value: unknown) {
  const raw =
    value instanceof Date
      ? value
      : typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)
        ? new Date(`${value.slice(0, 10)}T00:00:00`)
        : new Date(String(value ?? ''));
  if (Number.isNaN(raw.getTime())) return;
  const start = new Date(raw.getFullYear(), raw.getMonth(), raw.getDate());
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  return { start, end };
}

function dated(mode: string, value: unknown) {
  const range = dayRange(value);
  if (!range) return;
  if (mode === 'gte') return { gte: range.start };
  if (mode === 'lte') return { lt: range.end };
  if (mode === 'dateBefore' || mode === 'lt') return { lt: range.start };
  if (mode === 'dateAfter' || mode === 'gt') return { gte: range.end };
  if (mode === 'dateIsNot' || mode === 'notEquals')
    return { not: { gte: range.start, lt: range.end } };
  return { gte: range.start, lt: range.end };
}

function enums(mode: string, value: unknown) {
  if (mode === 'in' && Array.isArray(value)) {
    const values = value.map((item) => String(item)).filter(Boolean);
    return values.length ? { in: values } : undefined;
  }
  if (value === null || value === undefined || value === '') return;
  const text = String(value);
  if (mode === 'notEquals') return { not: text };
  return text;
}

function stopLocation(
  type: 'PICKUP' | 'DELIVERY',
  mode: string,
  value: unknown,
) {
  const filter = texts(mode, value);
  if (!filter) return;
  return {
    loadStop_load: {
      some: {
        type,
        OR: [{ city: filter }, { state: filter }],
      },
    },
  };
}

function stopDate(type: 'PICKUP' | 'DELIVERY', mode: string, value: unknown) {
  const filter = dated(mode, value);
  if (!filter) return;
  return { loadStop_load: { some: { type, appointmentStart: filter } } };
}

type Where = Record<string, unknown>;

function nameParts(value: unknown): string[] {
  if (typeof value !== 'string' && typeof value !== 'number') {
    return [];
  }

  return String(value)
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

function equalsName(value: unknown): Where | undefined {
  const parts = nameParts(value);
  if (!parts.length) return undefined;

  const ci = (value: string) => ({
    equals: value,
    mode: 'insensitive' as const,
  });

  const fullName = parts.join(' ');

  const clauses: Where[] = [
    { name: ci(fullName) },
  ];

  if (parts.length === 1) {
    clauses.push(
      { firstName: ci(parts[0]) },
      { lastName: ci(parts[0]) },
    );
  }

  if (parts.length === 2) {
    const [first, last] = parts;

    clauses.push(
      { name: ci(`${last} ${first}`) },
      {
        AND: [
          { firstName: ci(first) },
          { lastName: ci(last) },
        ],
      },
      {
        AND: [
          { firstName: ci(last) },
          { lastName: ci(first) },
        ],
      },
    );
  }

  return { OR: clauses };
}

export function driverNameFilter(
  mode: string,
  value: unknown,
): Where | undefined {

  if (mode === 'in' && Array.isArray(value)) {
    const clauses = value
      .map(equalsName)
      .filter((item): item is Where => !!item);

    return clauses.length ? { OR: clauses } : undefined;
  }

  if (mode === 'contains' || mode === 'notContains') {
    const match = driverNameSearch(value);

    if (!match) return undefined;

    return mode === 'notContains'
      ? { NOT: match }
      : match;
  }

  if (mode === 'equals' || mode === 'notEquals') {
    const match = equalsName(value);

    if (!match) return undefined;

    return mode === 'notEquals'
      ? { NOT: match }
      : match;
  }

  return undefined;
}

function loadDispatch(mode: string, value: unknown) {
  const values =
    mode === 'in' && Array.isArray(value)
      ? value.map(String)
      : [String(value ?? '')];
  const undispatched = values.some(
    (item) => /not dispatched/i.test(item) || item === '—',
  );
  const numbers = values.filter(
    (item) => item && !/not dispatched/i.test(item) && item !== '—',
  );
  const clauses: Record<string, unknown>[] = [];
  if (undispatched)
    clauses.push({
      tripLoad_load: { none: { status: { not: TripLoadStatus.REMOVED } } },
    });
  if (numbers.length) {
    const trip = texts(
      mode === 'in' ? 'in' : mode,
      mode === 'in' ? numbers : numbers[0],
    );
    if (trip)
      clauses.push({
        tripLoad_load: {
          some: {
            status: { not: TripLoadStatus.REMOVED },
            trip: { tripNumber: trip },
          },
        },
      });
  }
  if (!clauses.length) return;
  return clauses.length === 1 ? clauses[0] : { OR: clauses };
}

function clause(
  fields: Record<string, FilterKind>,
  filter: ColumnFilterInput,
): Record<string, unknown> | undefined {
  const spec = Object.hasOwn(fields, filter.field)
    ? fields[filter.field]
    : undefined;
  if (!spec) throw new BadRequestException('Unsupported filter field.');
  validateValue(spec, filter);
  if (spec.kind === 'string') {
    const value = texts(filter.matchMode, filter.value);
    return value ? nest(spec.path, value) : undefined;
  }
  if (spec.kind === 'number') {
    const value = numeric(filter.matchMode, filter.value);
    return value !== undefined ? nest(spec.path, value) : undefined;
  }
  if (spec.kind === 'date') {
    const value = dated(filter.matchMode, filter.value);
    return value ? nest(spec.path, value) : undefined;
  }
  if (spec.kind === 'enum') {
    const value = enums(filter.matchMode, filter.value);
    return value !== undefined ? nest(spec.path, value) : undefined;
  }
  if (spec.kind === 'driverName') {
    if (spec.nested) {
      const value = driverNameFilter(filter.matchMode, filter.value);
      return value ? { driver: value } : undefined;
    }
    return driverNameFilter(filter.matchMode, filter.value);
  }
  if (spec.kind === 'loadOrigin')
    return stopLocation(LoadStopType.PICKUP, filter.matchMode, filter.value);
  if (spec.kind === 'loadDestination')
    return stopLocation(LoadStopType.DELIVERY, filter.matchMode, filter.value);
  if (spec.kind === 'loadPickup')
    return stopDate(LoadStopType.PICKUP, filter.matchMode, filter.value);
  if (spec.kind === 'loadDelivery')
    return stopDate(LoadStopType.DELIVERY, filter.matchMode, filter.value);
  if (spec.kind === 'loadAssignment') {
    const value =
      spec.field === 'driver'
        ? driverNameFilter(filter.matchMode, filter.value)
        : { unitNumber: texts(filter.matchMode, filter.value) };
    return {
      tripLoad_load: {
        some: {
          status: { not: TripLoadStatus.REMOVED },
          trip: { [spec.field]: value },
        },
      },
    };
  }
  if (spec.kind === 'loadDispatch')
    return loadDispatch(filter.matchMode, filter.value);
  if (spec.kind === 'equipment') {
    const value = texts(filter.matchMode, filter.value);
    return value
      ? {
          OR: [
            { truck: { unitNumber: value } },
            { trailer: { unitNumber: value } },
          ],
        }
      : undefined;
  }
  if (spec.kind === 'fuelLocation') {
    const value = texts(filter.matchMode, filter.value);
    return value ? { OR: [{ city: value }, { state: value }] } : undefined;
  }
}

function validateValue(spec: FilterKind, filter: ColumnFilterInput) {
  const numericKind = spec.kind === 'number';
  const dateKind = ['date', 'loadPickup', 'loadDelivery'].includes(spec.kind);
  const enumKind = spec.kind === 'enum';
  const allowed = numericKind
    ? ['equals', 'notEquals', 'gt', 'gte', 'lt', 'lte', 'in']
    : dateKind
      ? [
          'dateIs',
          'dateIsNot',
          'dateBefore',
          'dateAfter',
          'equals',
          'notEquals',
          'gt',
          'gte',
          'lt',
          'lte',
        ]
      : enumKind
        ? ['equals', 'notEquals', 'in']
        : [
            'startsWith',
            'contains',
            'notContains',
            'endsWith',
            'equals',
            'notEquals',
            'in',
          ];
  const values =
    filter.matchMode === 'in' && Array.isArray(filter.value)
      ? filter.value
      : [filter.value];
  if (
    !allowed.includes(filter.matchMode) ||
    !values.length ||
    values.length > 100 ||
    (filter.matchMode === 'in' && !Array.isArray(filter.value))
  )
    throw new BadRequestException('Unsupported filter operator or values.');
  for (const value of values) {
    const valid = numericKind
      ? (typeof value === 'number' || typeof value === 'string') &&
        String(value).trim() !== '' &&
        Number.isFinite(Number(value))
      : dateKind
        ? typeof value === 'string' &&
          /^\d{4}-\d{2}-\d{2}$/.test(value) &&
          !Number.isNaN(Date.parse(value)) &&
          new Date(value).toISOString().slice(0, 10) === value
        : typeof value === 'string' &&
          value.trim().length > 0 &&
          value.length <= 200;
    if (
      !valid ||
      (spec.kind === 'enum' &&
        spec.values &&
        !spec.values.includes(String(value)))
    )
      throw new BadRequestException('Invalid filter value.');
  }
}

/** Flat AND clauses only: reject malformed, oversized or nested filter programs. */
export function parseColumnFilters(raw?: string): ColumnFilterInput[] {
  if (!raw) return [];
  if (typeof raw !== 'string' || raw.length > 16000)
    throw new BadRequestException('Filters must not exceed 16000 characters.');
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new BadRequestException('Invalid filters JSON.');
  }
  if (
    !Array.isArray(parsed) ||
    parsed.length > 32 ||
    parsed.some(
      (item) =>
        !item ||
        typeof item !== 'object' ||
        Array.isArray(item) ||
        Object.keys(item).some(
          (key) => !['field', 'matchMode', 'value'].includes(key),
        ) ||
        typeof item.field !== 'string' ||
        !item.field.length ||
        item.field.length > 40 ||
        typeof item.matchMode !== 'string' ||
        !modes.has(item.matchMode),
    )
  )
    throw new BadRequestException(
      'Invalid filter fields or operators; at most 32 flat filters are allowed.',
    );
  return parsed;
}

export function columnFilterWhere(
  fields: Record<string, FilterKind>,
  raw?: string,
): Record<string, unknown>[] {
  return parseColumnFilters(raw)
    .map((filter) => clause(fields, filter))
    .filter((item): item is Record<string, unknown> => !!item);
}
