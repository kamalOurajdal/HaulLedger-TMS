import {
  Driver,
  DriverEndorsement,
  DriverPayConfig,
  DriverPayMethod,
  ExpirationStatus,
  SalaryPeriod,
} from '../models/domain';

export const DEMO_AS_OF = '2026-10-20';

export const PAY_METHOD_LABELS: Record<DriverPayMethod, string> = {
  PER_MILE: 'Per Mile',
  PERCENTAGE_OF_LOAD: 'Percentage of Load Revenue',
  FLAT_PER_LOAD: 'Flat Amount per Load',
  HOURLY: 'Hourly',
  SALARY: 'Salary',
  CUSTOM: 'Custom',
};

export const SALARY_PERIOD_LABELS: Record<SalaryPeriod, string> = {
  WEEKLY: 'Weekly',
  BIWEEKLY: 'Biweekly',
  MONTHLY: 'Monthly',
  YEARLY: 'Yearly',
};

export const ENDORSEMENT_LABELS: Record<DriverEndorsement, string> = {
  HAZMAT: 'Hazmat',
  TANKER: 'Tanker',
  DOUBLE_TRIPLE: 'Double / Triple',
  PASSENGER: 'Passenger',
  SCHOOL_BUS: 'School Bus',
  OTHER: 'Other',
};

export function hydrateDriver(driver: Driver): Driver {
  return {
    ...driver,
    initials: driver.fullName
      .trim()
      .split(/\s+/)
      .map((n) => n[0])
      .slice(0, 2)
      .join('')
      .toUpperCase(),
    engagementType: driver.engagementType || 'COMPANY_DRIVER',
  };
}

export function daysUntil(
  date: string | undefined,
  asOf = new Date().toISOString().slice(0, 10),
): number | null {
  if (!date) return null;
  return Math.round((Date.parse(date) - Date.parse(asOf)) / 86400000);
}

export function expirationStatus(
  date: string | undefined,
  warningDays = 60,
  asOf = new Date().toISOString().slice(0, 10),
): ExpirationStatus {
  const days = daysUntil(date, asOf);
  if (days == null) return 'MISSING';
  if (days < 0) return 'EXPIRED';
  if (days <= warningDays) return 'EXPIRING_SOON';
  return 'VALID';
}

export function expirationLabel(status: ExpirationStatus | 'ATTENTION'): string {
  if (status === 'EXPIRING_SOON') return 'Expiring Soon';
  if (status === 'ATTENTION') return 'Attention Needed';
  return status.charAt(0) + status.slice(1).toLowerCase();
}

export function driverCompliance(
  driver: Driver,
  warningDays = 60,
): { status: ExpirationStatus | 'ATTENTION'; label: string } {
  const license = expirationStatus(driver.license?.expirationDate, warningDays);
  const medical = expirationStatus(driver.license?.medicalCardExpiration, warningDays);
  const states = [license, medical];
  if (states.includes('EXPIRED') || states.includes('MISSING'))
    return { status: 'ATTENTION', label: 'Attention Needed' };
  if (states.includes('EXPIRING_SOON')) return { status: 'EXPIRING_SOON', label: 'Expiring Soon' };
  return { status: 'VALID', label: 'Valid' };
}

export function formatPayConfig(config?: DriverPayConfig): string {
  if (!config) return 'Not set';
  const currency = config.currency || 'USD';
  const money = (value?: number) =>
    (value ?? 0).toLocaleString('en-US', { style: 'currency', currency, maximumFractionDigits: 2 });
  switch (config.method) {
    case 'PER_MILE':
      return `${money(config.rate)} / mile`;
    case 'PERCENTAGE_OF_LOAD':
      return `${config.rate ?? 0}% of load revenue`;
    case 'FLAT_PER_LOAD':
      return `${money(config.rate)} / load`;
    case 'HOURLY':
      return `${money(config.rate)} / hour`;
    case 'SALARY':
      return `${money(config.rate)} ${SALARY_PERIOD_LABELS[config.salaryPeriod || 'MONTHLY'].toLowerCase()}`;
    case 'CUSTOM':
      return config.customDescription || (config.rate != null ? money(config.rate) : 'Custom');
  }
}
