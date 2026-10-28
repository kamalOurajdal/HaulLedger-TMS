import { BadRequestException } from '@nestjs/common';
import { decimal } from '../../common/domain/money.js';

type Row = Record<string, any>;
type Direction = 'asc' | 'desc';
type Value = (row: Row, financials: Row, warningDays: number) => unknown;
type SortDefinition =
  | { paths: string[] }
  | {
      value: Value;
      kind: 'text' | 'number' | 'date';
      financials?: boolean;
      compliance?: boolean;
    };
const field = (...paths: string[]): SortDefinition => ({ paths });
const text = (value: Value): SortDefinition => ({ value, kind: 'text' });
const number = (value: Value, financials = false): SortDefinition => ({
  value,
  kind: 'number',
  financials,
});
const date = (value: Value): SortDefinition => ({ value, kind: 'date' });
const label = (row?: Row) =>
  row?.name ??
  row?.unitNumber ??
  row?.loadNumber ??
  row?.tripNumber ??
  [row?.firstName, row?.lastName].filter(Boolean).join(' ');
const equipment = (r: Row) => label(r.truck ?? r.trailer);
const stops = (r: Row): Row[] =>
  [...(r.loadStop_load ?? [])].sort((a, b) => a.sequence - b.sequence);
const location = (s?: Row) => (s ? `${s.city}, ${s.state}` : '');
const assignment = (r: Row) =>
  (r.tripLoad_load ?? []).find(
    (l: Row) => !['REMOVED', 'COMPLETED'].includes(l.status),
  ) ?? (r.tripLoad_load ?? []).find((l: Row) => l.status === 'COMPLETED');
const metric = (prefix: string, key: string) =>
  number((r, f) => f[`${prefix}:${r.id}`]?.[key] ?? 0, true);
const driver = field('driver.firstName', 'driver.lastName');

// Report columns use a separate namespace because "miles" and "expenses" have
// different meanings from the corresponding operational list columns.
function reportFields(resource: string): Record<string, SortDefinition> {
  if (
    ['loads', 'trips', 'trucks', 'trailers', 'drivers', 'customers'].includes(
      resource,
    )
  ) {
    const prefix = resource.slice(0, -1);
    const costs = number((r, f) => {
      const summary = f[`${prefix}:${r.id}`];
      return decimal(summary?.revenue ?? 0).minus(summary?.profit ?? 0);
    }, true);
    return {
      name: text(label),
      revenue: metric(prefix, 'revenue'),
      profit: metric(prefix, 'profit'),
      costs,
      expenses: costs,
      miles: metric(prefix, 'totalMiles'),
      deadheadMiles: metric(prefix, 'deadheadMiles'),
    };
  }
  if (['expenses', 'maintenance', 'fuel'].includes(resource))
    return {
      date: field(resource === 'maintenance' ? 'serviceDate' : 'date'),
      amount: field(
        resource === 'maintenance'
          ? 'cost'
          : resource === 'fuel'
            ? 'totalAmount'
            : 'amount',
      ),
      description: text(
        (r) =>
          r.description ??
          r.serviceType ??
          [r.city, r.state].filter(Boolean).join(', '),
      ),
      vendor: field('vendor.name'),
      ...(resource === 'fuel' ? { gallons: field('gallons') } : {}),
    };
  return {};
}

