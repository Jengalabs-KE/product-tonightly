import type { Vote } from '../flows/payloads.js';

/**
 * What this service needs from the Huddle engine (packages/huddle-engine, built in parallel).
 * This is our side of the contract; an adapter maps it onto the engine's real API once it lands.
 * Members on WhatsApp are identified by an opaque member ref ("wa:ph_..."), never a phone number.
 */
export interface PitchSummary {
  pitchId: string;
  placeName: string;
  area?: string;
  /** Display string in local currency, for example "KSh 1,800". */
  pricePerHead?: string;
  /** 18+ only. The plan can go there only when everyone in it has said they are 18 or older. */
  adultsOnly?: boolean;
}

export type PlanStatus = 'open' | 'locked' | 'ended' | 'cancelled';

export interface PlanSummary {
  planId: string;
  /** The 6-letter keycode in the share link. */
  code: string;
  occasion: string;
  organiserFirstName: string;
  organiserRef: string;
  windowStart: Date;
  windowEnd: Date;
  deadline: Date;
  status: PlanStatus;
  pitches: PitchSummary[];
  /** Left out when the winner is an event that was called off: nothing may say "It's on" then. */
  winner?: PitchSummary;
  /** The winning event, when it was cancelled or postponed. */
  calledOff?: { name: string; how: 'cancelled' | 'postponed' };
  inCount: number;
  maxMembers: number;
}

export interface Tally {
  in: number;
  maybe: number;
  pass: number;
}

export type JoinResult = { ok: true; alreadyIn: boolean; waitingPosition?: number } | { ok: false; reason: 'not_found' | 'closed' | 'full' | 'approval_needed' };
export type VoteResult = { ok: true; tally: Tally } | { ok: false; reason: 'not_member' | 'locked' | 'unknown_pitch' | 'out' };

export interface HuddleClient {
  /** `byRef`: who asked (WhatsApp ref), so guesses of the 6-letter keycode can be limited per person. */
  findPlanByCode(code: string, byRef?: string): Promise<PlanSummary | null>;
  getPlan(planId: string): Promise<PlanSummary | null>;
  join(planId: string, memberRef: string, firstName?: string): Promise<JoinResult>;
  isMember(planId: string, memberRef: string): Promise<boolean>;
  memberVotes(planId: string, memberRef: string): Promise<Record<string, Vote>>;
  vote(planId: string, memberRef: string, pitchId: string, vote: Vote): Promise<VoteResult>;
  cantMakeIt(planId: string, memberRef: string): Promise<{ ok: boolean }>;
  /** True when the plan has an 18+ place and this person, who is in it, has not said they are 18 or older. */
  ageNeeded(planId: string, memberRef: string): Promise<boolean>;
  /** Saves what the person said about themselves. Only a yes counts as confirmed. */
  setAge(memberRef: string, is18Plus: boolean): Promise<void>;
  /** `waitingPosition`: the plan has its most people going, so they wait in line (T36). */
  rejoin(planId: string, memberRef: string): Promise<{ ok: boolean; waitingPosition?: number }>;
  /** Members who have not voted yet (for reminders). */
  pendingVoters(planId: string): Promise<string[]>;
  votedCount(planId: string): Promise<number>;
}

interface MockPlan extends PlanSummary {
  members: Map<string, { firstName?: string; out: boolean }>;
  votes: Map<string, Map<string, Vote>>;
}

/**
 * In-memory stand-in for the Huddle engine. `lock` uses a simple stand-in rule (most "in",
 * then fewest "pass"); the real engine scores per docs/product/04-group-decision.md.
 */
export class MockHuddleClient implements HuddleClient {
  private readonly plans = new Map<string, MockPlan>();
  readonly declared18Plus = new Map<string, boolean>();

  addPlan(p: Omit<PlanSummary, 'inCount' | 'status'> & { status?: PlanStatus }): void {
    this.plans.set(p.planId, { ...p, status: p.status ?? 'open', inCount: 1, members: new Map([[p.organiserRef, { firstName: p.organiserFirstName, out: false }]]), votes: new Map() });
  }

  async findPlanByCode(code: string): Promise<PlanSummary | null> {
    for (const p of this.plans.values()) if (p.code.toUpperCase() === code.toUpperCase()) return this.summary(p);
    return null;
  }

  async getPlan(planId: string): Promise<PlanSummary | null> {
    const p = this.plans.get(planId);
    return p ? this.summary(p) : null;
  }

