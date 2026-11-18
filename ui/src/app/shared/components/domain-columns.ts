import { AppRessource } from '../../core/config/domain-options';
import { driverCompliance, formatPayConfig } from '../../core/utils/driver';
import { PerDiemEntry } from '../../features/per-diems/per-diems.models';
import { Column } from './data-table';

// TRIPS
export const tripColumns: Column[] = [
  {
    field: 'tripNumber',
    idField: 'id',
    label: 'Trip #',
    type: 'link',
    route: '/trips',
  },
  {
    field: 'truck',
    label: 'Truck',
    valueGetter: (row) => row.truck?.unitNumber ?? '—',
  },
  {
    field: 'driver',
    label: 'Driver',
    valueGetter: (row) =>
      row.driver?.name ||
      [row.driver?.firstName, row.driver?.lastName].filter(Boolean).join(' ') ||
      '—',
  },
  { field: 'startDate', label: 'Start', type: 'date' },
  { field: 'endDate', label: 'End', type: 'date' },
  {
    field: 'loadCount',
    label: 'Loads',
    type: 'number',
    valueGetter: (row) => row.loadCount ?? 0,
  },
  {
    field: 'totalMiles',
    label: 'Total mi',
    type: 'number',
    valueGetter: (row) => row.financials?.totalMiles ?? null,
  },
  {
    field: 'margin',
    label: 'Trip Margin',
    type: 'money',
    valueGetter: (row) => row.financials?.margin ?? 0,
  },
  { field: 'status', label: 'Status', type: 'status' },
];

// EXPENSES
export const expenseColumns: Column[] = [
  {
    field: 'description',
    idField: 'id',
    label: 'Expense',
    type: 'link',
    route: '/expenses',
    valueGetter: (row) => row.description?.trim() || row.category?.name || 'Expense',
  },
  { field: 'date', label: 'Date', type: 'date' },
  {
    field: 'category',
    label: 'Category',
    valueGetter: (row) => row.category?.name ?? '—',
  },
  {
    field: 'vendor',
    label: 'Vendor',
    valueGetter: (row) => row.vendor?.name ?? '—',
  },
  {
    field: 'load',
    idField: 'loadId',
    label: 'Load',
    type: 'link',
    route: '/loads',
    valueGetter: (row) => row.load?.loadNumber ?? '—',
  },
  {
    field: 'trip',
    idField: 'tripId',
    label: 'Trip',
    type: 'link',
    route: '/trips',
    valueGetter: (row) => row.trip?.tripNumber ?? '—',
  },
  {
    field: 'truck',
    label: 'Equipment',
    valueGetter: (row) => row.truck?.unitNumber ?? row.trailer?.unitNumber ?? '—',
  },
  { field: 'amount', label: 'Amount', type: 'money' },
  { field: 'paidBy', label: 'Paid by', type: 'status' },
  {
    field: 'status',
    label: 'Status',
    type: 'status',
    valueGetter: () => 'RECORDED',
  },
];

// FUEL
export const fuelColumns: Column[] = [
  {
    field: 'status',
    label: 'Status',
    type: 'status',
    valueGetter: () => 'RECORDED',
  },
  {
    field: 'date',
    idField: 'id',
    label: 'Date',
    type: 'link',
    route: '/fuel',
  },
  {
    field: 'truck',
    label: 'Truck',
    valueGetter: (row) => row.truck?.unitNumber ?? '—',
  },
  {
    field: 'driver',
    label: 'Driver',
    valueGetter: (row) =>
      row.driver?.name ||
      [row.driver?.firstName, row.driver?.lastName].filter(Boolean).join(' ') ||
      '—',
  },
  {
    field: 'trip',
    idField: 'tripId',
    label: 'Trip',
    type: 'link',
    route: '/trips',
    valueGetter: (row) => row.trip?.tripNumber ?? '—',
  },
  {
    field: 'location',
    label: 'Location',
    valueGetter: (row) => `${row.city ?? '—'}, ${row.state || 'State missing'}`,
  },
  {
    field: 'vendor',
    label: 'Vendor',
    valueGetter: (row) => row.vendor?.name ?? '—',
  },
  { field: 'gallons', label: 'Gallons', type: 'number' },
  { field: 'pricePerGallon', label: '$/gal', type: 'money' },
  { field: 'totalAmount', label: 'Total', type: 'money' },
  { field: 'odometer', label: 'Odometer', type: 'number' },
];

