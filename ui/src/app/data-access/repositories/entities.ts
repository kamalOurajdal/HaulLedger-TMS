import { Injectable } from '@angular/core';
import { Repository, MockRepository } from './repository';
import {
  Load,
  LoadStop,
  Trip,
  TripLoad,
  TripStop,
  TripSegment,
  Driver,
  Truck,
  Trailer,
  Expense,
  ExpenseAllocation,
  FuelTransaction,
  Customer,
  Vendor,
  Invoice,
  InvoiceLineItem,
  Payment,
  DriverSettlement,
  SettlementLineItem,
  PerDiemEntry,
  MaintenanceRecord,
  MaintenanceSchedule,
  DocumentRecord,
  ExpenseCategory,
  IFTAQuarter,
  TripJurisdictionMileage,
  InboxItem,
  User,
} from '../../domain/models/models';
import * as seed from '../mock/seed';
@Injectable({ providedIn: 'root', useFactory: () => new MockLoadRepository() })
export abstract class LoadRepository extends Repository<Load> {}
export class MockLoadRepository extends MockRepository<Load> {
  constructor() {
    super(seed.loads);
  }
}
@Injectable({ providedIn: 'root', useFactory: () => new MockLoadStopRepository() })
export abstract class LoadStopRepository extends Repository<LoadStop> {}
export class MockLoadStopRepository extends MockRepository<LoadStop> {
  constructor() {
    super(seed.loadStops);
  }
}
@Injectable({ providedIn: 'root', useFactory: () => new MockTripRepository() })
export abstract class TripRepository extends Repository<Trip> {}
export class MockTripRepository extends MockRepository<Trip> {
  constructor() {
    super(seed.trips);
  }
}
@Injectable({ providedIn: 'root', useFactory: () => new MockTripLoadRepository() })
export abstract class TripLoadRepository extends Repository<TripLoad> {}
export class MockTripLoadRepository extends MockRepository<TripLoad> {
  constructor() {
    super(seed.tripLoads);
  }
}
@Injectable({ providedIn: 'root', useFactory: () => new MockTripStopRepository() })
export abstract class TripStopRepository extends Repository<TripStop> {}
export class MockTripStopRepository extends MockRepository<TripStop> {
  constructor() {
    super(seed.tripStops);
  }
}
@Injectable({ providedIn: 'root', useFactory: () => new MockTripSegmentRepository() })
export abstract class TripSegmentRepository extends Repository<TripSegment> {}
export class MockTripSegmentRepository extends MockRepository<TripSegment> {
  constructor() {
    super(seed.tripSegments);
  }
}
@Injectable({ providedIn: 'root', useFactory: () => new MockDriverRepository() })
export abstract class DriverRepository extends Repository<Driver> {}
export class MockDriverRepository extends MockRepository<Driver> {
  constructor() {
    super(seed.drivers);
  }
}
@Injectable({ providedIn: 'root', useFactory: () => new MockTruckRepository() })
export abstract class TruckRepository extends Repository<Truck> {}
export class MockTruckRepository extends MockRepository<Truck> {
  constructor() {
    super(seed.trucks);
  }
}
@Injectable({ providedIn: 'root', useFactory: () => new MockTrailerRepository() })
export abstract class TrailerRepository extends Repository<Trailer> {}
export class MockTrailerRepository extends MockRepository<Trailer> {
  constructor() {
    super(seed.trailers);
  }
}
@Injectable({ providedIn: 'root', useFactory: () => new MockExpenseRepository() })
export abstract class ExpenseRepository extends Repository<Expense> {}
export class MockExpenseRepository extends MockRepository<Expense> {
  constructor() {
    super(seed.expenses);
  }
}
@Injectable({ providedIn: 'root', useFactory: () => new MockExpenseAllocationRepository() })
export abstract class ExpenseAllocationRepository extends Repository<ExpenseAllocation> {}
export class MockExpenseAllocationRepository extends MockRepository<ExpenseAllocation> {
  constructor() {
    super(seed.allocations);
  }
}
@Injectable({ providedIn: 'root', useFactory: () => new MockFuelRepository() })
export abstract class FuelRepository extends Repository<FuelTransaction> {}
export class MockFuelRepository extends MockRepository<FuelTransaction> {
  constructor() {
    super(seed.fuels);
  }
}
@Injectable({ providedIn: 'root', useFactory: () => new MockCustomerRepository() })
export abstract class CustomerRepository extends Repository<Customer> {}
export class MockCustomerRepository extends MockRepository<Customer> {
  constructor() {
    super(seed.customers);
  }
}
@Injectable({ providedIn: 'root', useFactory: () => new MockVendorRepository() })
export abstract class VendorRepository extends Repository<Vendor> {}
export class MockVendorRepository extends MockRepository<Vendor> {
  constructor() {
    super(seed.vendors);
  }
}
@Injectable({ providedIn: 'root', useFactory: () => new MockInvoiceRepository() })
export abstract class InvoiceRepository extends Repository<Invoice> {}
export class MockInvoiceRepository extends MockRepository<Invoice> {
  constructor() {
    super(seed.invoices);
  }
}
@Injectable({ providedIn: 'root', useFactory: () => new MockInvoiceLineItemRepository() })
export abstract class InvoiceLineItemRepository extends Repository<InvoiceLineItem> {}
export class MockInvoiceLineItemRepository extends MockRepository<InvoiceLineItem> {
  constructor() {
    super(seed.invoiceLines);
  }
}
@Injectable({ providedIn: 'root', useFactory: () => new MockPaymentRepository() })
export abstract class PaymentRepository extends Repository<Payment> {}
export class MockPaymentRepository extends MockRepository<Payment> {
  constructor() {
    super(seed.payments);
  }
}
@Injectable({ providedIn: 'root', useFactory: () => new MockSettlementRepository() })
export abstract class SettlementRepository extends Repository<DriverSettlement> {}
export class MockSettlementRepository extends MockRepository<DriverSettlement> {
  constructor() {
    super(seed.settlements);
  }
}
@Injectable({ providedIn: 'root', useFactory: () => new MockSettlementLineItemRepository() })
export abstract class SettlementLineItemRepository extends Repository<SettlementLineItem> {}
export class MockSettlementLineItemRepository extends MockRepository<SettlementLineItem> {
  constructor() {
    super(seed.settlementLines);
  }
}
@Injectable({ providedIn: 'root', useFactory: () => new MockPerDiemRepository() })
export abstract class PerDiemRepository extends Repository<PerDiemEntry> {}
export class MockPerDiemRepository extends MockRepository<PerDiemEntry> {
  constructor() {
    super(seed.perDiems);
  }
}
@Injectable({ providedIn: 'root', useFactory: () => new MockMaintenanceRepository() })
export abstract class MaintenanceRepository extends Repository<MaintenanceRecord> {}
export class MockMaintenanceRepository extends MockRepository<MaintenanceRecord> {
  constructor() {
    super(seed.maintenance);
  }
}
@Injectable({ providedIn: 'root', useFactory: () => new MockMaintenanceScheduleRepository() })
export abstract class MaintenanceScheduleRepository extends Repository<MaintenanceSchedule> {}
export class MockMaintenanceScheduleRepository extends MockRepository<MaintenanceSchedule> {
  constructor() {
    super(seed.schedules);
  }
}
@Injectable({ providedIn: 'root', useFactory: () => new MockDocumentRecordRepository() })
export abstract class DocumentRecordRepository extends Repository<DocumentRecord> {}
export class MockDocumentRecordRepository extends MockRepository<DocumentRecord> {
  constructor() {
    super(seed.documents);
  }
}
@Injectable({ providedIn: 'root', useFactory: () => new MockExpenseCategoryRepository() })
export abstract class ExpenseCategoryRepository extends Repository<ExpenseCategory> {}
export class MockExpenseCategoryRepository extends MockRepository<ExpenseCategory> {
  constructor() {
    super(seed.expenseCategories);
  }
}
@Injectable({ providedIn: 'root', useFactory: () => new MockIFTAQuarterRepository() })
export abstract class IFTAQuarterRepository extends Repository<IFTAQuarter> {}
export class MockIFTAQuarterRepository extends MockRepository<IFTAQuarter> {
  constructor() {
    super(seed.iftaQuarters);
  }
}
@Injectable({ providedIn: 'root', useFactory: () => new MockTripJurisdictionMileageRepository() })
export abstract class TripJurisdictionMileageRepository extends Repository<TripJurisdictionMileage> {}
export class MockTripJurisdictionMileageRepository extends MockRepository<TripJurisdictionMileage> {
  constructor() {
    super(seed.jurisdictionMiles);
  }
}
@Injectable({ providedIn: 'root', useFactory: () => new MockInboxItemRepository() })
export abstract class InboxItemRepository extends Repository<InboxItem> {}
export class MockInboxItemRepository extends MockRepository<InboxItem> {
  constructor() {
    super(seed.mockInbox);
  }
}
@Injectable({ providedIn: 'root', useFactory: () => new MockUserRepository() })
export abstract class UserRepository extends Repository<User> {}
export class MockUserRepository extends MockRepository<User> {
  constructor() {
    super(seed.users);
  }
}
