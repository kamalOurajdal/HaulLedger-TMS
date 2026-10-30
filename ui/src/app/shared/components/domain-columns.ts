import { Column } from './data-table';
export const tripColumns: Column[] = [
  { field: 'tripNumber', idField: 'id', label: 'Trip #', type: 'link', route: '/trips' },
  { field: 'truck', label: 'Truck' },
  { field: 'driver', label: 'Driver' },
  { field: 'startDate', label: 'Start', type: 'date' },
  { field: 'endDate', label: 'End', type: 'date' },
  { field: 'loadCount', label: 'Loads', type: 'number' },
  { field: 'totalMiles', label: 'Total mi', type: 'number' },
  { field: 'margin', label: 'Trip Margin', type: 'money' },
  { field: 'status', label: 'Status', type: 'status' },
];
export const expenseColumns: Column[] = [
  { field: 'description', idField: 'id', label: 'Expense', type: 'link', route: '/expenses' },
  { field: 'date', label: 'Date', type: 'date' },
  { field: 'category', label: 'Category' },
  { field: 'vendor', label: 'Vendor' },
  { field: 'trip', idField: 'tripId', label: 'Trip', type: 'link', route: '/trips' },
  { field: 'truck', label: 'Equipment' },
  { field: 'amount', label: 'Amount', type: 'money' },
  { field: 'paidBy', label: 'Paid by', type: 'status' },
  { field: 'status', label: 'Status', type: 'status' },
];
export const fuelColumns: Column[] = [
  { field: 'status', label: 'Status', type: 'status' },
  { field: 'date', idField: 'id', label: 'Date', type: 'link', route: '/fuel' },
  { field: 'truck', label: 'Truck' },
  { field: 'driver', label: 'Driver' },
  { field: 'trip', idField: 'tripId', label: 'Trip', type: 'link', route: '/trips' },
  { field: 'location', label: 'Location' },
  { field: 'vendor', label: 'Vendor' },
  { field: 'gallons', label: 'Gallons', type: 'number' },
  { field: 'pricePerGallon', label: '$/gal', type: 'money' },
  { field: 'totalAmount', label: 'Total', type: 'money' },
  { field: 'odometer', label: 'Odometer', type: 'number' },
];
export const invoiceColumns: Column[] = [
  { field: 'invoiceNumber', idField: 'id', label: 'Invoice', type: 'link', route: '/invoices' },
  { field: 'customer', label: 'Customer' },
  { field: 'invoiceDate', label: 'Invoice date', type: 'date' },
  { field: 'dueDate', label: 'Due date', type: 'date' },
  { field: 'total', label: 'Total', type: 'money' },
  { field: 'paid', label: 'Paid', type: 'money' },
  { field: 'balance', label: 'Remaining', type: 'money' },
  { field: 'status', label: 'Status', type: 'status' },
];
export const documentColumns: Column[] = [
  { field: 'fileName', label: 'Document' },
  { field: 'type', label: 'Type' },
  { field: 'tripId', idField: 'tripId', label: 'Trip', type: 'link', route: '/trips' },
  { field: 'loadId', idField: 'loadId', label: 'Load', type: 'link', route: '/loads' },
  { field: 'status', label: 'Status', type: 'status' },
];
export const maintenanceColumns: Column[] = [
  { field: 'status', label: 'Status', type: 'status' },
  { field: 'serviceDate', label: 'Date', type: 'date' },
  { field: 'serviceType', label: 'Service' },
  { field: 'equipment', label: 'Equipment' },
  { field: 'vendor', label: 'Vendor' },
  { field: 'odometer', label: 'Odometer', type: 'number' },
  { field: 'cost', label: 'Cost', type: 'money' },
  {
    field: 'expense',
    idField: 'expenseId',
    label: 'Linked expense',
    type: 'link',
    route: '/expenses',
  },
];

export const loadColumns: Column[] = [
  { field: 'loadNumber', label: 'Load #', idField: 'id', type: 'link', route: '/loads' },
  { field: 'customer', label: 'Customer', idField: 'id', type: 'link', route: '/customers', maxLength: 10 },
  { field: 'origin', label: 'Origin' },
  { field: 'destination', label: 'Destination' },
  { field: 'rate', label: 'Rate', type: 'money' },
  { field: 'miles', label: 'Est. miles', type: 'number' },
  { field: 'rpm', label: 'Est. RPM', type: 'money' },
  { field: 'status', label: 'Status', type: 'status' },
  { field: 'dispatch', label: 'Dispatch' },
];