// INVOICES
export const invoiceColumns: Column[] = [
  {
    field: 'invoiceNumber',
    idField: 'id',
    label: 'Invoice',
    type: 'link',
    route: '/invoices',
  },
  {
    field: 'customer',
    label: 'Customer',
    valueGetter: (row) => row.customer?.name ?? '—',
  },
  { field: 'invoiceDate', label: 'Invoice date', type: 'date' },
  { field: 'dueDate', label: 'Due date', type: 'date' },
  { field: 'total', label: 'Total', type: 'money' },
  {
    field: 'paid',
    label: 'Paid',
    type: 'money',
    valueGetter: (row) => Number(row.paidAmount ?? 0),
  },
  {
    field: 'balance',
    label: 'Remaining',
    type: 'money',
    valueGetter: (row) => Number(row.balance ?? 0),
  },
  { field: 'status', label: 'Status', type: 'status' },
];

// MAINTENANCE
export const maintenanceColumns: Column[] = [
  { field: 'serviceType', label: 'Service', type: 'link', idField: 'id', route: '/maintenance' },
  { field: 'serviceDate', label: 'Date', type: 'date' },
  {
    field: 'equipment',
    label: 'Equipment',
    valueGetter: (row) => row.truck?.unitNumber ?? row.trailer?.unitNumber ?? '—',
  },
  {
    field: 'vendor',
    label: 'Vendor',
    valueGetter: (row) => row.vendor?.name ?? '—',
  },
  { field: 'odometer', label: 'Odometer', type: 'number' },
  { field: 'cost', label: 'Cost', type: 'money' },
  {
    field: 'expenses',
    label: 'Expenses',
    type: 'number',
    valueGetter: (row) => row.expenses?.length ?? 0,
  },
];

// LOADS
export const loadColumns: Column[] = [
  {
    field: 'loadNumber',
    label: 'Load #',
    idField: 'id',
    type: 'link',
    route: '/loads',
  },
  {
    field: 'customer.name',
    label: 'Customer',
    idField: 'customerId',
    type: 'link',
    route: '/customers',
  },
  {
    field: 'origin',
    label: 'Origin',
    valueGetter: (row) => {
      const first = [...(row.loadStop_load ?? [])].sort((a, b) => a.sequence - b.sequence)[0];

      return first ? `${first.city}, ${first.state}` : 'Route not set';
    },
  },
  {
    field: 'destination',
    label: 'Destination',
    valueGetter: (row) => {
      const last = [...(row.loadStop_load ?? [])].sort((a, b) => a.sequence - b.sequence).at(-1);

      return last ? `${last.city}, ${last.state}` : 'Route not set';
    },
  },
  { field: 'rate', label: 'Rate', type: 'money' },
  {
    field: 'miles',
    label: 'Est. miles',
    type: 'number',
    valueGetter: (row) => Number(row.estimatedRouteMiles ?? 0),
  },
  { field: 'rpm', label: 'Est. RPM', type: 'money' },
  { field: 'status', label: 'Status', type: 'status' },
  {
    label: 'Dispatch',
    field: 'dispatch',
    idField: 'assignment.tripId',
    type: 'link',
    route: '/trips',
    valueGetter: (row) => row.assignment?.trip?.tripNumber ?? '',
  },
];

export const customerColumns: Column[] = [
  { field: 'name', label: 'Customer', type: 'link', route: '/customers', idField: 'id' },
  { field: 'type', label: 'Type', type: 'status' },
  { field: 'mcNumber', label: 'MC #' },
  {
    field: 'loads',
    label: 'Loads',
    type: 'number',
    valueGetter: (row) => row.financials?.loads ?? 0,
  },
  {
    field: 'revenue',
    label: 'Revenue',
    type: 'money',
    valueGetter: (row) => row.financials?.revenue ?? 0,
  },
  {
    field: 'outstanding',
    label: 'Outstanding',
    type: 'money',
    valueGetter: (row) => row.financials?.outstanding ?? 0,
  },
  { field: 'status', label: 'Status', type: 'status' },
];

export const vendorColumns: Column[] = [
  { field: 'name', label: 'Vendor', type: 'link', route: '/vendors', idField: 'id' },
  { field: 'type', label: 'Type' },
  { field: 'phone', label: 'Phone' },
  {
    field: 'transactions',
    label: 'Transactions',
    type: 'number',
    valueGetter: (row) => row.financials?.transactions ?? 0,
  },
  {
    field: 'spend',
    label: 'Ledger spend',
    type: 'money',
    valueGetter: (row) => row.financials?.spend ?? 0,
  },
  { field: 'status', label: 'Status', type: 'status' },
];

