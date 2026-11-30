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

/** US$ per million tokens. Research estimates (knowledge/research, finder report, section 6). */
export interface TierPrice {
  inputPerM: number;
  outputPerM: number;
}

export const DEFAULT_PRICES: Record<ModelTier, TierPrice> = {
  small: { inputPerM: 0.3, outputPerM: 1.5 },
  medium: { inputPerM: 1, outputPerM: 5 },
  large: { inputPerM: 3, outputPerM: 15 },
};

export function priceCall(usage: ModelUsage, price: TierPrice): number {
  return (usage.inputTokens * price.inputPerM + usage.outputTokens * price.outputPerM) / 1_000_000;
}

/** Rough token count when a provider does not report one (about 4 characters a token). */
export function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

export class ModelError extends Error {
  constructor(
    message: string,
    readonly code: 'missing_fixture' | 'http' | 'bad_json' | 'config' | 'budget',
  ) {
    super(message);
    this.name = 'ModelError';
  }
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
