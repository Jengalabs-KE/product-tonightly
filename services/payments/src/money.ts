/**
 * Money helpers.
 *
 * Every amount that can reach M-Pesa is a whole number of Kenyan shillings
 * (rule D8). Bills can carry cents, so Square up takes bill amounts in cents
 * and turns each share into whole shillings at the end.
 */

export class MoneyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MoneyError";
  }
}

/** True when the value is a safe, non-negative whole number. */
export function isWholeAmount(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 0;
}

/** Throws unless the value is a whole number of shillings above zero. */
export function assertPositiveShillings(value: number, label = "amount"): void {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new MoneyError(`${label} must be a whole number of shillings above zero (got ${value})`);
  }
}

/** Throws unless the value is a whole, non-negative number of cents. */
export function assertCents(value: number, label = "amount"): void {
  if (!isWholeAmount(value)) {
    throw new MoneyError(`${label} must be a whole, non-negative number of cents (got ${value})`);
  }
}

/** Formats shillings the way the app shows them: "KSh 3,000". */
export function formatKsh(shillings: number): string {
  const sign = shillings < 0 ? "-" : "";
  const digits = Math.abs(shillings).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${sign}KSh ${digits}`;
}

/**
 * Splits `total` into whole parts in proportion to `weights`, so the parts add
 * up to `total` exactly (largest remainder). Ties go to the earlier index, so
 * the result is the same every time for the same input.
 */
export function allocateByWeight(total: number, weights: readonly number[]): number[] {
  if (!isWholeAmount(total)) throw new MoneyError(`total must be whole and non-negative (got ${total})`);
  if (weights.length === 0) {
    if (total === 0) return [];
    throw new MoneyError("cannot allocate an amount to nobody");
  }
  for (const w of weights) {
    if (!Number.isFinite(w) || w < 0) throw new MoneyError(`weights must be finite and non-negative (got ${w})`);
  }
  const weightSum = weights.reduce((a, b) => a + b, 0);
  // With no weight at all, share evenly.
  const effective = weightSum === 0 ? weights.map(() => 1) : weights;
  const effectiveSum = weightSum === 0 ? weights.length : weightSum;

  // Integer weights keep the maths exact. Scale non-integer weights first.
  const allIntegers = effective.every((w) => Number.isSafeInteger(w));
  if (allIntegers && Number.isSafeInteger(total * effectiveSum)) {
    const floors: number[] = [];
    const remainders: number[] = [];
    let used = 0;
    for (const w of effective) {
      const product = total * w;
      const f = Math.floor(product / effectiveSum);
      floors.push(f);
      remainders.push(product - f * effectiveSum);
      used += f;
    }
    return distributeLeftover(floors, remainders, total - used);
  }

  const floors: number[] = [];
  const remainders: number[] = [];
  let used = 0;
  for (const w of effective) {
    const exact = (total * w) / effectiveSum;
    const f = Math.floor(exact);
    floors.push(f);
    remainders.push(exact - f);
    used += f;
  }
  return distributeLeftover(floors, remainders, total - used);
}

function distributeLeftover(floors: number[], remainders: number[], leftover: number): number[] {
  const order = remainders
    .map((r, i) => ({ r, i }))
    .sort((a, b) => (b.r === a.r ? a.i - b.i : b.r - a.r));
  const out = floors.slice();
  for (let k = 0; k < leftover; k++) {
    const pick = order[k % order.length];
    if (pick) out[pick.i] = (out[pick.i] ?? 0) + 1;
  }
  return out;
}

/** Percentage of an amount in cents, rounded half up to a whole cent. */
export function percentOfCents(cents: number, percent: number): number {
  if (!Number.isFinite(percent) || percent < 0 || percent > 100) {
    throw new MoneyError(`percent must be between 0 and 100 (got ${percent})`);
  }
  // Work in hundredths of a percent to avoid floating error on values like 12.5.
  const basisPoints = Math.round(percent * 100);
  return Math.floor((cents * basisPoints + 5000) / 10000);
}

/** Cents to whole shillings, always rounding up so a bill is never short. */
export function centsToShillingsUp(cents: number): number {
  assertCents(cents);
  return Math.ceil(cents / 100);
}
