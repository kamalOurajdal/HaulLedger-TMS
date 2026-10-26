export type ColumnFilterInput = {
  field: string;
  matchMode: string;
  value: unknown;
};

type FilterKind =
  | { kind: 'string'; path: string[] }
  | { kind: 'number'; path: string[] }
  | { kind: 'date'; path: string[] }
  | { kind: 'enum'; path: string[] }
  | { kind: 'driverName' }
  | { kind: 'loadOrigin' }
  | { kind: 'loadDestination' }
  | { kind: 'loadPickup' }
  | { kind: 'loadDelivery' }
  | { kind: 'loadDispatch' }
  | { kind: 'fuelLocation' }
  | { kind: 'expenseStatus' }
  | { kind: 'relationCount'; relation: string }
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

const fields: Record<string, Record<string, FilterKind>> = {
  loads: {
    loadNumber: { kind: 'string', path: ['loadNumber'] },
    customer: { kind: 'string', path: ['customer', 'name'] },
    origin: { kind: 'loadOrigin' },
    destination: { kind: 'loadDestination' },
    pickup: { kind: 'loadPickup' },
    delivery: { kind: 'loadDelivery' },
    stopCount: { kind: 'relationCount', relation: 'loadStop_load' },
    rate: { kind: 'number', path: ['rate'] },
    miles: { kind: 'number', path: ['estimatedRouteMiles'] },
    status: { kind: 'enum', path: ['status'] },
    dispatch: { kind: 'loadDispatch' },
  },
  trips: {
    tripNumber: { kind: 'string', path: ['tripNumber'] },
    truck: { kind: 'string', path: ['truck', 'unitNumber'] },
    trailer: { kind: 'string', path: ['trailer', 'unitNumber'] },
    driver: { kind: 'driverName' },
    startLocation: { kind: 'string', path: ['startLocation'] },
    endLocation: { kind: 'string', path: ['endLocation'] },
    loadCount: { kind: 'relationCount', relation: 'tripLoad_trip' },
    status: { kind: 'enum', path: ['status'] },
  },
  trucks: {
    unitNumber: { kind: 'string', path: ['unitNumber'] },
    name: { kind: 'string', path: ['unitNumber'] },
    vin: { kind: 'string', path: ['vin'] },
    plate: { kind: 'string', path: ['plate'] },
    plateNumber: { kind: 'string', path: ['plate'] },
    status: { kind: 'enum', path: ['status'] },
  },
  trailers: {
    unitNumber: { kind: 'string', path: ['unitNumber'] },
    vin: { kind: 'string', path: ['vin'] },
    plate: { kind: 'string', path: ['plate'] },
    plateNumber: { kind: 'string', path: ['plate'] },
    status: { kind: 'enum', path: ['status'] },
  },
  drivers: {
    name: { kind: 'driverName' },
    fullName: { kind: 'driverName' },
    status: { kind: 'enum', path: ['status'] },
    engagement: { kind: 'enum', path: ['engagementType'] },
    currentTrip: { kind: 'string', path: ['trip_driver', 'some', 'tripNumber'] },
    currentTruck: { kind: 'string', path: ['trip_driver', 'some', 'truck', 'unitNumber'] },
  },
  customers: {
    name: { kind: 'string', path: ['name'] },
    type: { kind: 'enum', path: ['type'] },
    mcNumber: { kind: 'string', path: ['mcNumber'] },
    status: { kind: 'enum', path: ['status'] },
  },
  vendors: {
    name: { kind: 'string', path: ['name'] },
    type: { kind: 'enum', path: ['type'] },
    phone: { kind: 'string', path: ['phone'] },
    status: { kind: 'enum', path: ['status'] },
  },
  expenses: {
    description: { kind: 'string', path: ['description'] },
    date: { kind: 'date', path: ['date'] },
    category: { kind: 'string', path: ['category', 'name'] },
    vendor: { kind: 'string', path: ['vendor', 'name'] },
    trip: { kind: 'string', path: ['trip', 'tripNumber'] },
    load: { kind: 'string', path: ['load', 'loadNumber'] },
    truck: { kind: 'string', path: ['truck', 'unitNumber'] },
    amount: { kind: 'number', path: ['amount'] },
    paidByType: { kind: 'enum', path: ['paidBy'] },
    paidBy: { kind: 'enum', path: ['paidBy'] },
    status: { kind: 'expenseStatus' },
  },
  fuel: {
    date: { kind: 'date', path: ['date'] },
    truck: { kind: 'string', path: ['truck', 'unitNumber'] },
    driver: { kind: 'driverName' },
    trip: { kind: 'string', path: ['trip', 'tripNumber'] },
    location: { kind: 'fuelLocation' },
    vendor: { kind: 'string', path: ['vendor', 'name'] },
    gallons: { kind: 'number', path: ['gallons'] },
    pricePerGallon: { kind: 'number', path: ['pricePerGallon'] },
    totalAmount: { kind: 'number', path: ['totalAmount'] },
    odometer: { kind: 'number', path: ['odometer'] },
  },
  invoices: {
    invoiceNumber: { kind: 'string', path: ['invoiceNumber'] },
    customer: { kind: 'string', path: ['customer', 'name'] },
    invoiceDate: { kind: 'date', path: ['invoiceDate'] },
    dueDate: { kind: 'date', path: ['dueDate'] },
    total: { kind: 'number', path: ['total'] },
    status: { kind: 'enum', path: ['status'] },
  },
  payments: {
    referenceNumber: { kind: 'string', path: ['referenceNumber'] },
    invoice: { kind: 'string', path: ['paymentAllocation_payment', 'some', 'invoice', 'invoiceNumber'] },
    customer: { kind: 'string', path: ['customer', 'name'] },
    paymentDate: { kind: 'date', path: ['paymentDate'] },
    date: { kind: 'date', path: ['paymentDate'] },
    amount: { kind: 'number', path: ['amount'] },
    paymentMethod: { kind: 'enum', path: ['method'] },
    method: { kind: 'enum', path: ['method'] },
    status: { kind: 'expenseStatus' },
  },
  settlements: {
    settlementNumber: { kind: 'string', path: ['settlementNumber'] },
    driver: { kind: 'driverName' },
    periodStart: { kind: 'date', path: ['periodStart'] },
    periodEnd: { kind: 'date', path: ['periodEnd'] },
    grossPay: { kind: 'number', path: ['grossPay'] },
    reimbursements: { kind: 'number', path: ['reimbursements'] },
    perDiem: { kind: 'number', path: ['perDiem'] },
    deductions: { kind: 'number', path: ['deductions'] },
    netPay: { kind: 'number', path: ['netPay'] },
    status: { kind: 'enum', path: ['status'] },
  },
  'per-diems': {
    driver: { kind: 'driverName' },
    date: { kind: 'date', path: ['date'] },
    trip: { kind: 'string', path: ['trip', 'tripNumber'] },
    amount: { kind: 'number', path: ['amount'] },
    rate: { kind: 'number', path: ['dailyRate'] },
    dailyRate: { kind: 'number', path: ['dailyRate'] },
    settlement: { kind: 'string', path: ['settlement', 'settlementNumber'] },
    status: { kind: 'enum', path: ['status'] },
  },
  documents: {
    name: { kind: 'string', path: ['fileName'] },
    fileName: { kind: 'string', path: ['fileName'] },
    type: { kind: 'enum', path: ['type'] },
    date: { kind: 'date', path: ['createdAt'] },
    createdAt: { kind: 'date', path: ['createdAt'] },
    trip: { kind: 'string', path: ['trip', 'tripNumber'] },
    load: { kind: 'string', path: ['load', 'loadNumber'] },
    status: { kind: 'enum', path: ['status'] },
  },
  maintenance: {
    serviceDate: { kind: 'date', path: ['serviceDate'] },
    lastServiceDate: { kind: 'date', path: ['serviceDate'] },
    serviceType: { kind: 'string', path: ['serviceType'] },
    equipment: { kind: 'equipment' },
    vendor: { kind: 'string', path: ['vendor', 'name'] },
    odometer: { kind: 'number', path: ['odometer'] },
    cost: { kind: 'number', path: ['cost'] },
  },
  inbox: {
    title: { kind: 'string', path: ['rawText'] },
    status: { kind: 'enum', path: ['status'] },
    source: { kind: 'enum', path: ['source'] },
  },
};

