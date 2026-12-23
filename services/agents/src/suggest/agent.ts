/**
 * The suggest agent: Tilly's picks for a Plan (plan/03 section 2, "Suggest").
 *
 * Triggers: the Plan's time is set ("picks"), someone taps "More ideas", or a re-plan.
 * Rules that are code, not prompt:
 * - **No model chooses.** The Huddle engine checks every candidate against the whole group's hard
 *   limits and scores it; the agent takes the best that pass (G3). A model may only ever word a
 *   reason, and here the reasons are templates (G5), so no model is called at all.
 * - **Private stays private.** The engine runs server-side with every member's limits; what comes
 *   back here is a score, a pass/fail and group-level flags ("doesn't fit everyone's needs"),
 *   never whose need it is.
 * - **Tilly never votes and never pushes a paid placement** (G6): promoted items are dropped.
 * - **Caps per Plan:** 1 picks run and 2 "More ideas" runs (plan/03 section 7); re-plans are
 *   started by the plan manager and count as "More ideas".
 * - Up to 3 picks per run, never a place already pitched, at most 2 from one area so the group
 *   sees a real choice.
 * - **One request (plan row pbp64).** With the Explore port set, the candidates are the cards of
 *   the Plan's own Explore request (`planExploreRequest`, answered by `find_things` with the
 *   group's merged hard limits). The engine then scores only those cards, and a pick must be one of
 *   them: nothing the Explore reply did not hold, nothing it marks ended, and never its `empty`
 *   "closest things". The limits go to `find_things` beside the request, never inside it, and no
 *   count of what they left out comes back out of this file.
 */
import type { AuditLog } from '../audit/log.js';
import { ExploreRequestSchema, cityDateOf, dayPartsBetween, type ExploreCard, type ExploreReply, type ExploreRequest } from '../finder/explore.js';
import type { ThingsSearch } from '../tools/interfaces.js';
import type { HardLimits } from '../types.js';
import type { CityTime } from '../util/clock.js';
import { formatKes } from '../util/text.js';

export type SuggestTrigger = 'picks' | 'more_ideas' | 'replan';

export const SUGGEST_CAPS = { picks: 1, more_ideas: 2 } as const;
export const MAX_PICKS = 3;
/** At most this many picks from one area, so the group sees a real choice. */
export const PER_AREA_MAX = 2;

/** A candidate as the engine scored it for this group. Group-level facts only. */
export interface RankedCandidate {
  id: string;
  kind: 'place' | 'event';
  name: string;
  area?: string;
  /** Per head, from the record. */
  priceFromKes?: number;
  category?: string;
  /** Passes every member's hard limits (unknowns allowed, flagged). */
  eligible: boolean;
  score: number;
  /** Group-level flags ("needs not confirmed for everyone", "hours not confirmed"). */
  publicFlags: string[];
  /** Someone gave a budget, and the price sits comfortably for each who did. */
  fitsEveryBudget?: boolean;
  /** Longest travel time in minutes for the members who are in. */
  longestTravelMin?: number;
  promoted?: boolean;
  /**
   * The one engine's line for it (packages/ranking engine, plan/19 3b.2), from facts we hold
   * ("in Westlands · open at 20:00 · about KSh 1,500 a head"). Group-level only for a Plan.
   */
  reason?: string;
}

export interface Pick {
  id: string;
  kind: 'place' | 'event';
  reason: string;
  flags: string[];
}

export interface SuggestPorts {
  /** Places and events that fit the Plan's area, time and occasion, ranked by the engine for this group. */
  rankCandidates(planId: string, trigger: SuggestTrigger): Promise<RankedCandidate[]>;
  /** Places and events already pitched in this Plan (active). */
  pitchedIds(planId: string): Promise<Set<string>>;
  /** Runs so far for this Plan. */
  runsSoFar(planId: string): Promise<{ picks: number; more_ideas: number }>;
  /**
   * Saves the picks as pitches by Tilly under the Plan's pitch rules and records the run, in one
   * step. Returns the picks that were saved (the pool's rules may refuse some).
   */
  savePicks(planId: string, trigger: SuggestTrigger, picks: Pick[]): Promise<Pick[]>;
}

// ---------- one request: Explore and Tilly's picks (pbp64) ----------

/**
 * What the Plan itself says, with nothing private in it: where, when, how many, and the Plan's own
 * budget a head if it has one. Every member's own limits travel separately (`ExplorePicksPort.groupLimits`).
 */
export interface PlanRequestFacts {
  planId: string;
  /** City slug ("nairobi"). */
  city: string;
  tz: CityTime;
  /** The agreed window, else the suggested one. */
  window: { start: Date; end: Date };
  /** The Plan's area as a request slug ("upper_hill"), when it has one. */
  area?: string;
  groupSize: number;
  /** The Plan's own budget a head (from its request), not any member's private cap. */
  pricePerHeadMax?: number;
}

