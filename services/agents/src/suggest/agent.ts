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
 */
import type { AuditLog } from '../audit/log.js';
import { formatKes } from '../util/text.js';

export type SuggestTrigger = 'picks' | 'more_ideas' | 'replan';

export const SUGGEST_CAPS = { picks: 1, more_ideas: 2 } as const;
export const MAX_PICKS = 3;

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
  /** Every member's budget fits comfortably. */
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

/** "Fits everyone's needs · Westlands · about KSh 1,500 a head · everyone within 30 min". Built from record fields. */
export function pickReason(c: RankedCandidate, groupSize: number): string {
  const bits: string[] = [];
  bits.push(c.publicFlags.length === 0 ? (groupSize > 1 ? "Fits everyone's needs" : 'Fits your needs') : 'Worth a look');
  // The engine's line, when there is one: the same reason Today and Explore show.
  if (c.reason) return [...bits, c.reason].join(' · ').slice(0, 140);
  if (c.area) bits.push(c.area);
  if (c.priceFromKes !== undefined) bits.push(c.kind === 'event' ? (c.priceFromKes === 0 ? 'free entry' : `from ${formatKes(c.priceFromKes)}`) : `about ${formatKes(c.priceFromKes)} a head`);
  if (c.fitsEveryBudget && groupSize > 1) bits.push("fits everyone's budget");
  // A travel time in a small group hints where someone starts, so it is said for 4 or more (as the Plan summary does).
  if (groupSize >= 4 && c.longestTravelMin !== undefined && Number.isFinite(c.longestTravelMin)) {
    bits.push(`everyone within ${Math.max(5, Math.ceil(c.longestTravelMin / 5) * 5)} min`);
  }
  return bits.join(' · ').slice(0, 140);
}

/** Up to 3 eligible, unpitched, unpromoted candidates, best first, at most 2 per area. */
export function choosePicks(cands: RankedCandidate[], already: Set<string>, groupSize: number, max = MAX_PICKS): Pick[] {
  const out: Pick[] = [];
  const perArea = new Map<string, number>();
  const sorted = [...cands].sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : 1));
  for (const c of sorted) {
    if (out.length >= max) break;
    if (!c.eligible || c.promoted || already.has(c.id)) continue;
    const area = (c.area ?? '').toLowerCase();
    if (area && (perArea.get(area) ?? 0) >= 2) continue;
    perArea.set(area, (perArea.get(area) ?? 0) + 1);
    out.push({ id: c.id, kind: c.kind, reason: pickReason(c, groupSize), flags: c.publicFlags });
  }
  return out;
}

export class SuggestAgent {
  constructor(private readonly d: { ports: SuggestPorts; audit?: AuditLog }) {}

  async run(q: { planId: string; trigger: SuggestTrigger; groupSize: number; tillyPicksOn: boolean; byUserId?: string }): Promise<SuggestResult> {
    if (!q.tillyPicksOn) return { kind: 'off', message: SUGGEST_COPY.off };
    const used = await this.d.ports.runsSoFar(q.planId);
    const bucket = q.trigger === 'picks' ? 'picks' : 'more_ideas';
    if (used[bucket] >= SUGGEST_CAPS[bucket]) {
      this.d.audit?.write({ subjectId: q.planId, userId: q.byUserId, actor: 'agent', action: 'suggest.capped', detail: { trigger: q.trigger } });
      return { kind: 'capped', message: SUGGEST_COPY.capped };
    }
    const [cands, already] = await Promise.all([this.d.ports.rankCandidates(q.planId, q.trigger), this.d.ports.pitchedIds(q.planId)]);
    const picks = choosePicks(cands, already, q.groupSize);
    this.d.audit?.write({ subjectId: q.planId, userId: q.byUserId, actor: 'agent', action: 'suggest.ran', detail: { trigger: q.trigger, candidates: cands.length, picks: picks.length } });
    if (!picks.length) return { kind: 'nothing_fits', message: SUGGEST_COPY.nothingFits };
    const saved = await this.d.ports.savePicks(q.planId, q.trigger, picks);
    if (!saved.length) return { kind: 'nothing_fits', message: SUGGEST_COPY.nothingFits };
    const after = { ...used, [bucket]: used[bucket] + 1 };
    return { kind: 'picked', picks: saved, runsLeft: { picks: SUGGEST_CAPS.picks - after.picks, more_ideas: SUGGEST_CAPS.more_ideas - after.more_ideas } };
  }
}