  async join(planId: string, memberRef: string, firstName?: string): Promise<JoinResult> {
    const p = this.plans.get(planId);
    if (!p) return { ok: false, reason: 'not_found' };
    if (p.status !== 'open') return { ok: false, reason: 'closed' };
    const existing = p.members.get(memberRef);
    if (existing) {
      existing.out = false;
      return { ok: true, alreadyIn: true };
    }
    if (p.members.size >= p.maxMembers) return { ok: false, reason: 'full' };
    p.members.set(memberRef, { ...(firstName ? { firstName } : {}), out: false });
    return { ok: true, alreadyIn: false };
  }

  async isMember(planId: string, memberRef: string): Promise<boolean> {
    return this.plans.get(planId)?.members.has(memberRef) ?? false;
  }

  async memberVotes(planId: string, memberRef: string): Promise<Record<string, Vote>> {
    return Object.fromEntries(this.plans.get(planId)?.votes.get(memberRef) ?? []);
  }

  async vote(planId: string, memberRef: string, pitchId: string, vote: Vote): Promise<VoteResult> {
    const p = this.plans.get(planId);
    const m = p?.members.get(memberRef);
    if (!p || !m) return { ok: false, reason: 'not_member' };
    if (p.status !== 'open') return { ok: false, reason: 'locked' };
    if (m.out) return { ok: false, reason: 'out' };
    if (!p.pitches.some((x) => x.pitchId === pitchId)) return { ok: false, reason: 'unknown_pitch' };
    if (!p.votes.has(memberRef)) p.votes.set(memberRef, new Map());
    p.votes.get(memberRef)!.set(pitchId, vote);
    return { ok: true, tally: this.tally(p, pitchId) };
  }

  async cantMakeIt(planId: string, memberRef: string): Promise<{ ok: boolean }> {
    const m = this.plans.get(planId)?.members.get(memberRef);
    if (!m) return { ok: false };
    m.out = true;
    return { ok: true };
  }

  async rejoin(planId: string, memberRef: string): Promise<{ ok: boolean }> {
    const p = this.plans.get(planId);
    const m = p?.members.get(memberRef);
    if (!p || !m || p.status === 'ended' || p.status === 'cancelled') return { ok: false };
    m.out = false;
    return { ok: true };
  }

  async ageNeeded(planId: string, memberRef: string): Promise<boolean> {
    const p = this.plans.get(planId);
    const m = p?.members.get(memberRef);
    return Boolean(p && m && !m.out && p.pitches.some((x) => x.adultsOnly) && this.declared18Plus.get(memberRef) !== true);
  }

  async setAge(memberRef: string, is18Plus: boolean): Promise<void> {
    this.declared18Plus.set(memberRef, is18Plus);
  }

  async pendingVoters(planId: string): Promise<string[]> {
    const p = this.plans.get(planId);
    if (!p) return [];
    return [...p.members.entries()].filter(([ref, m]) => !m.out && !(p.votes.get(ref)?.size)).map(([ref]) => ref);
  }

  async votedCount(planId: string): Promise<number> {
    const p = this.plans.get(planId);
    if (!p) return 0;
    return [...p.members.entries()].filter(([ref, m]) => !m.out && (p.votes.get(ref)?.size ?? 0) > 0).length;
  }

  /** Test and simulator helper: lock the plan and pick a winner with the stand-in rule. */
  lock(planId: string): PitchSummary | undefined {
    const p = this.plans.get(planId);
    if (!p) return undefined;
    const score = (pitchId: string) => {
      const t = this.tally(p, pitchId);
      return t.in * 100 + t.maybe * 10 - t.pass;
    };
    const winner = [...p.pitches].sort((a, b) => score(b.pitchId) - score(a.pitchId))[0];
    p.status = 'locked';
    if (winner) p.winner = winner;
    return winner;
  }

  setStatus(planId: string, status: PlanStatus): void {
    const p = this.plans.get(planId);
    if (p) p.status = status;
  }

  private tally(p: MockPlan, pitchId: string): Tally {
    const t: Tally = { in: 0, maybe: 0, pass: 0 };
    for (const [ref, votes] of p.votes) {
      if (p.members.get(ref)?.out) continue;
      const v = votes.get(pitchId);
      if (v) t[v]++;
    }
    return t;
  }

  private summary(p: MockPlan): PlanSummary {
    const { members, votes, ...rest } = p;
    void votes;
    return { ...rest, pitches: [...p.pitches], inCount: [...members.values()].filter((m) => !m.out).length };
  }
}
