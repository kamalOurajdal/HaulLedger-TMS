import { ApiRecord, compact, decimalString as d, enumValue as e, iso } from './dto-mappers';
import { locationLabel } from '../../domain/utils/route';
const pick = (v: ApiRecord, keys: string[]) => Object.fromEntries(keys.map((k) => [k, v[k]]));

export const loadStopDto = (v: ApiRecord) =>
  compact({
    ...pick(v, [
      'type',
      'facilityName',
      'address',
      'city',
      'state',
      'zip',
      'contactName',
      'contactPhone',
      'referenceNumber',
      'notes',
    ]),
    appointmentStart: iso(v['appointmentStart']),
    appointmentEnd: iso(v['appointmentEnd']),
  });

export const loadDto = (v: ApiRecord, stops?: ApiRecord[]) =>
  compact({
    ...pick(v, ['customerId', 'customerLoadNumber', 'poNumber', 'commodity', 'status', 'notes']),
    rate: d(v['rate']),
    weightLb: d(v['weight']),
    estimatedRouteMiles: d(v['estimatedRouteMiles']),
    equipmentRequired: v['equipmentRequired'] ? e(v['equipmentRequired']) : undefined,
    stops: stops?.map(loadStopDto),
  });

export const tripDto = (v: ApiRecord) =>
  compact({
    ...pick(v, ['truckId', 'driverId', 'trailerId', 'notes']),
    startLocation:
      typeof v['startLocation'] === 'string'
        ? v['startLocation']
        : locationLabel(v['startLocation']),
    endLocation: v['endLocation']
      ? typeof v['endLocation'] === 'string'
        ? v['endLocation']
        : locationLabel(v['endLocation'])
      : undefined,
    startDate: iso(v['startDate']),
    endDate: iso(v['endDate']),
    startOdometer: d(v['startOdometer']),
    endOdometer: d(v['endOdometer']),
  });

export const expenseDto = (v: ApiRecord) =>
  compact({
    ...pick(v, [
      'categoryId',
      'vendorId',
      'truckId',
      'trailerId',
      'tripId',
      'loadId',
      'description',
      'allocationMethod',
      'driverAdjustmentType',
    ]),
    categoryId: v['subcategoryId'] || v['categoryId'],
    driverId: v['paidByType'] === 'DRIVER' ? v['paidByDriverId'] || v['driverId'] : v['driverId'],
    date: iso(v['date']),
    amount: d(v['amount']),
    paidBy: v['paidByType'],
    driverAdjustmentPercent: d(v['driverAdjustmentPercent']),
  });

export const fuelDto = (v: ApiRecord, x: ApiRecord = {}) =>
  compact({
    ...pick(v, ['truckId', 'driverId', 'tripId', 'loadId', 'vendorId', 'city', 'state']),
    driverId:
      x['paidByType'] === 'DRIVER'
        ? x['paidByDriverId'] || v['driverId']
        : x['driverId'] || v['driverId'],
    date: iso(v['date']),
    fuelType: e(v['fuelType']),
    gallons: d(v['gallons'], 3),
    pricePerGallon: d(v['pricePerGallon'], 4),
    totalAmount: d(x['amount'] ?? v['totalAmount']),
    odometer: d(v['odometer']),
    paidBy: x['paidByType'],
    driverAdjustmentType: x['driverAdjustmentType'],
    driverAdjustmentPercent: d(x['driverAdjustmentPercent']),
  });

export const maintenanceDto = (v: ApiRecord, x: ApiRecord = {}) =>
  compact({
    paidBy: x['paidByType'],
    driverId: x['paidByType'] === 'DRIVER' ? x['paidByDriverId'] || x['driverId'] : x['driverId'],
    tripId: x['tripId'],
    loadId: x['loadId'],
    allocationMethod: x['allocationMethod'],
    driverAdjustmentType: x['driverAdjustmentType'],
    driverAdjustmentPercent: d(x['driverAdjustmentPercent']),
    ...pick(v, ['truckId', 'trailerId', 'vendorId', 'serviceType', 'description', 'partsOnly']),
    serviceDate: iso(v['serviceDate']),
    cost: d(v['cost']),
    odometer: d(v['odometer']),
    nextDueMiles: d(v['nextDueMiles']),
    nextDueDate: iso(v['nextDueDate']),
  });

