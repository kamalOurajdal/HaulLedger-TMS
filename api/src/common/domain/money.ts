import { ErrorCode } from './error-code.js';
import { Prisma } from '../../generated/prisma/client.js';
import { invariant } from './domain-error.js';
export type DecimalValue = Prisma.Decimal | string | number;
export const decimal = (value: DecimalValue) => new Prisma.Decimal(value);
export const money = (value: DecimalValue) =>
  decimal(value).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
export const sum = (values: DecimalValue[]) =>
  values.reduce<Prisma.Decimal>(
    (total, value) => total.plus(value),
    decimal(0),
  );
export function positive(value: DecimalValue, label = 'Amount') {
  const amount = decimal(value);
  invariant(
    amount.isFinite() && amount.gt(0),
    ErrorCode.VALIDATION_ERROR,
    `${label} must be positive.`,
    422,
  );
  return amount;
}
export function percentOf(value: DecimalValue, percent: DecimalValue) {
  const rate = decimal(percent);
  invariant(
    rate.isFinite() && rate.gte(0) && rate.lte(100),
    ErrorCode.VALIDATION_ERROR,
    'Percentage must be between 0 and 100.',
    422,
  );
  return money(decimal(value).mul(rate).div(100));
}
// Largest remainder distributes whole cents without losing or creating money.
export function splitMoney(
  total: DecimalValue,
  weights: DecimalValue[],
): Prisma.Decimal[] {
  invariant(
    decimal(total).gte(0) && weights.every((w) => decimal(w).gte(0)),
    ErrorCode.VALIDATION_ERROR,
    'Allocation weights and amount cannot be negative.',
    422,
  );
  if (!weights.length) return [];
  const normalized = sum(weights).eq(0)
    ? weights.map(() => decimal(1))
    : weights.map(decimal);
  const cents = money(total).mul(100);
  const exact = normalized.map((w) => cents.mul(w).div(sum(normalized)));
  const shares = exact.map((v) => v.floor());
  const order = exact
    .map((v, index) => ({ index, remainder: v.minus(shares[index]!) }))
    .sort((a, b) => b.remainder.comparedTo(a.remainder) || a.index - b.index);
  const remaining = cents.minus(sum(shares)).toNumber();
  for (let i = 0; i < remaining; i++)
    shares[order[i]!.index] = shares[order[i]!.index]!.plus(1);
  return shares.map((v) => v.div(100));
}
export const ratio = (amount: DecimalValue, denominator: DecimalValue) =>
  decimal(denominator).eq(0)
    ? decimal(0)
    : decimal(amount).div(denominator).toDecimalPlaces(4);