function nest(path: string[], value: unknown): Record<string, unknown> {
  return path.reduceRight<unknown>((child, key) => ({ [key]: child }), value) as Record<
    string,
    unknown
  >;
}

function text(mode: string, value: string) {
  const v = value.trim();
  if (!v) return;
  if (mode === 'startsWith') return { startsWith: v, mode: 'insensitive' };
  if (mode === 'endsWith') return { endsWith: v, mode: 'insensitive' };
  if (mode === 'equals') return { equals: v, mode: 'insensitive' };
  if (mode === 'notEquals') return { not: { equals: v, mode: 'insensitive' } };
  if (mode === 'notContains') return { not: { contains: v, mode: 'insensitive' } };
  return { contains: v, mode: 'insensitive' };
}

function texts(mode: string, value: unknown) {
  if (mode === 'in' && Array.isArray(value)) {
    const values = value.map((item) => String(item).trim()).filter(Boolean);
    return values.length ? { in: values } : undefined;
  }
  if (typeof value === 'string' || typeof value === 'number') return text(mode, String(value));
}

function numberValue(value: unknown) {
  if (typeof value !== 'number' && typeof value !== 'string') return;
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}

function numeric(mode: string, value: unknown) {
  if (mode === 'in' && Array.isArray(value)) {
    const values = value.map(numberValue).filter((item): item is number => item !== undefined);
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

function relationCount(relation: string, mode: string, value: unknown) {
  const equals = (count: number): Record<string, unknown> => {
    if (!Number.isInteger(count) || count < 0) return { id: { in: [] } };
    if (count === 0) return { [relation]: { none: {} } };
    return {
      AND: [
        { [relation]: { some: { sequence: count } } },
        { [relation]: { none: { sequence: { gt: count } } } },
      ],
    };
  };
  if (mode === 'in' && Array.isArray(value)) {
    const clauses = value
      .map(numberValue)
      .filter((count): count is number => count !== undefined)
      .map(equals);
    return clauses.length ? { OR: clauses } : undefined;
  }
  const count = numberValue(value);
  if (count === undefined) return;
  if (mode === 'notEquals') return { NOT: equals(count) };
  if (mode === 'gt')
    return count < 0 ? undefined : { [relation]: { some: { sequence: { gt: count } } } };
  if (mode === 'gte')
    return count <= 0 ? undefined : { [relation]: { some: { sequence: { gte: count } } } };
  if (mode === 'lt')
    return count <= 0 ? { id: { in: [] } } : { [relation]: { none: { sequence: { gte: count } } } };
  if (mode === 'lte')
    return count < 0 ? { id: { in: [] } } : { [relation]: { none: { sequence: { gt: count } } } };
  return equals(count);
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

function stopLocation(type: 'PICKUP' | 'DELIVERY', mode: string, value: unknown) {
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

function driverName(mode: string, value: unknown): Record<string, unknown> | undefined {
  if (mode === 'in' && Array.isArray(value)) {
    const clauses = value
      .map((item) => driverName('equals', item))
      .filter((item): item is Record<string, unknown> => !!item);
    return clauses.length ? { OR: clauses } : undefined;
  }
  if (typeof value !== 'string' && typeof value !== 'number') return;
  const parts = String(value).trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return;
  if (mode === 'equals' && parts.length > 1) {
    return {
      AND: [
        { firstName: { equals: parts[0], mode: 'insensitive' } },
        { lastName: { equals: parts.slice(1).join(' '), mode: 'insensitive' } },
      ],
    };
  }
  const filter = text(mode, parts.join(' '));
  return filter ? { OR: [{ firstName: filter }, { lastName: filter }] } : undefined;
}

function loadDispatch(mode: string, value: unknown) {
  const values = mode === 'in' && Array.isArray(value) ? value.map(String) : [String(value ?? '')];
  const undispatched = values.some((item) => /not dispatched/i.test(item) || item === '—');
  const numbers = values.filter((item) => item && !/not dispatched/i.test(item) && item !== '—');
  const clauses: Record<string, unknown>[] = [];
  if (undispatched)
    clauses.push({ tripLoad_load: { none: { status: { not: 'REMOVED' } } } });
  if (numbers.length) {
    const trip = texts(mode === 'in' ? 'in' : mode, mode === 'in' ? numbers : numbers[0]);
    if (trip)
      clauses.push({
        tripLoad_load: {
          some: { status: { not: 'REMOVED' }, trip: { tripNumber: trip } },
        },
      });
  }
  if (!clauses.length) return;
  return clauses.length === 1 ? clauses[0] : { OR: clauses };
}

function clause(resource: string, filter: ColumnFilterInput): Record<string, unknown> | undefined {
  const spec = fields[resource]?.[filter.field];
  if (!spec || !modes.has(filter.matchMode)) return;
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
    if (resource === 'trips') {
      const value = driverName(filter.matchMode, filter.value);
      return value ? { driver: value } : undefined;
    }
    if (resource === 'fuel' || resource === 'settlements' || resource === 'per-diems') {
      const value = driverName(filter.matchMode, filter.value);
      return value ? { driver: value } : undefined;
    }
    return driverName(filter.matchMode, filter.value);
  }
  if (spec.kind === 'loadOrigin') return stopLocation('PICKUP', filter.matchMode, filter.value);
  if (spec.kind === 'loadDestination')
    return stopLocation('DELIVERY', filter.matchMode, filter.value);
  if (spec.kind === 'loadPickup') return stopDate('PICKUP', filter.matchMode, filter.value);
  if (spec.kind === 'loadDelivery') return stopDate('DELIVERY', filter.matchMode, filter.value);
  if (spec.kind === 'loadDispatch') return loadDispatch(filter.matchMode, filter.value);
  if (spec.kind === 'relationCount')
    return relationCount(spec.relation, filter.matchMode, filter.value);
  if (spec.kind === 'equipment') {
    const value = texts(filter.matchMode, filter.value);
    return value
      ? { OR: [{ truck: { unitNumber: value } }, { trailer: { unitNumber: value } }] }
      : undefined;
  }
  if (spec.kind === 'fuelLocation') {
    const value = texts(filter.matchMode, filter.value);
    return value ? { OR: [{ city: value }, { state: value }] } : undefined;
  }
  if (spec.kind === 'expenseStatus') {
    const values =
      filter.matchMode === 'in' && Array.isArray(filter.value)
        ? filter.value.map(String)
        : [String(filter.value ?? '')];
    const removed = values.some((item) => ['ARCHIVED', 'REVERSED'].includes(item));
    const active = values.some((item) => ['RECORDED', 'COMPLETED'].includes(item));
    if (removed && active) return;
    if (removed) return { deletedAt: { not: null } };
    if (active) return { deletedAt: null };
  }
}

export function parseColumnFilters(raw?: string): ColumnFilterInput[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .slice(0, 20)
      .filter((item): item is ColumnFilterInput => {
        if (!item || typeof item !== 'object') return false;
        const row = item as ColumnFilterInput;
        return (
          typeof row.field === 'string' &&
          row.field.length <= 40 &&
          typeof row.matchMode === 'string' &&
          modes.has(row.matchMode)
        );
      })
      .map((item) => ({
        field: item.field,
        matchMode: item.matchMode,
        value: item.value,
      }));
  } catch {
    return [];
  }
}

export function columnFilterWhere(resource: string, raw?: string): Record<string, unknown>[] {
  return parseColumnFilters(raw)
    .map((filter) => clause(resource, filter))
    .filter((item): item is Record<string, unknown> => !!item);
}
