import { invariant } from '../../common/domain/domain-error.js';
import { ErrorCode } from '../../common/domain/error-code.js';
import { MaintenanceIntervalUnit } from './maintenance.enums.js';

export function validateInterval(
  value?: number | null,
  unit: MaintenanceIntervalUnit = MaintenanceIntervalUnit.DAYS,
) {
  if (value == null) return;
  const maximum = { DAYS: 3650, MONTHS: 120, YEARS: 10 }[unit];
  invariant(
    Number.isInteger(value) && value >= 1 && value <= maximum,
    ErrorCode.VALIDATION_ERROR,
    `Repeat interval must be between 1 and ${maximum} ${unit.toLowerCase()}.`,
    422,
  );
}

export function nextServiceDate(
  date: Date,
  value: number,
  unit: MaintenanceIntervalUnit,
) {
  validateInterval(value, unit);
  const result = new Date(date);
  if (unit === MaintenanceIntervalUnit.DAYS) {
    result.setUTCDate(result.getUTCDate() + value);
  } else {
    const day = result.getUTCDate();
    result.setUTCDate(1);
    result.setUTCMonth(
      result.getUTCMonth() +
        value * (unit === MaintenanceIntervalUnit.YEARS ? 12 : 1),
    );
    const end = new Date(
      Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0),
    ).getUTCDate();
    result.setUTCDate(Math.min(day, end));
  }
  return result;
}