/**
 * The Plan as an Explore request: its date and day parts in city time, its area, group size and
 * budget, `for` the Plan. There is no free text and no member in it, and it is the same request the
 * Explore screen sends for this Plan, so the same cards come back.
 */
export function planExploreRequest(f: PlanRequestFacts): ExploreRequest {
  const parts = dayPartsBetween(f.window.start, f.window.end, f.tz);
  return ExploreRequestSchema.parse({
    city: f.city,
    window: 'day',
    date: cityDateOf(f.window.start, f.tz),
    ...(parts.length ? { dayParts: parts } : {}),
    where: f.area ? { areas: [f.area] } : 'city',
    filters: { groupSize: Math.max(1, f.groupSize), ...(f.pricePerHeadMax !== undefined ? { pricePerHeadMax: f.pricePerHeadMax } : {}) },
    for: { plan: f.planId },
    source: 'plan',
    limit: 40,
  });
}

/** A card that is over: cancelled, postponed, moved, sold out, ended or closed. Never pitched. */
const ENDED = /\b(cancel+ed|postponed|moved|sold[ _-]?out|ended|finished|(permanently|temporarily) closed|closed (for good|down))\b/i;
export function isEnded(card: { flags: string[] }): boolean {
  return card.flags.some((f) => ENDED.test(f));
}

/** The cards a Plan may pick from: the reply's own cards, with a source, not ended. */
export function pickableCards(reply: { cards: ExploreCard[] }): ExploreCard[] {
  return reply.cards.filter((c) => c.sources.length > 0 && !isEnded(c));
}

/**
 * An Explore reply as a Plan's screen may show it: the cards, with no count of what was left out
 * (in a small group a count would hint at one member's diet or age), no personal reason and no
 * "closest things".
 */
export function planSafeReply(reply: ExploreReply): ExploreReply {
  return { ...reply, personalised: false, leftOut: {}, empty: undefined, cards: reply.cards.map((c) => ({ ...c, reasons: [] })) };
}

/** How Tilly reaches the Explore request for a Plan. The API wires it to the database. */
export interface ExplorePicksPort {
  /** `find_things`: the one Explore request in, the Explore reply out. */
  things: ThingsSearch;
  /** The Plan's own facts (group level only). */
  planFacts(planId: string): Promise<PlanRequestFacts>;
  /**
   * Everyone's hard limits as one set (diet, allergies, no alcohol, age, budget cap), made on the
   * server from every member who is in. They go to `find_things` beside the request so it drops what
   * breaks them before it counts to the limit. They are never written into the request or an answer.
   */
  groupLimits(planId: string): Promise<HardLimits>;
  /**
   * The engine's score of exactly these cards for this group and the Plan's window (the whole
   * group's limits are checked here too). A card it cannot score is left out of the answer.
   */
  rank(planId: string, cards: ExploreCard[]): Promise<RankedCandidate[]>;
}

/** The Explore request for a Plan, its reply, and the engine's candidates from that reply alone. */
export async function exploreCandidates(
  port: ExplorePicksPort,
  planId: string,
): Promise<{ request: ExploreRequest; reply: ExploreReply; candidates: RankedCandidate[] }> {
  const [facts, limits] = await Promise.all([port.planFacts(planId), port.groupLimits(planId)]);
  const request = planExploreRequest(facts);
  const reply = await port.things.findThings(request, { limits });
  const cards = pickableCards(reply);
  const inReply = new Set(cards.map((c) => `${c.kind}:${c.id}`));
  // Whatever the port returns, only what the Explore reply held can be picked.
  const candidates = (await port.rank(planId, cards)).filter((c) => inReply.has(`${c.kind}:${c.id}`));
  return { request, reply, candidates };
}

export type SuggestResult =
  | { kind: 'picked'; picks: Pick[]; runsLeft: { picks: number; more_ideas: number } }
  | { kind: 'nothing_fits'; message: string }
  | { kind: 'capped'; message: string }
  | { kind: 'off'; message: string };

export const SUGGEST_COPY = {
  capped: "Tilly has already suggested ideas for this Plan. Pitch your own, or search for more.",
  nothingFits: "Nothing new fits everyone right now. Try another time or area, or pitch your own.",
  off: 'Tilly picks are switched off for this Plan.',
};

/** Parts of the engine's line that go out of date: opening hours, a start time, a price. */
const CHANGES = /^(usually )?open\b|^starts\b|^from |a head$|^free( entry)?$/i;

/** "Fits everyone's needs · Westlands · everyone within 30 min". Built from record fields. */
export function pickReason(c: RankedCandidate, groupSize: number): string {
  const bits: string[] = [];
  bits.push(c.publicFlags.length === 0 ? (groupSize > 1 ? "Fits everyone's needs" : 'Fits your needs') : 'Worth a look');
  // The engine's line, when there is one: the same reason Today and Explore show.
  // This line is saved on the pitch for good, so hours, times and prices are left out of it (U42):
  // the plan card draws them live.
  if (c.reason) return [...bits, ...c.reason.split(' · ').filter((b) => !CHANGES.test(b))].join(' · ').slice(0, 140);
  if (c.area) bits.push(c.area);
  if (c.fitsEveryBudget && groupSize > 1) bits.push("fits the budgets given");
  // A travel time in a small group hints where someone starts, so it is said for 4 or more (as the Plan summary does).
  if (groupSize >= 4 && c.longestTravelMin !== undefined && Number.isFinite(c.longestTravelMin)) {
    bits.push(`everyone within ${Math.max(5, Math.ceil(c.longestTravelMin / 5) * 5)} min`);
  }
  return bits.join(' · ').slice(0, 140);
}

