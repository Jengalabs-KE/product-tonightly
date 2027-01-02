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
  /** `seenOnly`: nobody checked it. `checkedAt` is then only when a source last listed it, and the label says so. */
  freshness: { checkedAt: string; label: string; seenOnly?: boolean };
  sources: SourceLink[];
  cautions: string[];
  /** A bar, a club, or an event for 18 and over. */
  grownUps?: true;
  /** A place where people eat. */
  eats?: true;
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

/**
 * The rungs of the cost ladder (plan section 6a), in the order the plan lists them. Each Ask is
 * answered by one of them: the highest rung that did work for this Ask.
 * - `live_web`: our data was short, and the web was searched this time (level 2 or 3).
 * - `model`: a model read the Ask (the parse), whether or not the answer then came from the cache.
 * - `answer_cache`: a saved answer was sent; nothing was read or searched again.
 * - `parse_cache`: a saved parse read the Ask; our data was searched again.
 * - `rules`: the rules read the Ask (or a follow-up chip refined it), and our data answered.
 * `none` is an Ask that was stopped before any reading (over the cap, unsafe, too vague).
 */
export const RUNGS = ['rules', 'parse_cache', 'answer_cache', 'model', 'live_web'] as const;
export type Rung = (typeof RUNGS)[number];
export type RungBucket = Rung | 'none';
export const RUNG_BUCKETS: readonly RungBucket[] = [...RUNGS, 'none'];

/** The rung that answered, from three facts of the run: how it was read, whether the answer was a saved one, the level. */
export function rungOf(run: { parsedBy: RunMeta['parsedBy']; cached: boolean; level: number | null }): RungBucket {
  if (run.parsedBy === 'none') return 'none';
  // A saved answer keeps the level it was built at: no web search ran this time.
  if (!run.cached && (run.level ?? 0) >= 2) return 'live_web';
  if (run.parsedBy === 'model') return 'model';
  if (run.cached) return 'answer_cache';
  if (run.parsedBy === 'cache') return 'parse_cache';
  return 'rules';
}

/**
 * The `outcome` text of the run in `agent_runs`: the kind of answer, `cached` when it was a saved
 * one, and how the Ask was read. Only these words: never any of the person's.
 */
export function runOutcome(a: Pick<FinderAnswer, 'kind' | 'cached'> & { meta?: Pick<RunMeta, 'parsedBy'> }): string {
  return `${a.kind}${a.cached ? ':cached' : ''}:${a.meta?.parsedBy ?? 'none'}`;
}

const PARSED_BY: readonly RunMeta['parsedBy'][] = ['model', 'rules', 'cache', 'none'];

