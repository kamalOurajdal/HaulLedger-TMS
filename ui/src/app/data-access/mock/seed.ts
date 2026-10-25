import {
  COMPANY_ID,
  Company,
  User,
  Truck,
  Driver,
  Trailer,
  Customer,
  Vendor,
  ExpenseCategory,
  Load,
  LoadStop,
  Trip,
  TripLoad,
  TripStop,
  TripSegment,
  Expense,
  ExpenseAllocation,
  FuelTransaction,
  MaintenanceRecord,
  MaintenanceSchedule,
  DocumentRecord,
  Invoice,
  InvoiceLineItem,
  Payment,
  DriverSettlement,
  SettlementLineItem,
  PerDiemEntry,
  IFTAQuarter,
  TripJurisdictionMileage,
} from '../../domain/models/models';
import { mockTrucks, mockInbox } from './legacy-fixtures';
import { hydrateDriver } from '../../core/utils/driver';
import { buildTripSegments, parseLocation, calculateTripMiles } from '../../domain/utils/route';
import { allocateExpense, calculateSettlement } from '../../domain/utils/finance';
import { money } from '../../domain/utils/money';
export { mockInbox };
for (const item of mockInbox) {
  const fields =
    item.category === 'Load Offers'
      ? {
          origin: 'Chicago, IL',
          destination: 'Dallas, TX',
          customer: 'TQL',
          rate: '2950',
          miles: '922',
        }
      : item.category === 'Receipts'
        ? {
            vendor: 'Love’s Travel Stop',
            city: 'Memphis',
            state: 'TN',
            gallons: '112.4',
            amount: '392.28',
          }
        : { document: item.title, load: 'HL-1058' };
  item.extraction = Object.entries(fields).map(([field, value], i) => ({
    field,
    value,
    confidence: i === 0 ? 0.86 : 0.97,
    confirmed: item.status === 'Processed',
  }));
}
export const company: Company = {
  id: COMPANY_ID,
  name: 'Summit Transport LLC',
  dotNumber: '2841257',
  mcNumber: '948210',
  email: 'dispatch@example.com',
  address: '1250 Commerce Blvd, Dallas, TX',
};
export const users: User[] = [
  {
    id: 'user-owner',
    companyId: COMPANY_ID,
    firstName: 'James',
    lastName: 'Mitchell',
    email: 'owner@example.com',
    phone: '',
    role: 'Owner',
    isActive: true,
  },
];
export const trucks: Truck[] = Array.from({ length: 6 }, (_, i) => ({
  model: mockTrucks[i % mockTrucks.length].model,
  mpg: mockTrucks[i % mockTrucks.length].mpg,
  maintenance: 5000,
  odometer: mockTrucks[i % mockTrucks.length].odometer,
  id: `0${i + 1}`,
  name: `Truck 0${i + 1}`,
  companyId: COMPANY_ID,
  status: 'Available',
  location: i === 0 ? 'Milwaukee, WI' : 'Dallas, TX',
  vin: `1FUJGLDR${i}NL123456`,
  year: 2023,
  make: 'Freightliner',
  plateNumber: `TX-${7000 + i}`,
  state: 'TX',
  registrationExpiration: '2027-04-30',
  inspectionExpiration: '2027-02-28',
  insuranceExpiration: '2027-05-30',
}));
export const drivers: Driver[] = [
  hydrateDriver({
    id: '1',
    companyId: COMPANY_ID,
    fullName: 'John Miller',
    initials: '',
    phone: '(214) 555-0142',
    email: 'john.miller@example.com',
    employeeNumber: 'DR-001',
    status: 'ACTIVE',
    hireDate: '2021-03-12',
    homeLocation: { city: 'Dallas', state: 'TX', zip: '75201' },
    notes: 'Preferred lanes through the Midwest. Confirm appointment windows before dispatch.',
    license: {
      licenseNumber: 'TX-4829173',
      state: 'TX',
      expirationDate: '2027-03-18',
      endorsements: ['HAZMAT', 'TANKER'],
      medicalCardExpiration: '2027-06-01',
    },
    payConfig: { method: 'PER_MILE', rate: 0.65, currency: 'USD' },
    perDiemConfig: { enabled: true, policyMode: 'COMPANY_DEFAULT' },
    expensePolicy: { defaultReimbursementPercent: 100, defaultDeductionPercent: 100 },
    emergencyContact: { name: 'Lisa Miller', relationship: 'Spouse', phone: '(214) 555-0190' },
    createdAt: '2021-03-12T09:00:00',
    updatedAt: '2026-10-18T12:00:00',
  }),
  hydrateDriver({
    id: '2',
    companyId: COMPANY_ID,
    fullName: 'Robert Davis',
    initials: '',
    phone: '(713) 555-0164',
    email: 'robert.davis@example.com',
    employeeNumber: 'DR-002',
    status: 'ACTIVE',
    hireDate: '2022-01-08',
    homeLocation: { city: 'Houston', state: 'TX' },
    license: {
      licenseNumber: 'TX-7712048',
      state: 'TX',
      expirationDate: '2026-11-07',
      endorsements: ['TANKER'],
      medicalCardExpiration: '2027-01-15',
    },
    payConfig: { method: 'HOURLY', rate: 28, currency: 'USD' },
    perDiemConfig: { enabled: true, policyMode: 'COMPANY_DEFAULT' },
    expensePolicy: { defaultReimbursementPercent: 100, defaultDeductionPercent: 100 },
    createdAt: '2022-01-08T09:00:00',
    updatedAt: '2026-10-16T12:00:00',
  }),
  hydrateDriver({
    id: '3',
    companyId: COMPANY_ID,
    fullName: 'Michael Davis',
    initials: '',
    phone: '(615) 555-0118',
    email: 'michael.davis@example.com',
    employeeNumber: 'DR-003',
    status: 'ACTIVE',
    hireDate: '2020-08-21',
    homeLocation: { city: 'Nashville', state: 'TN' },
    license: {
      licenseNumber: 'TN-3391840',
      state: 'TN',
      expirationDate: '2027-08-12',
      endorsements: ['HAZMAT', 'DOUBLE_TRIPLE'],
      medicalCardExpiration: '2026-12-02',
    },
    payConfig: { method: 'PERCENTAGE_OF_LOAD', rate: 30, currency: 'USD' },
    perDiemConfig: { enabled: false, policyMode: 'COMPANY_DEFAULT' },
    expensePolicy: { defaultReimbursementPercent: 100, defaultDeductionPercent: 80 },
    emergencyContact: { name: 'Andrea Davis', relationship: 'Sister', phone: '(615) 555-0177' },
    createdAt: '2020-08-21T09:00:00',
    updatedAt: '2026-10-12T12:00:00',
  }),
  hydrateDriver({
    id: '4',
    companyId: COMPANY_ID,
    fullName: 'David Wilson',
    initials: '',
    phone: '(602) 555-0133',
    email: 'david.wilson@example.com',
    employeeNumber: 'DR-004',
    status: 'ACTIVE',
    hireDate: '2023-05-02',
    homeLocation: { city: 'Phoenix', state: 'AZ' },
    license: {
      licenseNumber: 'AZ-5519022',
      state: 'AZ',
      expirationDate: '2028-01-20',
      endorsements: [],
      medicalCardExpiration: '2027-04-30',
    },
    payConfig: { method: 'FLAT_PER_LOAD', rate: 500, currency: 'USD' },
    perDiemConfig: { enabled: true, policyMode: 'COMPANY_DEFAULT' },
    expensePolicy: { defaultReimbursementPercent: 100, defaultDeductionPercent: 100 },
    createdAt: '2023-05-02T09:00:00',
    updatedAt: '2026-10-10T12:00:00',
  }),
  hydrateDriver({
    id: '5',
    companyId: COMPANY_ID,
    fullName: 'Marcus Bennett',
    initials: '',
    phone: '(214) 555-0188',
    email: 'marcus.bennett@example.com',
    employeeNumber: 'DR-005',
    status: 'ACTIVE',
    hireDate: '2024-02-14',
    homeLocation: { city: 'Fort Worth', state: 'TX' },
    license: {
      licenseNumber: 'TX-9021147',
      state: 'TX',
      expirationDate: '2027-09-01',
      endorsements: ['TANKER'],
      medicalCardExpiration: '2027-03-01',
    },
    payConfig: { method: 'PERCENTAGE_OF_LOAD', rate: 25, currency: 'USD' },
    perDiemConfig: { enabled: true, policyMode: 'COMPANY_DEFAULT' },
    expensePolicy: { defaultReimbursementPercent: 100, defaultDeductionPercent: 100 },
    createdAt: '2024-02-14T09:00:00',
    updatedAt: '2026-10-08T12:00:00',
  }),
  hydrateDriver({
    id: '6',
    companyId: COMPANY_ID,
    fullName: 'Sarah Johnson',
    initials: '',
    phone: '(469) 555-0126',
    email: 'sarah.johnson@example.com',
    employeeNumber: 'DR-006',
    status: 'ACTIVE',
    hireDate: '2025-06-18',
    homeLocation: { city: 'Plano', state: 'TX' },
    license: {
      licenseNumber: 'TX-6610983',
      state: 'TX',
      expirationDate: '2028-06-18',
      endorsements: ['HAZMAT'],
      medicalCardExpiration: '2027-06-18',
    },
    payConfig: { method: 'PERCENTAGE_OF_LOAD', rate: 25, currency: 'USD' },
    perDiemConfig: { enabled: true, policyMode: 'COMPANY_DEFAULT' },
    expensePolicy: { defaultReimbursementPercent: 100, defaultDeductionPercent: 100 },
    emergencyContact: { name: 'James Johnson', relationship: 'Brother', phone: '(469) 555-0144' },
    createdAt: '2025-06-18T09:00:00',
    updatedAt: '2026-10-05T12:00:00',
  }),
  hydrateDriver({
    id: '7',
    companyId: COMPANY_ID,
    fullName: 'Robert Wilson',
    initials: '',
    phone: '(210) 555-0172',
    email: 'robert.wilson@example.com',
    employeeNumber: 'DR-007',
    status: 'ON_LEAVE',
    hireDate: '2019-11-04',
    homeLocation: { city: 'San Antonio', state: 'TX' },
    notes: 'On leave through the end of October. Do not dispatch.',
    license: {
      licenseNumber: 'TX-2201984',
      state: 'TX',
      expirationDate: '2026-10-05',
      endorsements: [],
      medicalCardExpiration: '2026-09-20',
    },
    payConfig: { method: 'SALARY', rate: 1450, currency: 'USD', salaryPeriod: 'WEEKLY' },
    perDiemConfig: { enabled: false, policyMode: 'COMPANY_DEFAULT' },
    expensePolicy: { defaultReimbursementPercent: 100, defaultDeductionPercent: 100 },
    createdAt: '2019-11-04T09:00:00',
    updatedAt: '2026-10-01T12:00:00',
  }),
];
drivers.push(
  hydrateDriver({
    ...drivers[1],
    id: '8',
    fullName: 'Alex Morgan',
    initials: 'AM',
    employeeNumber: 'DR-008',
    status: 'ACTIVE',
  }),
);
export const trailers: Trailer[] = Array.from({ length: 8 }, (_, i) => ({
  id: `TR-${8 + i}`,
  companyId: COMPANY_ID,
  unitNumber: `Trailer ${String(8 + i).padStart(2, '0')}`,
  type: ['Dry Van', 'Reefer', 'Flatbed'][i % 3],
  vin: `1JJV532D${i}NL82654${i}`,
  plateNumber: `TX-TR${880 + i}`,
  year: 2021 + (i % 4),
  make: 'Wabash',
  model: 'DuraPlate',
  status: i === 2 ? 'Maintenance' : 'Available',
  registrationExpiration: '2027-04-30',
  inspectionExpiration: i === 2 ? '2026-10-10' : '2027-02-28',
}));
export const customers: Customer[] = [
  'TQL',
  'C.H. Robinson',
  'Echo Global Logistics',
  'RXO',
  'J.B. Hunt',
  'Coyote Logistics',
  'Lone Star Produce',
  'Heartland Manufacturing',
  'Pacific Freight Forwarders',
  'Summit Retail Group',
  'Great Lakes Foods',
  'Midwest Steel',
  'Prairie Distribution',
  'Lakefront Supply',
  'Cedar Wholesale',
].map((name, i) => ({
  id: `C-${String(i + 1).padStart(3, '0')}`,
  companyId: COMPANY_ID,
  name,
  type: i < 6 ? 'BROKER' : 'SHIPPER',
  contactName: 'Dispatch team',
  phone: '(214) 555-0101',
  email: `billing${i + 1}@example.com`,
  billingAddress: '120 Commerce Blvd, Dallas, TX',
  paymentTermsDays: 30,
  creditLimit: 25000,
  status: 'Active',
  mcNumber: String(392145 + i * 13071),
  createdAt: '2026-01-01',
  updatedAt: '2026-10-01',
}));
export const vendors: Vendor[] = [
  'Love’s Travel Stop',
  'Pilot Flying J',
  'TA Truck Service',
  'CAT Scale',
  'Progressive Commercial',
  'Southern Tire Mart',
  'Illinois Tollway',
  'Park My Truck',
  'HaulLedger',
  'Capstone Logistics',
  'Daimler Truck Financial',
  'Premier Trailer Leasing',
  'OTR Solutions',
  'FleetCare Inspection',
  'Fleet Supplies',
  'Speedco',
  'Blue Beacon',
  'Travel Plaza',
  'Roadside Service',
  'Truck Parts Depot',
].map((name, i) => ({
  id: `V-${String(i + 1).padStart(3, '0')}`,
  companyId: COMPANY_ID,
  name,
  type: i < 2 ? 'Fuel' : i === 2 ? 'Maintenance' : 'Other',
  phone: '(800) 555-0120',
  email: `service${i + 1}@example.com`,
  address: 'Dallas, TX',
  status: 'Active',
  createdAt: '2026-01-01',
  updatedAt: '2026-10-01',
}));
const categoryNames = [
  'Fuel',
  'Maintenance',
  'Tires',
  'Tolls',
  'Parking',
  'Scale',
  'Lumper',
  'Insurance',
  'Truck Payment',
  'Trailer Payment',
  'Driver Pay',
  'Dispatch',
  'Factoring',
  'Permits',
  'Software',
  'Other',
  'Driver Expenses',
];
export const expenseCategories: ExpenseCategory[] = categoryNames.map((name, i) => ({
  id: 'CAT-' + name.toUpperCase().replaceAll(' ', '_'),
  companyId: COMPANY_ID,
  name,
  systemKey: name.toUpperCase().replaceAll(' ', '_'),
  isSystem: true,
  isActive: true,
  sortOrder: i,
}));
expenseCategories.push(
  ...['Diesel', 'DEF'].map((name, i) => ({
    id: `CAT-FUEL-${i}`,
    companyId: COMPANY_ID,
    name,
    systemKey: 'FUEL',
    parentId: 'CAT-FUEL',
    isSystem: true,
    isActive: true,
    sortOrder: i,
  })),
);
expenseCategories.push(
  ...['Oil Change', 'Brake Inspection', 'Tire Rotation', 'Engine Service', 'Electrical Repair'].map(
    (name, i) => ({
      id: `CAT-MAINT-${i}`,
      companyId: COMPANY_ID,
      name,
      systemKey: 'MAINTENANCE',
      parentId: 'CAT-MAINTENANCE',
      isSystem: true,
      isActive: true,
      sortOrder: i,
    }),
  ),
);
const legacyIds = [
  'HL-1058',
  'HL-1057',
  'HL-1056',
  'HL-1055',
  'HL-1054',
  'HL-1053',
  'HL-1052',
  'HL-1051',
  'HL-1050',
  'HL-1049',
  'HL-101',
  'HL-102',
  'HL-104',
  'HL-105',
  'HL-106',
  'HL-107',
  'HL-108',
  'HL-109',
  'HL-110',
  'HL-111',
  'HL-1030',
  'HL-1031',
  'HL-103',
  'HL-1061',
  'HL-1062',
];
export const loads: Load[] = legacyIds.map((id, i) => ({
  id,
  companyId: COMPANY_ID,
  loadNumber: id,
  customerId: customers[i % 15].id,
  customerLoadNumber: `CUS-${8100 + i}`,
  referenceNumber: `REF-${9200 + i}`,
  rate: 1800 + i * 115,
  commodity: i % 2 ? 'Consumer goods' : 'Packaged food',
  weight: 38000,
  equipmentRequired: 'Dry Van',
  estimatedRouteMiles: 450 + i * 12,
  status: i < 20 ? 'INVOICED' : i < 22 ? 'DISPATCHED' : 'AVAILABLE',
  notes: 'Confirm appointment references at each stop.',
  createdAt: '2026-10-01T09:00:00Z',
  updatedAt: '2026-10-20T16:00:00Z',
}));
export const loadStops: LoadStop[] = loads.flatMap((load, i) => {
  const locations =
    i === 20
      ? ['Chicago, IL', 'Detroit, MI']
      : i === 21
        ? ['Gary, IN', 'Cleveland, OH']
        : i === 2
          ? ['Dallas, TX', 'Houston, TX', 'Houston, TX', 'Dallas, TX']
          : i === 0
            ? ['Chicago, IL', 'Indianapolis, IN', 'Columbus, OH']
            : ['Dallas, TX', 'Tulsa, OK'];
  return locations.map((label, j) => ({
    id: `LS-${i + 1}-${j + 1}`,
    loadId: load.id,
    sequence: j + 1,
    type:
      i === 2
        ? j % 2
          ? 'DELIVERY'
          : 'PICKUP'
        : j === 0
          ? 'PICKUP'
          : j === locations.length - 1
            ? 'DELIVERY'
            : 'STOP',
    ...parseLocation(label),
    facilityName: j === 0 ? 'Distribution center' : 'Receiving warehouse',
    address: `${120 + i * 7 + j} Commerce Blvd`,
    appointmentStart: `2026-10-${i < 20 ? '08' : '23'}T${j === 0 ? '08' : '14'}:00:00`,
    appointmentEnd: `2026-10-${i < 20 ? '08' : '23'}T${j === 0 ? '10' : '16'}:00:00`,
    referenceNumber: `REF-${i}-${j}`,
  }));
});
export const trips: Trip[] = Array.from({ length: 15 }, (_, i) => ({
  id: `T-${100 + i}`,
  companyId: COMPANY_ID,
  tripNumber: `T-${100 + i}`,
  truckId: `0${(i % 6) + 1}`,
  driverId: String((i % 6) + 1),
  trailerId: trailers[i % 8].id,
  startLocation: parseLocation(i === 4 ? 'Milwaukee, WI' : 'Dallas, TX'),
  endLocation: i === 4 ? undefined : parseLocation('Tulsa, OK'),
  startDate: i === 4 ? '2026-10-23' : '2026-10-08',
  endDate: i === 4 ? undefined : '2026-10-09',
  startOdometer: 280000 + i * 1500,
  status: i === 4 ? 'DISPATCHED' : i === 9 ? 'PLANNED' : 'COMPLETED',
  createdAt: '2026-10-01T09:00:00Z',
  updatedAt: '2026-10-20T12:00:00Z',
}));
trips[4] = { ...trips[4], truckId: '01', driverId: '1', trailerId: 'TR-8' };
trips[9] = {
  ...trips[9],
  truckId: '06',
  driverId: '6',
  trailerId: 'TR-15',
  startLocation: parseLocation('Milwaukee, WI'),
  endLocation: undefined,
  endDate: undefined,
  startDate: '2026-10-24',
};
const completedTrips = trips.filter((t) => t.status === 'COMPLETED');
export const tripLoads: TripLoad[] = loads
  .filter((_, i) => i < 22)
  .map((l, i) => ({
    id: `TL-${i + 1}`,
    tripId: i >= 20 ? 'T-104' : completedTrips[i % completedTrips.length].id,
    loadId: l.id,
    sequence: Math.floor(i / completedTrips.length) + 1,
    status: i >= 20 ? 'DISPATCHED' : 'COMPLETED',
    dispatchedAt: '2026-10-03T09:00:00Z',
  }));
