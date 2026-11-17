import {
  Driver,
  DriverPayMethod,
  ExpirationStatus,
  SalaryPeriod,
} from '../../features/drivers/drivers.models';

export const DEMO_AS_OF = '2026-10-20';

export const PAY_METHOD_LABELS: Record<DriverPayMethod, string> = {
  PER_MILE: 'Per Mile',
  PERCENTAGE: 'Percentage of Load Revenue',
  FLAT_RATE: 'Flat Rate',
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

export function daysUntil(
  date: string | null | undefined,
  asOf = new Date().toISOString().slice(0, 10),
): number | null {
  if (!date) return null;
  return Math.round((Date.parse(date) - Date.parse(asOf)) / 86400000);
}

export function expirationStatus(
  date: string | null | undefined,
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
  const license = expirationStatus(driver.cdlExpiration, warningDays);
  const medical = expirationStatus(driver.medicalCardExpiration, warningDays);
  const states = [license, medical];
  if (states.includes('EXPIRED') || states.includes('MISSING'))
    return { status: 'ATTENTION', label: 'Attention Needed' };
  if (states.includes('EXPIRING_SOON')) return { status: 'EXPIRING_SOON', label: 'Expiring Soon' };
  return { status: 'VALID', label: 'Valid' };
}

export function formatPayConfig(config?: Driver): string {
  if (!config) return 'Not set';
  const currency = 'USD';
  const money = (value?: string | null) =>
    Number(value ?? 0).toLocaleString('en-US', {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    });
  switch (config.defaultPayMethod) {
    case 'PER_MILE':
      return `${money(config.defaultPayRate)} / mile`;
    case 'PERCENTAGE':
      return `${config.defaultPayRate ?? 0}% of load revenue`;
    case 'FLAT_RATE':
      return `${money(config.defaultPayRate)} / ${config.flatRateUnit === 'PER_TRIP' ? 'trip' : 'load'}`;
    case 'HOURLY':
      return `${money(config.defaultPayRate)} / hour`;
    case 'SALARY':
      return `${money(config.defaultPayRate)} ${(SALARY_PERIOD_LABELS[config.salaryPeriod as SalaryPeriod] || 'Monthly').toLowerCase()}`;
    case 'CUSTOM':
      return (
        config.customPayDescription ||
        (config.defaultPayRate != null ? money(config.defaultPayRate) : 'Custom')
      );
  }
}
