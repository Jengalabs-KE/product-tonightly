/**
 * The typed answer the finder returns. Cards, not an essay (doc 17, step 5).
 */
import type { SourceLink, TrustLabel } from '../types.js';
import type { CostLine } from '../guardrails/cost.js';
import type { Intent } from './query.js';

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

interface Base {
  requestId: string;
  cost: { totalUsd: number; lines: CostLine[] };
  levelReached: 0 | 1 | 2 | 3; // 0 = answered without searching
  cached: boolean;
  intent?: Intent;
}

export type FinderAnswer =
  | (Base & {
      kind: 'options';
      intro: string;
      options: FinderOption[];
      notes: string[];
      feedback: string;
      /** Set when level 3 ran: the answer is delivered later by push or WhatsApp. */
      followUp?: { via: 'push' | 'whatsapp'; notice: string };
    })
  | (Base & { kind: 'no_results'; message: string; closest: FinderOption[]; notes: string[]; offerAlert: true; feedback: string })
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