export const tripStops: TripStop[] = trips.flatMap((trip) => {
  const own = tripLoads
    .filter((a) => a.tripId === trip.id)
    .flatMap((a) => loadStops.filter((s) => s.loadId === a.loadId));
  if (trip.id === 'T-104')
    own.sort((a, b) => a.sequence - b.sequence || a.loadId.localeCompare(b.loadId));
  const route: TripStop[] = [
    {
      id: trip.id + '-start',
      tripId: trip.id,
      type: 'TRIP_START',
      plannedSequence: 1,
      location: trip.startLocation!,
    },
    ...own.map((s, i): TripStop => ({
      id: `${trip.id}-${s.id}`,
      tripId: trip.id,
      type: 'LOAD_STOP',
      loadStopId: s.id,
      plannedSequence: i + 2,
      location: { city: s.city, state: s.state, address: s.address, facilityName: s.facilityName },
      plannedArrival: s.appointmentStart,
      status: trip.status === 'COMPLETED' ? 'COMPLETED' : 'PLANNED',
    })),
  ];
  if (trip.endLocation)
    route.push({
      id: trip.id + '-end',
      tripId: trip.id,
      type: 'TRIP_END',
      plannedSequence: route.length + 1,
      location: trip.endLocation,
    });
  return route.map((s) =>
    trip.status === 'COMPLETED'
      ? {
          ...s,
          actualSequence: s.plannedSequence,
          actualArrival: '2026-10-08T14:00:00Z',
          status: 'COMPLETED',
        }
      : s,
  );
});
export const tripSegments: TripSegment[] = trips
  .flatMap((trip) =>
    buildTripSegments(
      tripStops.filter((s) => s.tripId === trip.id),
      loadStops,
    ),
  )
  .map((s) =>
    trips.find((t) => t.id === s.tripId)?.status === 'COMPLETED'
      ? { ...s, actualMiles: s.plannedMiles, actualMilesSource: 'MANUAL' }
      : s,
  );
