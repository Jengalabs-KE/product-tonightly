/**
 * The typed answer the finder returns. Cards, not an essay (doc 17, step 5).
 */
import type { SourceLink, TrustLabel } from '../types.js';
import type { CostLine } from '../guardrails/cost.js';
import type { SpendLine } from './limits.js';
import type { Intent, StructuredQuery } from './query.js';

export type OptionAction =
  | { kind: 'plan_this' }
  | { kind: 'request_table'; route: 'whatsapp_request' }
  | { kind: 'book'; route: 'partner' }
  | { kind: 'message_venue'; url: string } // wa.me link from the user's own WhatsApp
  | { kind: 'call_yourself' }
  | { kind: 'tickets'; url: string }
  | { kind: 'directions'; url: string }
  | { kind: 'save' };

export interface FinderOption {
  refId: string; // place or event id, or "live:..." for a live find
  origin: 'database' | 'live';
  kind: 'place' | 'event';
  title: string;
  /** Top-level category slug (food, drinks, nightlife, events ...): picks the card's illustration. */
  category?: string;
  /** "Rooftop bar", "Comedy": from the record's own fields. */
  subtitle?: string;
  /** For events: the venue's name as listed. */
  venueName?: string;
  area?: string;
  startsAt?: string;
  priceFromKes?: number;
  /** One line on why this fits, built from facts in the record. */
  why: string;
  trust: TrustLabel;
  trustLabel: 'Verified' | 'Found' | 'Unconfirmed';
  confidence: number;
  freshness: { checkedAt: string; label: string };
  sources: SourceLink[];
  cautions: string[];
  actions: OptionAction[];
  level: 1 | 2 | 3;
}

/** What the API needs to log the run in `agent_runs` (never sent to a phone). */
export interface RunMeta {
  /** How the request was read: a model, the rules (breaker or model down), or the parse cache. */
  parsedBy: 'model' | 'rules' | 'cache' | 'none';
  query?: StructuredQuery;
  tokensIn: number;
  tokensOut: number;
  toolCalls: number;
  tiers: ('S' | 'L')[];
  durationMs: number;
  /** Spend per service (search, pages, tier_s ...) for the breaker and the per-user total. */
  spend: SpendLine[];
}

interface Base {
  requestId: string;
  cost: { totalUsd: number; lines: CostLine[] };
  levelReached: 0 | 1 | 2 | 3; // 0 = answered without searching
  cached: boolean;
  intent?: Intent;
  meta?: RunMeta;
}

/** Progress while an answer is being built, in order (the Ask stream, B15). */
export type FinderEvent =
  | { type: 'understood'; summary: string[] }
  | { type: 'searching'; step: 'ours' | 'web'; detail?: string }
  | { type: 'options'; level: 1 | 2 | 3; options: FinderOption[] };

export type FinderAnswer =
  | (Base & {
      kind: 'options';
      intro: string;
      options: FinderOption[];
      notes: string[];
      feedback: string;
      /** "Searched our places and 3 web pages". */
      searched?: string;
      /** "Left out 2 places that don't fit your needs." Never says whose need. */
      leftOut?: string;
      /** Short follow-ups the person can tap ("Cheaper", "Tomorrow instead"). */
      followUps: string[];
      /** Set when level 3 ran: the answer is delivered later by push or WhatsApp. */
      followUp?: { via: 'push' | 'whatsapp'; notice: string };
    })
  | (Base & { kind: 'no_results'; message: string; closest: FinderOption[]; notes: string[]; offerAlert: true; feedback: string; followUps: string[]; searched?: string })
  | (Base & { kind: 'clarify'; question: string; buttons: string[] })
  | (Base & { kind: 'off_topic'; message: string })
  | (Base & { kind: 'refused'; message: string })
  | (Base & { kind: 'rate_limited'; message: string });

export function trustLabel(t: TrustLabel): FinderOption['trustLabel'] {
  return t === 'verified' ? 'Verified' : t === 'found' ? 'Found' : 'Unconfirmed';
}

export function freshnessLabel(checkedAt: string, now: Date): string {
  const mins = Math.max(0, Math.round((now.getTime() - new Date(checkedAt).getTime()) / 60_000));
  if (mins < 2) return 'checked just now';
  if (mins < 60) return `checked ${mins} min ago`;
  const h = Math.round(mins / 60);
  if (h < 36) return `checked ${h}h ago`;
  return `checked ${Math.round(h / 24)} days ago`;
}