/** The rung of a run row, read back from its `outcome` and `level_used`. Null when the outcome is not a finder outcome. */
export function rungOfOutcome(outcome: string | null, levelUsed: number | null): RungBucket | null {
  if (!outcome) return null;
  const parts = outcome.split(':');
  const parsedBy = parts[parts.length - 1] as RunMeta['parsedBy'];
  if (parts.length < 2 || parts.length > 3 || !PARSED_BY.includes(parsedBy)) return null;
  if (parts.length === 3 && parts[1] !== 'cached') return null;
  return rungOf({ parsedBy, cached: parts.length === 3, level: levelUsed });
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
  | { type: 'options'; level: 1 | 2 | 3; options: FinderOption[]; goodToKnow?: string[] };

export type FinderAnswer =
  | (Base & {
      kind: 'options';
      intro: string;
      options: FinderOption[];
      notes: string[];
      feedback: string;
      /** The quiet lines under the list (guardrails/good-to-know.ts). Every client shows them whole. */
      goodToKnow?: string[];
      /** "Searched our places and 3 web pages". */
      searched?: string;
      /** "Left out 2 places that don't fit your needs." Never says whose need. */
      leftOut?: string;
      /** Short follow-ups the person can tap ("Cheaper", "Tomorrow instead"). */
      followUps: string[];
      /** Set when level 3 ran: the answer is delivered later by push or WhatsApp. */
      followUp?: { via: 'push' | 'whatsapp'; notice: string };
    })
  | (Base & { kind: 'no_results'; message: string; closest: FinderOption[]; notes: string[]; offerAlert: true; feedback: string; goodToKnow?: string[]; followUps: string[]; searched?: string;
      /**
       * The asker's own saved food needs ("Halal", "No peanut"), set only when they are why nothing is left.
       * For that person alone: never set for a Plan or on WhatsApp (router.ts `savedNeedsOf`), never to be passed on.
       */
      savedNeeds?: string[];
      /**
       * Places that meet every limit but a diet they do not list: offered to check with, each with a caution.
       * Kept apart from `options` and `closest`, which only ever hold what fits the limits.
       */
      toCheck?: FinderOption[] })
  | (Base & { kind: 'clarify'; question: string; buttons: string[] })
  | (Base & { kind: 'off_topic'; message: string })
  | (Base & { kind: 'refused'; message: string })
  | (Base & { kind: 'rate_limited'; message: string });

/** "I used your saved food need: Halal. Nothing on our list for food in Westlands is confirmed for it." */
export function savedNeedsLine(needs: string[], what = ''): string {
  const one = needs.length === 1;
  return `I used your saved food ${one ? 'need' : 'needs'}: ${needs.join(', ')}. Nothing on our list${what} is confirmed for ${one ? 'it' : 'them'}.`;
}

/**
 * A food need typed into the Ask ("halal") left nothing: what is not confirmed, never that nothing is there.
 * `needs` is empty when the need must not be named (a group reads the answer); `venue` when one place was named.
 */
export function unconfirmedLine(needs: string[], what = '', venue?: string): string {
  const to = needs.length ? needs.join(' and ') : 'to fit';
  return venue ? `${venue} is not confirmed ${to} yet.` : `No place on our list${what} is confirmed ${to} yet.`;
}

export const TO_CHECK_LEAD = ' Places to check with them first: ';

/** The places to check and then any confirmed ones, in words: WhatsApp shows the words without the cards. */
export function toCheckTail(check: FinderOption[], closest: FinderOption[], name: (o: FinderOption) => string, savedNeeds?: string[]): string {
  // Their own saved need, and nothing confirmed to show: the way to change it is said too.
  const change = savedNeeds?.length && check.length && !closest.length ? ` You can also change your saved food ${savedNeeds.length === 1 ? 'need' : 'needs'}.` : '';
  return `${check.length ? `${TO_CHECK_LEAD}${check.map(name).join(', or ')}.` : ''}${closest.length ? ` Closest on our list: ${closest.map(name).join(', or ')}.` : ''}${change}`;
}

/** What to do about it, when there is nothing close to show either. */
export function savedNeedsNext(needs: string[]): string {
  return `Try another area or day, or change your saved food ${needs.length === 1 ? 'need' : 'needs'}.`;
}

export function trustLabel(t: TrustLabel): FinderOption['trustLabel'] {
  return t === 'verified' ? 'Verified' : t === 'found' ? 'Found' : 'Unconfirmed';
}

/** For a record nobody checked: the date a source last listed it, never called a check. */
export function seenFreshness(seenAt: string): { checkedAt: string; label: string; seenOnly: true } {
  const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'Africa/Nairobi' }).format(new Date(seenAt));
  return { checkedAt: seenAt, label: `not checked yet, seen in a source ${day}`, seenOnly: true };
}

export function freshnessLabel(checkedAt: string, now: Date): string {
  const mins = Math.max(0, Math.round((now.getTime() - new Date(checkedAt).getTime()) / 60_000));
  if (mins < 2) return 'checked just now';
  if (mins < 60) return `checked ${mins} min ago`;
  const h = Math.round(mins / 60);
  if (h < 36) return `checked ${h}h ago`;
  return `checked ${Math.round(h / 24)} days ago`;
}
