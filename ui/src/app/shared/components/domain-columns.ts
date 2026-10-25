import { Column } from './data-table';
export const tripColumns: Column[] = [
  { field: 'tripNumber', idField: 'id', label: 'Trip #', type: 'link', route: '/trips' },
  { field: 'truck', label: 'Truck' },
  { field: 'trailer', label: 'Trailer' },
  { field: 'driver', label: 'Driver' },
  { field: 'startLocation', label: 'Start' },
  { field: 'endLocation', label: 'End' },
  { field: 'loadCount', label: 'Loads', type: 'number' },
  { field: 'loadedMiles', label: 'Loaded mi', type: 'number' },
  { field: 'deadheadMiles', label: 'Deadhead mi', type: 'number' },
  { field: 'totalMiles', label: 'Total mi', type: 'number' },
  { field: 'revenue', label: 'Revenue', type: 'money' },
  { field: 'cost', label: 'Expenses & costs', type: 'money' },
  { field: 'profit', label: 'Profit', type: 'money' },
  { field: 'status', label: 'Status', type: 'status' },
];
export const expenseColumns: Column[] = [
  { field: 'description', idField: 'id', label: 'Expense', type: 'link', route: '/expenses' },
  { field: 'date', label: 'Date', type: 'date' },
  { field: 'category', label: 'Category' },
  { field: 'vendor', label: 'Vendor' },
  { field: 'trip', idField: 'tripId', label: 'Trip', type: 'link', route: '/trips' },
  { field: 'load', idField: 'loadId', label: 'Load', type: 'link', route: '/loads' },
  { field: 'truck', label: 'Equipment' },
  { field: 'amount', label: 'Amount', type: 'money' },
  { field: 'paidByType', label: 'Paid by', type: 'status' },
  { field: 'status', label: 'Status', type: 'status' },
];
export const fuelColumns: Column[] = [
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
  { field: 'name', label: 'Document' },
  { field: 'type', label: 'Type' },
  { field: 'trip', idField: 'tripId', label: 'Trip', type: 'link', route: '/trips' },
  { field: 'load', idField: 'loadId', label: 'Load', type: 'link', route: '/loads' },
  { field: 'status', label: 'Status', type: 'status' },
];
export const maintenanceColumns: Column[] = [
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