// SETTLEMENT
export const settlementColumns: Column[] = [
  {
    field: 'settlementNumber',
    idField: 'id',
    label: 'Settlement #',
    type: 'link',
    route: '/settlements',
  },
  { field: 'driver', label: 'Driver', type: 'link', route: '/drivers', idField: 'driverId' },
  { field: 'period', label: 'Period' },
  { field: 'grossPay', label: 'Load pay', type: 'money' },
  { field: 'reimbursements', label: 'Reimbursements', type: 'money' },
  { field: 'perDiem', label: 'Per diem', type: 'money' },
  { field: 'deductions', label: 'Deductions', type: 'money' },
  { field: 'netPay', label: 'Net pay', type: 'money' },
  { field: 'status', label: 'Status', type: 'status' },
];

// PER DIEMS
export const perDiemColumns: Column<PerDiemEntry>[] = [
  { field: 'date', label: 'Date', type: 'date', valueGetter: (row) => row.date.slice(0, 10) },
  {
    field: 'driver',
    label: 'Driver',
    type: 'link',
    route: '/drivers',
    idField: 'driverId',
    valueGetter: (row) =>
      row.driver?.name ||
      [row.driver?.firstName, row.driver?.lastName].filter(Boolean).join(' ') ||
      '—',
  },
  {
    field: 'trip',
    label: 'Trip',
    type: 'link',
    route: '/trips',
    idField: 'tripId',
    valueGetter: (row) => row.trip?.tripNumber ?? '—',
  },
  {
    field: 'settlement',
    label: 'Settlement',
    type: 'link',
    route: '/settlements',
    idField: 'settlementId',
    valueGetter: (row) => row.settlement?.settlementNumber ?? row.settlementId ?? '—',
  },
  {
    field: 'dayType',
    label: 'Day type',
    valueGetter: (row) => row.dayType.charAt(0) + row.dayType.slice(1).toLowerCase(),
  },
  { field: 'baseRate', label: 'Base rate', type: 'money' },
  { field: 'percentage', label: 'Percentage', valueGetter: (row) => `${row.percentage}%` },
  { field: 'amount', label: 'Amount', type: 'money' },
  { field: 'status', label: 'Status', type: 'status' },
];

// DOCUMENTS
export const documentColumns: Column[] = [
  { field: 'fileName', label: 'Document' },
  { field: 'type', label: 'Type' },
  { field: 'createdAt', label: 'Date', type: 'date' },
  {
    field: 'tripId',
    idField: 'tripId',
    label: 'Trip',
    type: 'link',
    route: '/trips',
  },
  {
    field: 'loadId',
    idField: 'loadId',
    label: 'Load',
    type: 'link',
    route: '/loads',
  },
  { field: 'status', label: 'Status', type: 'status' },
];

// DRIVER

export const driverColumns: Column[] = [
  {
    field: 'name',
    label: 'Driver',
    idField: 'id',
    type: 'link',
    route: '/drivers',
    valueGetter: (row) =>
      row.name || [row.firstName, row.lastName].filter(Boolean).join(' ') || '—',
  },
  { field: 'status', label: 'Status', type: 'status' },
  {
    field: 'engagement',
    label: 'Engagement',
    valueGetter: (row) => row.engagementType ?? '—',
  },
  {
    field: 'currentTruck',
    label: 'Current Truck',
    valueGetter: (row) => row?.currentTrip?.truck?.unitNumber ?? '—',
  },
  {
    field: 'currentTrip',
    label: 'Current Trip',
    idField: 'currentTrip.id',
    type: 'link',
    route: '/trips',
    valueGetter: (row) => row.currentTrip?.tripNumber ?? '—',
  },
  {
    field: 'loadsThisMonth',
    label: 'Loads This Month',
    type: 'number',
    valueGetter: (row) => Number(row.financials?.stats?.loads ?? 0),
  },
  {
    field: 'milesThisMonth',
    label: 'Miles This Month',
    type: 'number',
    valueGetter: (row) => Number(row.financials?.stats?.miles ?? 0),
  },
  {
    field: 'defaultPay',
    label: 'Default Pay',
    valueGetter: (row) => formatPayConfig(row),
  },
  {
    field: 'compliance',
    label: 'Compliance',
    type: 'status',
    // The drivers page supplies compliance using the company's warning period.
    valueGetter: (row) => row.compliance ?? driverCompliance(row).label,
  },
  {
    field: 'availability',
    label: 'Availability',
    valueGetter: (row) =>
      row.currentTrip
        ? `On Trip ${row.currentTrip.tripNumber}`
        : row.status === 'ACTIVE'
          ? 'Available'
          : row.status,
  },
];