export const expenses: Expense[] = Array.from({ length: 60 }, (_, i) => {
  const fuel = i < 30,
    maintenance = i >= 30 && i < 50,
    trip = fuel ? trips[i % 15] : i >= 50 ? trips[4] : undefined;
  const amount = fuel
    ? money((80 + i * 3.7) * (3.29 + (i % 5) * 0.07))
    : maintenance
      ? [430, 680, 250, 895, 175][i % 5]
      : [40, 71, 125, 890, 79, 1000, 425, 14, 147.5, 65][i - 50];
  const categoryId = fuel
    ? 'CAT-FUEL'
    : maintenance
      ? 'CAT-MAINTENANCE'
      : [
          'CAT-PARKING',
          'CAT-TOLLS',
          'CAT-LUMPER',
          'CAT-INSURANCE',
          'CAT-SOFTWARE',
          'CAT-MAINTENANCE',
          'CAT-TIRES',
          'CAT-SCALE',
          'CAT-DISPATCH',
          'CAT-OTHER',
        ][i - 50];
  const reimburse = i === 50 || i === 0,
    deduct = i === 55;
  return {
    id: `EX-${201 + i}`,
    companyId: COMPANY_ID,
    categoryId,
    amount,
    date: '2026-10-' + String(8 + (i % 12)).padStart(2, '0'),
    vendorId: fuel ? 'V-001' : maintenance ? 'V-003' : 'V-008',
    truckId: trip?.truckId || trucks[i % 6].id,
    tripId: trip?.id,
    driverId: deduct || reimburse ? '1' : trip?.driverId,
    description: fuel
      ? 'Diesel purchase'
      : maintenance
        ? 'Oil Change'
        : deduct
          ? 'Repair recovery'
          : 'Operating expense',
    paidByType: reimburse ? 'DRIVER' : 'COMPANY',
    paidByDriverId: reimburse ? '1' : undefined,
    driverAdjustmentType: reimburse ? 'REIMBURSE' : deduct ? 'DEDUCT' : 'NONE',
    driverAdjustmentPercent: deduct ? 20 : 100,
    driverAdjustmentAmount: reimburse ? amount : deduct ? 200 : 0,
    driverAdjustmentStatus: 'PENDING',
    status: 'Approved',
  };
});
export const fuels: FuelTransaction[] = expenses.slice(0, 30).map((e, i) => ({
  id: `FT-${301 + i}`,
  companyId: COMPANY_ID,
  truckId: e.truckId!,
  driverId: e.driverId!,
  tripId: e.tripId,
  vendorId: e.vendorId!,
  date: e.date,
  city: ['Dallas', 'Tulsa', 'Chicago'][i % 3],
  state: i === 29 ? '' : ['TX', 'OK', 'IL'][i % 3],
  gallons: money(80 + i * 3.7),
  pricePerGallon: money(3.29 + (i % 5) * 0.07),
  totalAmount: e.amount,
  fuelType: i === 17 ? 'DEF' : 'Diesel',
  odometer: 280000 + i * 610,
  expenseId: e.id,
}));
export const maintenance: MaintenanceRecord[] = expenses.slice(30, 50).map((e, i) => ({
  id: `MT-${401 + i}`,
  companyId: COMPANY_ID,
  truckId: e.truckId,
  serviceType: 'Oil Change',
  description: e.description,
  serviceDate: e.date,
  odometer: 281000 + i * 1300,
  cost: e.amount,
  nextDueMiles: 296000 + i * 1300,
  nextDueDate: '2027-01-15',
  vendorId: e.vendorId!,
  expenseId: e.id,
  date: e.date,
  truck: trucks.find((t) => t.id === e.truckId)?.name || '',
  service: 'Oil Change',
  vendor: vendors.find((v) => v.id === e.vendorId)?.name || '',
  due: 'Jan 15, 2027',
  remaining: '15,000 mi',
  status: 'Completed',
}));
export const schedules: MaintenanceSchedule[] = trucks.map((t, i) => ({
  id: `MS-${i + 1}`,
  truckId: t.id,
  serviceType: 'Oil Change',
  lastServiceDate: '2026-07-01',
  nextDueMiles: t.odometer + (i ? 5000 : -100),
  nextDueDate: i ? '2026-12-01' : '2026-10-01',
  remaining: i ? '5,000 mi' : '100 mi overdue',
  status: i ? 'Scheduled' : 'Overdue',
}));
export const documents: DocumentRecord[] = loads.slice(0, 20).map((l, i) => ({
  id: `DOC-${801 + i}`,
  companyId: COMPANY_ID,
  name: `${l.loadNumber} POD.pdf`,
  type: 'POD',
  date: '2026-10-08',
  load: l.loadNumber,
  loadId: l.id,
  truck: '',
  amount: 0,
  status: 'Confirmed',
  vendor: '',
  customerId: l.customerId,
}));
export const invoiceLines: InvoiceLineItem[] = loads.slice(0, 20).map((l, i) => ({
  id: `IL-${i + 1}`,
  invoiceId: `INV-${1092 + i}`,
  loadId: l.id,
  description: `Freight · ${l.loadNumber}`,
  quantity: 1,
  rate: l.rate,
  amount: l.rate,
}));
export const invoices: Invoice[] = loads.slice(0, 20).map((l, i) => ({
  id: `INV-${1092 + i}`,
  companyId: COMPANY_ID,
  customerId: l.customerId,
  invoiceNumber: `INV-${1092 + i}`,
  invoiceDate: '2026-10-09',
  dueDate: i < 5 ? '2026-10-15' : '2026-11-08',
  subtotal: l.rate,
  adjustments: 0,
  total: l.rate,
  status: i < 15 ? 'PARTIALLY_PAID' : 'SENT',
  notes: 'Demo invoice. No payment request has been sent.',
}));
export const payments: Payment[] = invoices.slice(0, 15).map((inv, i) => ({
  id: `PAY-${501 + i}`,
  invoiceId: inv.id,
  amount: i === 0 ? money(inv.total / 2) : inv.total,
  paymentDate: '2026-10-16',
  paymentMethod: 'ACH',
  factoringFee: 0,
  referenceNumber: `REF-${724810 + i}`,
  status: 'COMPLETED',
}));
export const perDiems: PerDiemEntry[] = Array.from({ length: 20 }, (_, i) => ({
  id: `PD-${601 + i}`,
  companyId: COMPANY_ID,
  driverId:
    i < 10 ? trips.find((t) => t.id === tripLoads[i].tripId)!.driverId : String((i % 6) + 1),
  tripId: i < 10 ? tripLoads[i].tripId : undefined,
  date: `2026-10-${String(1 + i).padStart(2, '0')}`,
  baseRate: 80,
  percentage: 75,
  dayType: 'DEPARTURE',
  policySource: 'COMPANY_DEFAULT',
  amount: 60,
  status: i < 5 ? 'SETTLED' : i < 15 ? 'APPROVED' : 'SUGGESTED',
  settlementId: i < 10 ? `ST-${701 + i}` : undefined,
}));
export const settlementLines: SettlementLineItem[] = [];
export const settlements: DriverSettlement[] = Array.from({ length: 10 }, (_, i) => {
  const id = `ST-${701 + i}`,
    load = loads[i],
    driverId = trips.find((t) => t.id === tripLoads[i].tripId)!.driverId;
  settlementLines.push(
    {
      id: id + '-pay',
      settlementId: id,
      type: 'LOAD_PAY',
      loadId: load.id,
      description: `Load pay · ${load.loadNumber}`,
      amount: 500 + i * 40,
    },
    {
      id: id + '-pd',
      settlementId: id,
      type: 'PER_DIEM',
      perDiemId: perDiems[i].id,
      description: 'Approved per diem',
      amount: 69,
    },
  );
  if (i === 0) {
    for (const e of expenses.filter((e) => ['EX-251', 'EX-256'].includes(e.id))) {
      e.driverAdjustmentStatus = 'SETTLED';
      settlementLines.push({
        id: id + '-' + e.id,
        settlementId: id,
        type: e.driverAdjustmentType === 'REIMBURSE' ? 'REIMBURSEMENT' : 'DEDUCTION',
        expenseId: e.id,
        description: e.description,
        amount:
          e.driverAdjustmentType === 'REIMBURSE'
            ? e.driverAdjustmentAmount
            : -e.driverAdjustmentAmount,
      });
    }
  }
  return {
    id,
    companyId: COMPANY_ID,
    settlementNumber: id,
    driverId,
    periodStart: i < 5 ? '2026-10-01' : '2026-10-08',
    periodEnd: i < 5 ? '2026-10-07' : '2026-10-14',
    ...calculateSettlement(settlementLines.filter((l) => l.settlementId === id)),
    status: i < 5 ? 'PAID' : i < 8 ? 'APPROVED' : 'DRAFT',
    paidDate: i < 5 ? '2026-10-16' : undefined,
  };
});
export const allocations: ExpenseAllocation[] = expenses
  .filter((e) => e.tripId && !e.loadId)
  .flatMap((e) =>
    allocateExpense(
      e.amount,
      tripLoads
        .filter((t) => t.tripId === e.tripId)
        .map((a) => loads.find((l) => l.id === a.loadId)!),
      tripSegments.filter((s) => s.tripId === e.tripId),
      'ATTRIBUTABLE_MILES',
    ).map((a) => ({
      id: `${e.id}-${a.loadId}`,
      expenseId: e.id,
      method: 'ATTRIBUTABLE_MILES',
      percent: e.amount ? (a.amount / e.amount) * 100 : 0,
      ...a,
    })),
  );
export const iftaQuarters: IFTAQuarter[] = Array.from({ length: 4 }, (_, i) => ({
  id: `IFTA-2026-Q${i + 1}`,
  companyId: COMPANY_ID,
  year: 2026,
  quarter: i + 1,
  status: i < 3 ? 'Reviewed' : 'In preparation',
}));
export const jurisdictionMiles: TripJurisdictionMileage[] = trips
  .filter((t) => t.status === 'COMPLETED')
  .flatMap((t) => {
    const states = [
      ...new Set(tripStops.filter((s) => s.tripId === t.id).map((s) => s.location.state)),
    ];
    const miles = calculateTripMiles(tripSegments.filter((s) => s.tripId === t.id)).totalMiles;
    return states.map((jurisdiction, i) => ({
      id: `JM-${t.id}-${jurisdiction}`,
      quarterId: 'IFTA-2026-Q4',
      tripId: t.id,
      truckId: t.truckId,
      jurisdiction,
      miles:
        Math.floor(miles / states.length) + (i === states.length - 1 ? miles % states.length : 0),
      source: 'Route Estimate',
    }));
  });
