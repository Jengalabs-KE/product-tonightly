// VERBATIM COPY of services/payments/src/money.ts (B23). `@tonightly/payments` also holds Node-only code
// (node:crypto), so the browser cannot import it by name. _tests/split.test.ts fails if the two drift apart.
// Change B23 first, then copy it here again.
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
 *
 * Weights are whole numbers (cents, shillings or head counts). The maths is
 * done in BigInt, so there is no floating point anywhere and no size at which
 * it stops being exact.
 */
export function allocateByWeight(total: number, weights: readonly number[]): number[] {
  if (!isWholeAmount(total)) throw new MoneyError(`total must be whole and non-negative (got ${total})`);
  if (weights.length === 0) {
    if (total === 0) return [];
    throw new MoneyError("cannot allocate an amount to nobody");
  }
  for (const w of weights) {
    if (!isWholeAmount(w)) throw new MoneyError(`weights must be whole and non-negative (got ${w})`);
  }
  const big = weights.map((w) => BigInt(w));
  const weightSum = big.reduce((a, b) => a + b, 0n);
  // With no weight at all, share evenly.
  const effective = weightSum === 0n ? big.map(() => 1n) : big;
  const effectiveSum = weightSum === 0n ? BigInt(big.length) : weightSum;
  const totalBig = BigInt(total);

  const out: number[] = [];
  const remainders: bigint[] = [];
  let used = 0n;
  for (const w of effective) {
    const product = totalBig * w;
    const f = product / effectiveSum;
    out.push(Number(f));
    remainders.push(product - f * effectiveSum);
    used += f;
  }
  // The remainders add up to a whole multiple of the sum, and each is below it,
  // so the leftover is always fewer than the number of non-zero remainders.
  const leftover = Number(totalBig - used);
  const order = remainders
    .map((r, i) => ({ r, i }))
    .sort((a, b) => (a.r === b.r ? a.i - b.i : a.r > b.r ? -1 : 1));
  for (let k = 0; k < leftover; k++) {
    const pick = order[k];
    if (!pick) throw new MoneyError("internal rounding error");
    out[pick.i] = (out[pick.i] ?? 0) + 1;
  }
  return out;
}

/** Percentage of an amount in cents, rounded half up to a whole cent. */
export function percentOfCents(cents: number, percent: number): number {
  if (!Number.isFinite(percent) || percent < 0 || percent > 100) {
    throw new MoneyError(`percent must be between 0 and 100 (got ${percent})`);
  }
  // Work in hundredths of a percent to avoid floating error on values like 12.5.
  assertCents(cents);
  const basisPoints = BigInt(Math.round(percent * 100));
  return Number((BigInt(cents) * basisPoints + 5000n) / 10000n);
}

/** Cents to whole shillings, always rounding up so a bill is never short. */
export function centsToShillingsUp(cents: number): number {
  assertCents(cents);
  return Math.ceil(cents / 100);
}