// Client field names are resolved only through this registry; never passed to Prisma directly.
const fields: Record<string, Record<string, SortDefinition>> = {
  loads: {
    loadNumber: field('loadNumber'),
    customer: field('customer.name'),
    origin: text((r) => location(stops(r)[0])),
    destination: text((r) => location(stops(r).at(-1))),
    pickup: date((r) => stops(r)[0]?.appointmentStart),
    delivery: date((r) => stops(r).at(-1)?.appointmentStart),
    stopCount: field('loadStop_load._count'),
    rate: field('rate'),
    miles: field('estimatedRouteMiles'),
    rpm: number((r) => decimal(r.rate).div(Number(r.estimatedRouteMiles) || 1)),
    status: field('status'),
    dispatch: text((r) => {
      const trip = assignment(r)?.trip;
      return trip ? `${trip.tripNumber} · ${label(trip.truck)}` : '';
    }),
    profit: metric('load', 'profit'),
  },
  trips: {
    tripNumber: field('tripNumber'),
    truck: field('truck.unitNumber'),
    trailer: field('trailer.unitNumber'),
    driver,
    startLocation: field('startLocation'),
    endLocation: field('endLocation'),
    loadCount: field('tripLoad_trip._count'),
    totalMiles: metric('trip', 'totalMiles'),
    profit: metric('trip', 'profit'),
    status: field('status'),
  },
  expenses: {
    description: text(
      (r) => r.description?.trim() || r.category?.name || 'Expense',
    ),
    date: field('date'),
    category: field('category.name'),
    vendor: field('vendor.name'),
    trip: field('trip.tripNumber'),
    load: field('load.loadNumber'),
    truck: text(equipment),
    amount: field('amount'),
    paidBy: field('paidBy'),
    status: text((r) => (r.deletedAt ? 'ARCHIVED' : 'RECORDED')),
    adjustment: text((r) => {
      const adjustment = r.driverExpenseAdjustment_expense?.find(
        (a: Row) => a.type !== 'NONE',
      );
      return adjustment?.type === 'REIMBURSE'
        ? `Reimburse ${adjustment.percentage}%`
        : adjustment?.type === 'DEDUCT'
          ? `Deduct ${adjustment.percentage}%`
          : 'No adjustment';
    }),
  },
  fuel: {
    date: field('date'),
    truck: field('truck.unitNumber'),
    driver,
    trip: field('trip.tripNumber'),
    location: text((r) => `${r.city}, ${r.state || 'State missing'}`),
    vendor: field('vendor.name'),
    gallons: field('gallons'),
    pricePerGallon: field('pricePerGallon'),
    totalAmount: field('totalAmount'),
    odometer: field('odometer'),
  },
  invoices: {
    invoiceNumber: field('invoiceNumber'),
    customer: field('customer.name'),
    invoiceDate: field('invoiceDate'),
    dueDate: field('dueDate'),
    total: field('total'),
    paid: number((r) => r.paidAmount),
    balance: number((r) => r.balance),
    status: text((r) => r.status),
  },
  documents: {
    fileName: field('fileName'),
    type: field('type'),
    tripId: field('tripId'),
    loadId: field('loadId'),
    status: field('status'),
  },
  payments: {
    customer: field('customer.name'),
    paymentDate: field('paymentDate'),
    date: field('paymentDate'),
    amount: field('amount'),
    method: field('method'),
    referenceNumber: field('referenceNumber'),
    deletedAt: field('deletedAt'),
    invoices: text((r) =>
      (r.paymentAllocation_payment ?? [])
        .map((a: Row) => a.invoice?.invoiceNumber ?? '')
        .join(', '),
    ),
    invoice: text((r) =>
      (r.paymentAllocation_payment ?? [])
        .map((a: Row) => a.invoice?.invoiceNumber ?? '')
        .join(', '),
    ),
    status: text((r) => (r.deletedAt ? 'REVERSED' : 'COMPLETED')),
  },
  settlements: {
    settlementNumber: field('settlementNumber'),
    driver,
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
  maintenance: {
    serviceDate: field('serviceDate'),
    serviceType: field('serviceType'),
    equipment: text(equipment),
    vendor: field('vendor.name'),
    odometer: field('odometer'),
    cost: field('cost'),
    expense: text((r) => (r.expenseId ? 'View expense' : '')),
  },
  'maintenance-schedules': {
    equipment: text(equipment),
    serviceType: field('serviceType'),
    due: text((r) =>
      r.nextDueDate
        ? new Date(r.nextDueDate).toISOString()
        : `${Number(r.nextDueMileage ?? 0).toLocaleString('en-US')} mi`,
    ),
    status: field('status'),
  },
  customers: {
    name: field('name'),
    type: field('type'),
    mcNumber: field('mcNumber'),
    loads: metric('customer', 'loads'),
    revenue: metric('customer', 'revenue'),
    outstanding: metric('customer', 'outstanding'),
    status: field('status'),
  },
  vendors: {
    name: field('name'),
    type: field('type'),
    phone: field('phone'),
    transactions: metric('vendor', 'transactions'),
    spend: metric('vendor', 'spend'),
    status: field('status'),
  },
  drivers: {
    firstName: field('firstName', 'lastName'),
    name: field('firstName', 'lastName'),
    status: field('status'),
    engagement: field('engagementType'),
    currentTruck: text((r) => label(r.trip_driver?.[0]?.truck) || 'Available'),
    currentTrip: text(
      (r) => r.trip_driver?.[0]?.tripNumber || 'No Active Trip',
    ),
    loadsThisMonth: metric('driver-stats', 'loads'),
    milesThisMonth: metric('driver-stats', 'miles'),
    defaultPay: field('defaultPayRate', 'defaultPayMethod'),
    compliance: {
      kind: 'text',
      compliance: true,
      value: (r, _f, warningDays) => {
        const today = Date.parse(new Date().toISOString().slice(0, 10));
        const days = [r.cdlExpiration, r.medicalCardExpiration].map((d) =>
          d ? Math.round((new Date(d).getTime() - today) / 86400000) : null,
        );
        return days.some((d) => d === null || d < 0)
          ? 'Attention Needed'
          : days.some((d) => d! <= warningDays)
            ? 'Expiring Soon'
            : 'Valid';
      },
    },
  },
};

export function workspaceSort(
  resource: string,
  sortBy = 'createdAt',
  sortOrder: Direction = 'desc',
) {
  const catalog = sortBy.startsWith('report.')
    ? reportFields(resource)
    : (fields[resource] ?? {});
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
