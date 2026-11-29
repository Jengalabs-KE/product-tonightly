/** Numbers from `plan/03`, section 9.3. Items marked [A] there are assumptions to confirm. */

export interface PaymentRules {
  /** D10: largest deposit at V1 launch [A]. */
  maxAmountShillings: number;
  /** D10: largest amount for an account under `newAccountDays` old [A]. */
  newAccountMaxShillings: number;
  newAccountDays: number;
  /** D10: failed payments in one Nairobi day before the payer is paused. */
  failuresBeforePause: number;
  /** D5: prompts per payer per target in the window. */
  maxPromptsPerWindow: number;
  promptWindowMs: number;
  /** D6: how long the app waits for the callback before it says "We're checking". */
  callbackWaitMs: number;
  /** D6: status queries after the prompt, in ms. Last one passed without a result means `unknown`. */
  statusCheckOffsetsMs: readonly number[];
  /** D11: Tonightly's deposit fee, charged to the venue (`docs/business/06`). */
  venueFeePercent: number;
  /** D4: splitting a deposit across members. Off until a partner can refund reliably. */
  splitDeposits: boolean;
  /** D4: how long the organiser has to top up a short split deposit. */
  topUpWindowMs: number;
  /** How long a provider transaction reference is kept for refunds (README, question 1). */
  transactionRefRetentionMs: number;
  /** Tonightly's own shortcodes. A customer payment to any of these is refused (D1). */
  tonightlyShortcodes: readonly string[];
}

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const DAY = 24 * 60 * MINUTE;

/** D6: 30, 60 and 120 seconds, then every 5 minutes for 30 minutes after that. */
export const STATUS_CHECK_OFFSETS_MS: readonly number[] = Object.freeze([
  30 * SECOND,
  60 * SECOND,
  120 * SECOND,
  ...Array.from({ length: 6 }, (_, i) => 120 * SECOND + (i + 1) * 5 * MINUTE),
]);

export const DEFAULT_RULES: PaymentRules = Object.freeze({
  maxAmountShillings: 20_000,
  newAccountMaxShillings: 5_000,
  newAccountDays: 7,
  failuresBeforePause: 3,
  maxPromptsPerWindow: 3,
  promptWindowMs: 15 * MINUTE,
  callbackWaitMs: 90 * SECOND,
  statusCheckOffsetsMs: STATUS_CHECK_OFFSETS_MS,
  venueFeePercent: 3,
  splitDeposits: false,
  topUpWindowMs: 15 * MINUTE,
  transactionRefRetentionMs: 30 * DAY,
  tonightlyShortcodes: [],
});

/** Nairobi is UTC+3 all year (no daylight saving). */
const NAIROBI_OFFSET_MS = 3 * 60 * MINUTE;

export function nairobiDay(at: Date): string {
  return new Date(at.getTime() + NAIROBI_OFFSET_MS).toISOString().slice(0, 10);
}

export function nairobiDateTime(at: Date): { date: string; time: string } {
  const iso = new Date(at.getTime() + NAIROBI_OFFSET_MS).toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
}
