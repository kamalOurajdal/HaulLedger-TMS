export type ApiRecord = Record<string, any>;

export const resourceKeys: Record<string, string> = {
  fuel: 'fuels',
  'per-diems': 'perDiems',
  'expense-categories': 'expenseCategories',
  'maintenance-schedules': 'schedules',
};

export const collectionKey = (resource: string) => resourceKeys[resource] ?? resource;

export const relations: Record<string, string> = {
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
