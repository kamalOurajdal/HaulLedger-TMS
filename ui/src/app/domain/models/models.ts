import { DriverAdjustmentStatus, DriverAdjustmentType } from './domain';
export * from './domain';
import { Load, LoadStop, Trip, TripLoad } from './domain';
export interface Truck {
  vin?: string;
  year?: number;
  make?: string;
  plateNumber?: string;
  state?: string;
  registrationExpiration?: string;
  inspectionExpiration?: string;
  insuranceExpiration?: string;
  id: string;
  companyId?: string;
  name: string;
  model: string;
  status: string;
  location: string;
  mpg: number;
  maintenance: number;
  odometer: number;
}
export interface Expense {
  allocationMethod?: import('./domain').AllocationMethod;
  id: string;
  companyId: string;
  categoryId: string;
  subcategoryId?: string;
  amount: number;
  date: string;
  vendorId?: string;
  truckId?: string;
  trailerId?: string;
  tripId?: string;
  loadId?: string;
  driverId?: string;
  description: string;
  receiptDocumentId?: string;
  paidByType: 'COMPANY' | 'DRIVER' | 'OTHER';
  paidByDriverId?: string;
  driverAdjustmentType: DriverAdjustmentType;
  driverAdjustmentPercent: number;
  driverAdjustmentAmount: number;
  driverAdjustmentStatus: DriverAdjustmentStatus;
  status: string;
}
export interface DocumentRecord {
  id: string;
  companyId?: string;
  name: string;
  type: string;
  date: string;
  load: string;
  truck: string;
  amount: number;
  status: string;
  vendor: string;
  tripId?: string;
  loadId?: string;
  truckId?: string;
  trailerId?: string;
  driverId?: string;
  customerId?: string;
  vendorId?: string;
  invoiceId?: string;
  expirationDate?: string;
}
export interface MaintenanceRecord {
  id: string;
  companyId: string;
  truckId?: string;
  trailerId?: string;
  serviceType: string;
  description: string;
  serviceDate: string;
  odometer: number;
  cost: number;
  nextDueMiles?: number;
  nextDueDate?: string;
  vendorId: string;
  expenseId: string;
  documentId?: string;
  date: string;
  truck: string;
  service: string;
  vendor: string;
  due: string;
  remaining: string;
  status: string;
}
export type Maintenance = MaintenanceRecord;
export interface InboxItem {
  id: string;
  title: string;
  category: string;
  source: 'Telegram' | 'Email' | 'Upload' | 'Manual';
  extraction?: import('./domain').ExtractionField[];
  time: string;
  body: string;
  status: string;
}
export interface Field {
  key: string;
  label: string;
  type?: string;
  required?: boolean;
  options?: string[];
  value?: string | number | boolean;
}

export type { LoadView, ExpenseView, TruckView } from '../../shared/types/view-models';