function tripDriverName(row: {
  currentTrip?: {
    driver?: { name?: string | null; firstName?: string | null; lastName?: string | null } | null;
  } | null;
}) {
  return (
    row.currentTrip?.driver?.name ||
    [row.currentTrip?.driver?.firstName, row.currentTrip?.driver?.lastName]
      .filter(Boolean)
      .join(' ') ||
    '—'
  );
}

// TRUCKS
export const truckColumns: Column[] = [
  {
    field: 'unitNumber',
    label: 'Truck #',
    idField: 'id',
    type: 'link',
    route: '/trucks',
  },
  { field: 'status', label: 'Status', type: 'status' },
  {
    field: 'model',
    label: 'Truck',
    valueGetter: (row) => [row.year, row.make, row.model].filter(Boolean).join(' ') || '—',
  },
  { field: 'plate', label: 'Plate' },
  { field: 'driver', label: 'Driver', valueGetter: tripDriverName },
  {
    field: 'currentTrip',
    label: 'Current trip',
    idField: 'currentTrip.id',
    type: 'link',
    route: '/trips',
    valueGetter: (row) => row.currentTrip?.tripNumber ?? '—',
  },
  { field: 'currentLocation', label: 'Location' },
  {
    field: 'currentOdometer',
    label: 'Odometer',
    type: 'number',
    valueGetter: (row) => (row.currentOdometer == null ? null : Number(row.currentOdometer)),
  },
  {
    field: 'revenue',
    label: 'Revenue',
    type: 'money',
    valueGetter: (row) => Number(row.financials?.revenue ?? 0),
  },
  {
    field: 'margin',
    label: 'Margin',
    type: 'money',
    valueGetter: (row) => Number(row.financials?.margin ?? 0),
  },
];

// TRAILERS
export const trailerColumns: Column[] = [
  {
    field: 'unitNumber',
    label: 'Trailer #',
    idField: 'id',
    type: 'link',
    route: '/trailers',
  },
  {
    field: 'vin',
    label: 'VIN',
    maxLength: 20,
  },
  {
    field: 'plate',
    label: 'Plate',
  },
  {
    field: 'type',
    label: 'Type',
    valueGetter: (row) =>
      [row.year, row.make, row.model, row.type].filter(Boolean).join(' ') || '—',
  },
  {
    field: 'status',
    label: 'Status',
    type: 'status',
  },
  {
    field: 'truck',
    label: 'Truck',
    valueGetter: (row) => row.currentTrip?.truck?.unitNumber ?? '—',
  },
  {
    field: 'driver',
    label: 'Driver',
    valueGetter: tripDriverName,
  },
  {
    field: 'tripNumber',
    label: 'Current Trip',
    valueGetter: (row) => row.currentTrip?.tripNumber ?? '—',
  },
  {
    field: 'inspectionExpiration',
    label: 'Inspection Expiration',
    type: 'date',
  },
  {
    field: 'inspectionDue',
    label: 'Inspection Due',
    valueGetter: (row) => {
      const expiration = Date.parse(row.inspectionExpiration ?? '');

      return !Number.isNaN(expiration) && expiration <= Date.now() ? 'Yes' : 'No';
    },
  },
  {
    field: 'revenue',
    label: 'Revenue',
    type: 'money',
    valueGetter: (row) => Number(row.financials?.revenue ?? 0),
  },
  {
    field: 'margin',
    label: 'Margin',
    type: 'money',
    valueGetter: (row) => Number(row.financials?.margin ?? 0),
  },
];

export const ResourceColumns: Record<AppRessource, Column[]> = {
  [AppRessource.LOADS]: loadColumns,
  [AppRessource.TRIPS]: tripColumns,
  [AppRessource.TRUCKS]: truckColumns,
  [AppRessource.TRAILERS]: trailerColumns,
  [AppRessource.DRIVERS]: driverColumns,

  [AppRessource.CUSTOMERS]: customerColumns,
  [AppRessource.VENDORS]: vendorColumns,
  [AppRessource.INVOICES]: invoiceColumns,
  [AppRessource.SETTLEMENTS]: settlementColumns,
  [AppRessource.PER_DIEMS]: perDiemColumns,
  [AppRessource.DOCUMENTS]: documentColumns,
  [AppRessource.INBOX]: [],
  [AppRessource.EXPENSES]: expenseColumns,
  [AppRessource.FUEL]: fuelColumns,
  [AppRessource.MAINTENANCE]: maintenanceColumns,
  [AppRessource.PAYMENTS]: [],
  [AppRessource.MAINTENANCE_SCHEDULES]: [],
  [AppRessource.EXPENCE_CATEGORIES]: [],
};
