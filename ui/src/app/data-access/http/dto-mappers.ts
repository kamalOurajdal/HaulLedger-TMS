import { parseLocation } from '../../domain/utils/route';
import type { FinancialSummary } from '../../domain/models/models';
// Raw JSON stays at the transport boundary. Domain objects keep ISO dates and display numbers.
export type ApiRecord = Record<string, any>;
export const resourceKeys: Record<string, string> = {
  fuel: 'fuels',
  'per-diems': 'perDiems',
  'expense-categories': 'expenseCategories',
  'maintenance-schedules': 'schedules',
  'ifta-quarters': 'iftaQuarters',
  'ifta-mileage': 'jurisdictionMiles',
};
export const collectionKey = (resource: string) => resourceKeys[resource] ?? resource;
const numeric = new Set(
  'rate weightLb estimatedRouteMiles odometer averageMpg amount percent gallons pricePerGallon totalAmount cost nextDueMiles nextDueMileage creditLimit subtotal adjustments total paidAmount balance quantity grossPay reimbursements deductions perDiem bonuses netPay dailyRate plannedMiles actualMiles defaultPayRate baseRate percentage customDailyRate customDepartureDayPercent customFullDayPercent customReturnDayPercent defaultReimbursementPercent defaultDeductionPercent operatingCostPerMile targetProfitPerMile totalMiles taxableMiles confidence'.split(
    ' ',
  ),
);
const relations: Record<string, string> = {
  customer: 'customers',
  vendor: 'vendors',
  truck: 'trucks',
  trailer: 'trailers',
  driver: 'drivers',
  load: 'loads',
  trip: 'trips',
  expense: 'expenses',
  category: 'expenseCategories',
  document: 'documents',
  invoice: 'invoices',
  payment: 'payments',
  settlement: 'settlements',
  loadStop_load: 'loadStops',
  tripLoad_load: 'tripLoadLinks',
  tripLoad_trip: 'tripLoadLinks',
  tripStop_trip: 'tripStops',
  tripSegment_trip: 'tripSegments',
  expenseAllocation_expense: 'allocations',
  driverExpenseAdjustment_expense: 'driverExpenseAdjustments',
  invoiceLineItem_invoice: 'invoiceLines',
  paymentAllocation_invoice: 'paymentAllocations',
  paymentAllocation_payment: 'paymentAllocations',
  settlementLineItem_settlement: 'settlementLines',
  trip_truck: 'trips',
  trip_trailer: 'trips',
  trip_driver: 'trips',
};
export function mapRecord(key: string, raw: ApiRecord): ApiRecord {
  const row: ApiRecord = {};
  for (const [field, value] of Object.entries(raw))
    if (
      !(field in relations) &&
      field !== 'tripSegmentLoad_tripSegment' &&
      field !== 'extractionResult_inboxItem'
    )
      row[field] =
        value === null
          ? undefined
          : numeric.has(field) && value !== undefined
            ? Number(value)
            : value;
  for (const field of [
    'date',
    'serviceDate',
    'invoiceDate',
    'dueDate',
    'paymentDate',
    'periodStart',
    'periodEnd',
    'cdlExpiration',
    'medicalCardExpiration',
    'registrationExpiration',
    'inspectionExpiration',
    'insuranceExpiration',
    'hireDate',
    'nextDueDate',
  ]) {
    if (typeof row[field] === 'string') row[field] = row[field].slice(0, 10);
  }
  if (key === 'loads') row['weight'] = row['weightLb'];
  if (key === 'trucks')
    Object.assign(row, {
      name: row['unitNumber'],
      plateNumber: row['plate'],
      location: row['currentLocation'] ?? '',
      mpg: row['averageMpg'] ?? 0,
      maintenance: 0,
      model: row['model'] ?? '',
      odometer: row['odometer'] ?? 0,
    });
  if (key === 'trailers') row['plateNumber'] = row['plate'];
  if (key === 'drivers') {
    Object.assign(row, {
      fullName: [row['firstName'], row['lastName']].join(' '),
      initials: ((row['firstName']?.[0] ?? '') + (row['lastName']?.[0] ?? '')).toUpperCase(),
      engagementType:
        row['engagementType'] === 'EMPLOYEE' ? 'COMPANY_DRIVER' : row['engagementType'],
      homeLocation: row['homeLocation'] ? parseLocation(row['homeLocation']) : undefined,
      license: {
        class: row['cdlClass'],
        licenseNumber: row['cdlNumber'],
        state: row['cdlState'],
        expirationDate: row['cdlExpiration'],
        medicalCardExpiration: row['medicalCardExpiration'],
        endorsements: row['endorsements'] ?? [],
      },
      payConfig: {
        method:
          row['defaultPayMethod'] === 'PERCENTAGE'
            ? 'PERCENTAGE_OF_LOAD'
            : row['defaultPayMethod'] === 'FLAT_RATE'
              ? 'FLAT_PER_LOAD'
              : row['defaultPayMethod'],
        rate: row['defaultPayRate'],
        salaryPeriod: row['salaryPeriod'],
        customDescription: row['customPayDescription'],
        notes: row['payNotes'],
      },
      perDiemConfig: row['perDiemConfig'] ? Object.fromEntries(Object.entries(row['perDiemConfig']).map(([key, value]) => [key, numeric.has(key) && value != null ? Number(value) : value])) : { enabled: true, policyMode: 'COMPANY_DEFAULT' },
      expensePolicy: {
        defaultReimbursementPercent: row['defaultReimbursementPercent'],
        defaultDeductionPercent: row['defaultDeductionPercent'],
      },
      emergencyContact: {
        name: row['emergencyContactName'],
        phone: row['emergencyContactPhone'],
        relationship: row['emergencyContactRelationship'],
      },
    });
  }
  if (key === 'trips') {
    row['startLocation'] = row['startLocation'] ? parseLocation(row['startLocation']) : undefined;
    row['endLocation'] = row['endLocation'] ? parseLocation(row['endLocation']) : undefined;
  }
  if (key === 'tripStops')
    row['location'] =
      typeof row['location'] === 'string' ? parseLocation(row['location']) : row['location'];
  if (key === 'tripSegments')
    row['activeLoadIds'] = (raw['tripSegmentLoad_tripSegment'] ?? []).map(
      (v: ApiRecord) => v['loadId'],
    );
  if (key === 'expenses') {
    const adjustment = raw['driverExpenseAdjustment_expense']?.find(
      (a: ApiRecord) => a['type'] !== 'NONE',
    );
    Object.assign(row, {
      paidByType: row['paidBy'],
      paidByDriverId: row['paidBy'] === 'DRIVER' ? row['driverId'] : undefined,
      driverAdjustmentType: adjustment?.type ?? 'NONE',
      driverAdjustmentPercent: Number(adjustment?.percentage ?? 0),
      driverAdjustmentAmount: Number(adjustment?.amount ?? 0),
      driverAdjustmentStatus: adjustment?.status ?? 'PENDING',
      status: row['deletedAt'] ? 'ARCHIVED' : 'RECORDED',
      description: row['description'] || raw['category']?.name || 'Expense',
      load: raw['load']?.loadNumber,
      trip: raw['trip']?.tripNumber,
    });
  }
  if (key === 'expenseCategories') row['isActive'] = row['active'];
  if (key === 'perDiems')
    Object.assign(row, {
      trip: raw['trip']?.tripNumber,
      settlement: raw['settlement']?.settlementNumber,
    });
  if (key === 'settlements') {
    row['bonus'] = row['bonuses'] ?? 0;
    row['advance'] = 0;
  }
  if (key === 'settlementLines') {
    row['driverExpenseAdjustmentId'] = row['expenseAdjustmentId'];
    if (['DEDUCTION', 'ADVANCE'].includes(row['type'])) row['amount'] = -row['amount'];
  }
  if (key === 'payments')
    Object.assign(row, {
      paymentMethod: row['method'],
      invoiceId: raw['paymentAllocation_payment']?.[0]?.invoiceId ?? '',
      invoice: raw['paymentAllocation_payment']?.[0]?.invoice?.invoiceNumber,
      factoringFee: 0,
      referenceNumber: row['referenceNumber'] ?? '',
      status: row['deletedAt'] ? 'REVERSED' : 'COMPLETED',
    });
  if (key === 'documents')
    Object.assign(row, {
      name: row['fileName'],
      date: row['createdAt'],
      load: raw['load']?.loadNumber ?? '',
      trip: raw['trip']?.tripNumber ?? '',
      truck: '',
      amount: 0,
      vendor: '',
      storageAvailable: false,
    });
  if (key === 'invoiceLines' || key === 'settlementLines') row['load'] = raw['load']?.loadNumber;
  if (key === 'fuels')
    Object.assign(row, { trip: raw['trip']?.tripNumber, load: raw['load']?.loadNumber });
  if (key === 'maintenance')
    Object.assign(row, {
      date: row['serviceDate'],
      service: row['serviceType'],
      truck: raw['truck']?.unitNumber ?? raw['trailer']?.unitNumber ?? '',
      vendor: raw['vendor']?.name ?? '',
      expense: raw['expense']?.description || raw['expense']?.category?.name || '',
      due: row['nextDueDate'] ?? '',
      remaining: '',
      status: row['deletedAt'] ? 'ARCHIVED' : 'COMPLETED',
    });
  if (key === 'schedules') row['nextDueMiles'] = row['nextDueMileage'];
  if (key === 'inbox')
    Object.assign(row, {
      title: row['rawText']?.split('\n')[0]?.slice(0, 120) ?? 'Document received',
      body: row['rawText'] ?? '',
      category: raw['document']?.type ?? 'Message',
      time: row['receivedAt'],
      source: row['source']?.charAt(0) + row['source']?.slice(1).toLowerCase(),
      status:
        (
          {
            NEW: 'Needs Review',
            PROCESSING: 'Processing',
            NEEDS_REVIEW: 'Needs Review',
            PROCESSED: 'Processed',
            IGNORED: 'Dismissed',
          } as Record<string, string>
        )[row['status']] ?? row['status'],
      extraction: (raw['extractionResult_inboxItem'] ?? []).map((x: ApiRecord) => ({
        ...x,
        value: x['extractedValue'],
        confidence: Number(x['confidence']),
      })),
    });
  if (key === 'jurisdictionMiles') row['miles'] = row['totalMiles'];
  return row;
}
export function collectRecords(resource: string, rows: ApiRecord[]): Record<string, ApiRecord[]> {
  const collected: Record<string, Map<string, ApiRecord>> = {};
  const visit = (key: string, row: ApiRecord) => {
    if (!row?.['id']) return;
    const mapped = mapRecord(key, row);
    const bucket = (collected[key] ??= new Map());
    bucket.set(row['id'], {
      ...bucket.get(row['id']),
      ...Object.fromEntries(Object.entries(mapped).filter(([, value]) => value !== undefined)),
    });
    for (const [field, kind] of Object.entries(relations)) {
      const value = row[field];
      if (field === 'paymentAllocation_invoice' && Array.isArray(value))
        for (const allocation of value)
          if (allocation.payment)
            allocation.payment = {
              ...allocation.payment,
              paymentAllocation_payment: [{ invoiceId: row['id'] }],
            };
      if (Array.isArray(value)) value.forEach((v) => visit(kind, v));
      else if (value && typeof value === 'object') visit(kind, value);
    }
  };
  rows.forEach((r) => visit(collectionKey(resource), r));
  return Object.fromEntries(
    Object.entries(collected).map(([key, value]) => [key, [...value.values()]]),
  );
}
export function financialSummary(raw: ApiRecord = {}): FinancialSummary & ApiRecord {
  const r = Object.fromEntries(
    Object.entries(raw).map(([k, v]) => [
      k,
      typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : v,
    ]),
  );
  return {
    ...r,
    revenue: Number(r['revenue'] ?? 0),
    expenses: Number(
      r['expenses'] ?? Number(r['directExpenses'] ?? 0) + Number(r['allocatedExpenses'] ?? 0),
    ),
    driverCost: Number(r['driverCost'] ?? 0),
    operatingCost: Number(r['operatingCost'] ?? r['operatingAndPerDiemCost'] ?? 0),
    profit: Number(r['profit'] ?? 0),
    loadedMiles: Number(r['loadedMiles'] ?? r['attributableMiles'] ?? 0),
    deadheadMiles: Number(r['deadheadMiles'] ?? 0),
    totalMiles: Number(r['totalMiles'] ?? r['attributableMiles'] ?? 0),
    unallocatedCost: Number(r['unallocatedAmount'] ?? 0),
  };
}
export const enumValue = (value: unknown) =>
  String(value ?? '')
    .trim()
    .toUpperCase()
    .replace(/[ -]+/g, '_');
export const iso = (value: unknown) =>
  value
    ? new Date(
        String(value).length === 10 ? String(value) + 'T00:00:00Z' : String(value),
      ).toISOString()
    : undefined;
export const decimalString = (value: unknown, places = 2) =>
  value === undefined || value === null || value === '' ? undefined : Number(value).toFixed(places);
export const compact = (value: ApiRecord) =>
  Object.fromEntries(
    Object.entries(value).filter(([, v]) => v !== undefined && v !== null && v !== ''),
  );