/** Up to 3 eligible, unpitched, unpromoted candidates, best first, at most 2 per area. */
export function choosePicks(cands: RankedCandidate[], already: Set<string>, groupSize: number, max = MAX_PICKS, perAreaMax = PER_AREA_MAX): Pick[] {
  const out: Pick[] = [];
  const perArea = new Map<string, number>();
  const sorted = [...cands].sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : 1));
  for (const c of sorted) {
    if (out.length >= max) break;
    if (!c.eligible || c.promoted || already.has(c.id)) continue;
    const area = (c.area ?? '').toLowerCase();
    if (area && (perArea.get(area) ?? 0) >= perAreaMax) continue;
    perArea.set(area, (perArea.get(area) ?? 0) + 1);
    out.push({ id: c.id, kind: c.kind, reason: pickReason(c, groupSize), flags: c.publicFlags });
  }
  return out;
}

export class SuggestAgent {
  /** `explore`: when set, the candidates come from the Plan's Explore request (see the head of this file). */
  constructor(private readonly d: { ports: SuggestPorts; audit?: AuditLog; explore?: ExplorePicksPort }) {}

  async run(q: { planId: string; trigger: SuggestTrigger; groupSize: number; tillyPicksOn: boolean; byUserId?: string }): Promise<SuggestResult> {
    if (!q.tillyPicksOn) return { kind: 'off', message: SUGGEST_COPY.off };
    const used = await this.d.ports.runsSoFar(q.planId);
    const bucket = q.trigger === 'picks' ? 'picks' : 'more_ideas';
    if (used[bucket] >= SUGGEST_CAPS[bucket]) {
      this.d.audit?.write({ subjectId: q.planId, userId: q.byUserId, actor: 'agent', action: 'suggest.capped', detail: { trigger: q.trigger } });
      return { kind: 'capped', message: SUGGEST_COPY.capped };
    }
    let cands: RankedCandidate[];
    let already: Set<string>;
    let perAreaMax = PER_AREA_MAX;
    try {
      let found: { cands: RankedCandidate[]; perAreaMax: number };
      [found, already] = await Promise.all([this.candidates(q.planId, q.trigger), this.d.ports.pitchedIds(q.planId)]);
      ({ cands, perAreaMax } = found);
    } catch (e) {
      // With the Explore port set there is no second source: a failed request picks nothing and uses no run.
      if (!this.d.explore) throw e;
      this.d.audit?.write({ subjectId: q.planId, userId: q.byUserId, actor: 'agent', action: 'suggest.explore_failed', detail: { trigger: q.trigger } });
      return { kind: 'nothing_fits', message: SUGGEST_COPY.nothingFits };
    }
    const picks = choosePicks(cands, already, q.groupSize, MAX_PICKS, perAreaMax);
    this.d.audit?.write({ subjectId: q.planId, userId: q.byUserId, actor: 'agent', action: 'suggest.ran', detail: { trigger: q.trigger, candidates: cands.length, picks: picks.length } });
    if (!picks.length) return { kind: 'nothing_fits', message: SUGGEST_COPY.nothingFits };
    const saved = await this.d.ports.savePicks(q.planId, q.trigger, picks);
    if (!saved.length) return { kind: 'nothing_fits', message: SUGGEST_COPY.nothingFits };
    const after = { ...used, [bucket]: used[bucket] + 1 };
    return { kind: 'picked', picks: saved, runsLeft: { picks: SUGGEST_CAPS.picks - after.picks, more_ideas: SUGGEST_CAPS.more_ideas - after.more_ideas } };
  }

  /**
   * The Explore reply's cards when the port is set; otherwise the engine's own search, as before.
   * A Plan that names an area has chosen it, so every card is in that area and the "at most 2 from
   * one area" rule would cap the picks at 2: it is lifted for such a request.
   */
  private async candidates(planId: string, trigger: SuggestTrigger): Promise<{ cands: RankedCandidate[]; perAreaMax: number }> {
    if (!this.d.explore) return { cands: await this.d.ports.rankCandidates(planId, trigger), perAreaMax: PER_AREA_MAX };
    const { request, candidates } = await exploreCandidates(this.d.explore, planId);
    const areaChosen = typeof request.where === 'object' && 'areas' in request.where;
    return { cands: candidates, perAreaMax: areaChosen ? MAX_PICKS : PER_AREA_MAX };
  }
}
