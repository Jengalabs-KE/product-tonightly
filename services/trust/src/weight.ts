import type { VerificationLevel } from "./rules";

/**
 * How much one Take counts in the Tonightly rating (docs/product/06, Verification; plan/03 10.3):
 * unverified 1×, location 2×, booking 3×, receipt 3×; new accounts weigh little for 30 days; and
 * low-trust authors weigh less (their Takes still show; there is no hidden section).
 *
 * `app_config` key `takes.weight` holds the live numbers: {"unverified":1,"location":2,"booking":3,
 * "new_account_days":30} from B08, plus the optional keys below.
 */
export interface WeightConfig {
  unverified: number;
  location: number;
  booking: number;
  receipt: number;
  newAccountDays: number;
  /** A Take by an account younger than `newAccountDays` counts this share. */
  newAccountFactor: number;
  /** Authors under this trust score do not count at all (same line as ranking.quality.min_author_trust). */
  minTrust: number;
}

export const DEFAULT_WEIGHT_CONFIG: WeightConfig = {
  unverified: 1,
  location: 2,
  booking: 3,
  receipt: 3,
  newAccountDays: 30,
  newAccountFactor: 0.25,
  minTrust: 0.2,
};

/** Reads the `takes.weight` config row (snake case, any subset) over the defaults. */
export function weightConfigFrom(raw: unknown, minTrust?: number): WeightConfig {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const num = (k: string, d: number) => (typeof r[k] === "number" && Number.isFinite(r[k]) ? (r[k] as number) : d);
  return {
    unverified: num("unverified", DEFAULT_WEIGHT_CONFIG.unverified),
    location: num("location", DEFAULT_WEIGHT_CONFIG.location),
    booking: num("booking", DEFAULT_WEIGHT_CONFIG.booking),
    receipt: num("receipt", DEFAULT_WEIGHT_CONFIG.receipt),
    newAccountDays: num("new_account_days", DEFAULT_WEIGHT_CONFIG.newAccountDays),
    newAccountFactor: num("new_account_factor", DEFAULT_WEIGHT_CONFIG.newAccountFactor),
    minTrust: minTrust ?? num("min_trust", DEFAULT_WEIGHT_CONFIG.minTrust),
  };
}

export interface WeightInput {
  level: VerificationLevel;
  accountAgeDays: number;
  trustScore: number;
}

/**
 * The weight stored on the Take. 0 means "shows, but does not count".
 * Level × new-account share × trust share, where the trust share runs from 0.7 (at the minimum
 * trust) to 1.5 (at full trust), and 1.0 at the 0.5 default.
 */
export function takeWeight(input: WeightInput, cfg: WeightConfig = DEFAULT_WEIGHT_CONFIG): number {
  if (!(input.trustScore >= cfg.minTrust)) return 0;
  const base = { v0: cfg.unverified, v1: cfg.location, v2: cfg.booking, v3: cfg.receipt }[input.level];
  const age = input.accountAgeDays < cfg.newAccountDays ? cfg.newAccountFactor : 1;
  const trust = 0.5 + Math.min(1, Math.max(0, input.trustScore));
  return Math.round(base * age * trust * 1000) / 1000;
}