export const truckDto = (v: ApiRecord) =>
  compact({
    ...pick(v, ['vin', 'year', 'make', 'model', 'state']),
    unitNumber: v['name'] ?? v['unitNumber'],
    plate: v['plateNumber'],
    status: e(v['status'] ?? 'AVAILABLE'),
    odometer: d(v['odometer']),
    averageMpg: d(v['mpg'], 3),
    currentLocation: v['location'],
    registrationExpiration: iso(v['registrationExpiration']),
    inspectionExpiration: iso(v['inspectionExpiration']),
    insuranceExpiration: iso(v['insuranceExpiration']),
  });

export const trailerDto = (v: ApiRecord) =>
  compact({
    ...pick(v, ['unitNumber', 'vin', 'year', 'make', 'model']),
    plate: v['plateNumber'],
    status: e(v['status'] ?? 'AVAILABLE'),
    type: e(v['type']),
    registrationExpiration: iso(v['registrationExpiration']),
    inspectionExpiration: iso(v['inspectionExpiration']),
  });

export const customerDto = (v: ApiRecord) =>
  compact({
    ...pick(v, [
      'name',
      'type',
      'mcNumber',
      'dotNumber',
      'contactName',
      'phone',
      'email',
      'billingEmail',
      'billingAddress',
      'city',
      'state',
      'zip',
      'paymentTermsDays',
      'notes',
    ]),
    creditLimit: d(v['creditLimit']),
    status: e(v['status'] ?? 'ACTIVE'),
  });

export const vendorDto = (v: ApiRecord) =>
  compact({
    ...pick(v, ['name', 'phone', 'email', 'address', 'notes']),
    type: e(v['type']),
    status: e(v['status'] ?? 'ACTIVE'),
  });

export const driverDto = (v: ApiRecord) =>
  compact({
    ...pick(v, ['firstName', 'lastName', 'phone', 'email', 'employeeNumber', 'status', 'notes']),
    engagementType: v['engagementType'] === 'COMPANY_DRIVER' ? 'EMPLOYEE' : v['engagementType'],
    hireDate: iso(v['hireDate']),
    homeLocation: v['homeLocation']
      ? [v['homeLocation'].address, locationLabel(v['homeLocation']), v['homeLocation'].zip]
          .filter(Boolean)
          .join(', ')
      : undefined,
    cdlNumber: v['license']?.licenseNumber,
    cdlState: v['license']?.state,
    cdlClass: v['license']?.class,
    cdlExpiration: iso(v['license']?.expirationDate),
    medicalCardExpiration: iso(v['license']?.medicalCardExpiration),
    endorsements: v['license']?.endorsements,
    defaultPayMethod:
      v['payConfig']?.method === 'PERCENTAGE_OF_LOAD'
        ? 'PERCENTAGE'
        : v['payConfig']?.method === 'FLAT_PER_LOAD'
          ? 'FLAT_RATE'
          : v['payConfig']?.method,
    defaultPayRate: d(v['payConfig']?.rate, 4),
    salaryPeriod: v['payConfig']?.salaryPeriod,
    customPayDescription: v['payConfig']?.customDescription,
    payNotes: v['payConfig']?.notes,
    perDiemConfig: v['perDiemConfig'] ? { ...v['perDiemConfig'], ...Object.fromEntries(['customDailyRate', 'customDepartureDayPercent', 'customFullDayPercent', 'customReturnDayPercent'].map(key => [key, v['perDiemConfig'][key] == null ? null : d(v['perDiemConfig'][key])])) } : undefined,
    defaultReimbursementPercent: d(v['expensePolicy']?.defaultReimbursementPercent),
    defaultDeductionPercent: d(v['expensePolicy']?.defaultDeductionPercent),
    emergencyContactName: v['emergencyContact']?.name,
    emergencyContactPhone: v['emergencyContact']?.phone,
    emergencyContactRelationship: v['emergencyContact']?.relationship,
  });
