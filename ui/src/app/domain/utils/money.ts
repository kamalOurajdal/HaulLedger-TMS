/** Money crosses the UI boundary as dollars; all apportionment happens in integer cents. */
export const money = (value: number): number =>
  Math.round((value + Math.sign(value) * Number.EPSILON) * 100) / 100;
export const sumMoney = (values: number[]): number =>
  values.reduce((sum, value) => sum + Math.round(value * 100), 0) / 100;
export function splitMoney(amount: number, weights: number[]): number[] {
  if (!weights.length) return [];
  if (!Number.isFinite(amount) || weights.some((w) => !Number.isFinite(w) || w < 0))
    throw Error('Invalid allocation.');
  const total = weights.reduce((a, b) => a + b, 0);
  const normalized = total ? weights : weights.map(() => 1);
  const denominator = total || weights.length;
  const cents = Math.round(amount * 100);
  const raw = normalized.map((w) => (cents * w) / denominator);
  const shares = raw.map(Math.floor);
  let remainder = cents - shares.reduce((a, b) => a + b, 0);
  const order = raw
    .map((v, i) => ({ i, fraction: v - shares[i] }))
    .sort((a, b) => b.fraction - a.fraction);
  for (const row of order) {
    if (remainder-- <= 0) break;
    shares[row.i]++;
  }
  return shares.map((v) => v / 100);
}
export function calculateReimbursement(amount: number, percent: number): number {
  if (
    !Number.isFinite(amount) ||
    amount < 0 ||
    !Number.isFinite(percent) ||
    percent < 0 ||
    percent > 100
  )
    throw Error('Enter a valid amount and percentage from 0 to 100.');
  return money((amount * percent) / 100);
}
export const calculateDeduction = calculateReimbursement;
