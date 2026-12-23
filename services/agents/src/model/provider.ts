/**
 * Model provider interface. Tilly works with any language model behind this
 * interface. Agents never call a vendor SDK directly.
 *
 * Three tiers, chosen per task for cost:
 * - small: request parsing, reply reading, page extraction (first pass)
 * - medium: hard extractions, free-text plan changes, review drafts
 * - large: open chat turns (capped per user per day, then medium)
 */
export type ModelTier = 'small' | 'medium' | 'large';

/** Every model call names its task, so costs and fixtures can be grouped. */
export type ModelTask =
  | 'finder.classify'
  | 'finder.extract'
  | 'booking.read_reply'
  | 'plan.read_message'
  | 'review.draft'
  /** Poster or menu photo to event fields (vision). Used by the bake-off and, later, discovery. */
  | 'discovery.read_poster';

export interface ModelRequest {
  task: ModelTask;
  tier: ModelTier;
  system: string;
  /** The user-turn text. Untrusted content must already be wrapped by guardrails/untrusted. */
  prompt: string;
  /** Ask for a single JSON object back. */
  json: boolean;
  maxOutputTokens?: number;
  /**
   * Images for vision tasks (posters, menus): https URLs or data URLs.
   * Providers that cannot take images must throw a ModelError with code "config".
   */
  images?: ModelImage[];
  /**
   * A stable, readable key for this call (for example "finder.classify:best biryani near parklands").
   * Real providers ignore it. The fixture provider uses it to find the recorded answer,
   * and the recording provider stores answers under it.
   */
  recordKey: string;
  /**
   * Judges a host's answer. Only the free-host chain calls it: a fault means this answer is not used
   * and the next host is asked. It is never sent to a host.
   */
  check?: (text: string) => AnswerFault | undefined;
}

export interface AnswerFault {
  why: string;
  /**
   * Set when the answer may have broken a booking-reply rule, not just its shape. It is asked about each
   * later host's answer to the same call: true counts a strike against this host, false clears it,
   * undefined means that answer cannot be read, so wait for the next one. With no later answer, no strike.
   */
  strikeIf?: (laterAnswer: string) => boolean | undefined;
}

export interface ModelImage {
  /** https URL or a data URL ("data:image/jpeg;base64,..."). */
  url: string;
}

export interface ModelUsage {
  inputTokens: number;
  outputTokens: number;
}

export interface ModelResponse {
  text: string;
  usage: ModelUsage;
  /** Which concrete model answered. */
  model: string;
  tier: ModelTier;
  costUsd: number;
}

export interface ModelProvider {
  readonly name: string;
  complete(req: ModelRequest): Promise<ModelResponse>;
}

/** US$ per million tokens. */
export interface TierPrice {
  inputPerM: number;
  outputPerM: number;
}

/**
 * Planning prices on the open-model basis (plan/03 section 1, decision #33): tier S is `small`,
 * tier L is `medium` and `large`. Real prices per host are config (TILLY_MODEL_PRICES).
 */
export const DEFAULT_PRICES: Record<ModelTier, TierPrice> = {
  small: { inputPerM: 0.08, outputPerM: 0.35 },
  medium: { inputPerM: 0.2, outputPerM: 0.6 },
  large: { inputPerM: 0.2, outputPerM: 0.6 },
};

export function priceCall(usage: ModelUsage, price: TierPrice): number {
  return (usage.inputTokens * price.inputPerM + usage.outputTokens * price.outputPerM) / 1_000_000;
}

/** Rough token count when a provider does not report one (about 4 characters a token). */
export function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

export class ModelError extends Error {
  /** The host's answer when one came back (it is billed even if it could not be used). */
  response?: ModelResponse;
  /** HTTP status when the host answered with an error. Unset for a network error or a time-out. */
  status?: number;
  /** How long the host asked us to wait (its Retry-After), in milliseconds, when it said. */
  retryAfterMs?: number;
  /** True when no answer came back at all: a network error or a time-out. */
  unreachable?: boolean;
  /** True when the host's error text says a quota or rate limit was hit, whatever the status. */
  limited?: boolean;
  /**
   * True when no host may read booking replies at all (none has passed, or each was struck off).
   * Trying again will not help: the reply is read as unclear and the venue is asked for YES or NO.
   */
  noBookingHost?: boolean;
  constructor(
    message: string,
    readonly code: 'missing_fixture' | 'http' | 'bad_json' | 'config' | 'budget',
  ) {
    super(message);
    this.name = 'ModelError';
  }
}

/**
 * For a single host set up outside the free-host chain: the bake-off cannot pass it, so it is never
 * sent a venue's booking reply (plan row 1.13).
 */
export function refuseBookingReply(req: Pick<ModelRequest, 'task'>): void {
  if (req.task !== 'booking.read_reply') return;
  const err = new ModelError('This model host has not passed the booking-reply rules', 'config');
  err.noBookingHost = true;
  throw err;
}

/** Parse a JSON object from a model reply, tolerating code fences around it. */
export function parseJsonReply(text: string): unknown {
  const trimmed = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start < 0 || end < start) throw new ModelError('Model reply had no JSON object', 'bad_json');
  try {
    return JSON.parse(trimmed.slice(start, end + 1));
  } catch {
    throw new ModelError('Model reply was not valid JSON', 'bad_json');
  }
}
