/**
 * The plan walk: a scenario's path through the plan state machine of
 * `plan/12` 1.3, on the fixed clock, with the timers (K numbers) it arms.
 *
 * Today the walk checks the path against the transition table below (a copy
 * of 1.3, kept in the test suite as the oracle). When G3 merges, a driver for
 * the API takes the same steps and the same checks run against real plans.
 *
 * G10's pass line (plan/12 7.2): every scenario ends in `happened`,
 * `cancelled` or `expired`, and no timer is left pending. `end()` checks both.
 */
import { FakeClock } from "../../fakes/clock.js";
import type { PlanState, Shape } from "./engine.js";

export type TName =
  | "T1" | "T2" | "T3" | "T4" | "T5" | "T7" | "T8" | "T9a" | "T9b" | "T10" | "T11" | "T12"
  | "T7t" | "T13" | "T14" | "T15" | "T16" | "T17" | "T18" | "T19" | "T20" | "T21" | "T22" | "T23" | "T25";

const LIVE: PlanState[] = ["open", "locked", "booking", "booked"];
const AFTER_LOCK: PlanState[] = ["locked", "booking", "booked"];
const TERMINAL: PlanState[] = ["happened", "cancelled", "expired"];

/** `to: "same"` keeps the state. Several `to` values mean the step names one. */
const TABLE: Record<TName, { from: PlanState[]; to: PlanState[] | "same"; what: string }> = {
  T1: { from: ["draft"], to: ["open", "locked"], what: "Share the link" },
  T2: { from: ["open"], to: ["locked"], what: "Just pick" },
  T3: { from: ["open"], to: ["locked"], what: "The lock prompt" },
  T4: { from: ["open"], to: ["locked"], what: "Cutoff (K1), then K2" },
  T5: { from: ["open"], to: ["locked"], what: "We decided in the chat" },
  T7: { from: ["locked"], to: ["booking"], what: "Book, or a self route" },
  T7t: { from: ["booking"], to: "same", what: "Take over yourself: withdraws the agent's attempt first, then a self route" },
  T8: { from: ["booking"], to: ["booked"], what: "The venue's yes, They said yes, or We're going anyway" },
  T9a: { from: ["booking"], to: ["locked"], what: "Agent route: no, K11, or send failed" },
  T9b: { from: ["booking"], to: ["locked"], what: "Self route: They said no, Wrong number, No answer" },
  T10: { from: ["locked", "booked"], to: ["open"], what: "Re-open the vote" },
  T11: { from: AFTER_LOCK, to: ["happened"], what: "We're here, or Yes, we went" },
  T12: { from: ["draft", ...LIVE], to: ["cancelled"], what: "Cancel" },
  T13: { from: LIVE, to: "same", what: "Move to another day" },
  T14: { from: LIVE, to: "same", what: "Start my own plan from this one" },
  T15: { from: TERMINAL, to: "same", what: "Repeat this plan, or the weekly prompt" },
  T16: { from: LIVE, to: "same", what: "A co-organiser is added" },
  T17: { from: AFTER_LOCK, to: ["expired"], what: "K22" },
  T18: { from: AFTER_LOCK, to: "same", what: "Ask for another place" },
  T19: { from: AFTER_LOCK, to: "same", what: "Keep, or K17" },
  T20: { from: AFTER_LOCK, to: ["locked"], what: "Swap or Pick another" },
  T21: { from: AFTER_LOCK, to: ["locked"], what: "Quick re-pick ends" },
  T22: { from: ["open", "locked"], to: "same", what: "Ask them to hold a table" },
  T23: { from: ["open", "locked"], to: ["open", "locked", "booked"], what: "Hold confirmed or released" },
  T25: { from: ["booked"], to: ["locked"], what: "Table lost" },
};

export interface WalkStep {
  t: TName;
  from: PlanState;
  to: PlanState;
  at: number;
}

export class IllegalStep extends Error {}

/**
 * One hold per crew per night (plan/12 2.6 rule 8, 1.10): the plans of one
 * crew on one night share a register, so a second plan cannot ask for a table
 * while the first holds one. The real rule waits for G2 and G8; this is the
 * oracle's copy of it.
 */
export class HoldRegister {
  private readonly holders = new Map<string, string>();

  claim(crewNight: string, planId: string): void {
    const holder = this.holders.get(crewNight);
    if (holder !== undefined && holder !== planId) {
      throw new IllegalStep(`Only one plan per crew per night holds a table (${holder} holds it).`);
    }
    this.holders.set(crewNight, planId);
  }

  release(crewNight: string, planId: string): void {
    if (this.holders.get(crewNight) === planId) this.holders.delete(crewNight);
  }
}

export interface WalkOptions {
  holds?: HoldRegister;
  planId?: string;
  crewNight?: string;
}

export class PlanWalk {
  readonly clock: FakeClock;
  state: PlanState = "draft";
  readonly steps: WalkStep[] = [];
  private readonly timers = new Map<string, number>();
  /** One active booking attempt per plan (T7). */
  private attempt = false;
  /** One hold per plan (T22). */
  private hold = false;
  /** Attempts withdrawn by a take-over (T7t). */
  withdrawn = 0;

  private releaseHold(): void {
    if (this.hold && this.opts.holds && this.opts.crewNight) this.opts.holds.release(this.opts.crewNight, this.opts.planId ?? "plan");
    this.hold = false;
  }

  constructor(
    readonly shape: Shape,
    start: number,
    private readonly opts: WalkOptions = {},
  ) {
    this.clock = new FakeClock(start);
  }

  now(): number {
    return this.clock.now().getTime();
  }

  /** Move the clock to `t` (never backwards, never past a pending timer). */
  to(t: number): this {
    const now = this.now();
    if (t < now) throw new IllegalStep(`The clock cannot go back (${new Date(t).toISOString()} < ${new Date(now).toISOString()}).`);
    const passed = [...this.timers].filter(([, when]) => when < t).map(([name]) => name).sort();
    if (passed.length > 0) {
      throw new IllegalStep(`The clock cannot pass pending timers ${passed.join(", ")}: fire or cancel them first.`);
    }
    this.clock.advance(t - now);
    return this;
  }

  /** Take one transition. `to` names the state when the step allows several. */
  go(t: TName, to?: PlanState): this {
    const rule = TABLE[t];
    if (!rule.from.includes(this.state)) {
      throw new IllegalStep(`${t} (${rule.what}) cannot start from ${this.state}.`);
    }
    let next: PlanState;
    if (rule.to === "same") next = this.state;
    else if (t === "T1") next = this.shape === "rsvp" ? "locked" : "open";
    else if (to) {
      if (!rule.to.includes(to)) throw new IllegalStep(`${t} cannot end in ${to}.`);
      next = to;
    } else if (rule.to.length === 1) next = rule.to[0]!;
    else throw new IllegalStep(`${t} needs a target state.`);

    if (t === "T7") {
      if (this.attempt) throw new IllegalStep("One active booking attempt per plan.");
      this.attempt = true;
    }
    if (t === "T7t") {
      // The agent's attempt is withdrawn first; the self route is then the one active attempt.
      if (!this.attempt) throw new IllegalStep("There is no attempt to take over.");
      this.withdrawn++;
    }
    if (t === "T22") {
      if (this.state === "locked" && this.shape !== "rsvp") throw new IllegalStep("A locked plan asks for a hold only on shape D.");
      if (this.hold) throw new IllegalStep("One hold per plan.");
      if (this.opts.holds && this.opts.crewNight) this.opts.holds.claim(this.opts.crewNight, this.opts.planId ?? "plan");
      this.hold = true;
    }
    if (t === "T23") {
      // 1.3: a hold confirms only when the plan locks, so `booked` comes only from `locked`.
      if (!this.hold) throw new IllegalStep("T23 needs a hold.");
      if (next === "booked" && this.state !== "locked") throw new IllegalStep("A hold confirms only when the plan has locked.");
    }
    // Any step that leaves `booking` ends the attempt (T8, T9a, T9b, T10, T12, T17, T20, T21, T25, T11).
    if (this.state === "booking" && next !== "booking") this.attempt = false;
    // plan/12 T10, 2.3, 2.5: a re-open, a move, a swap or a quick re-pick, a hold answer or a cancel ends the hold.
    if (t === "T23" || t === "T12" || t === "T10" || t === "T13" || t === "T20" || t === "T21") this.releaseHold();
    this.steps.push({ t, from: this.state, to: next, at: this.now() });
    this.state = next;
    return this;
  }

  /** Arm a timer (a K number, or a K number with a suffix such as "K12-second"). */
  arm(name: string, when: number): this {
    if (this.timers.has(name)) throw new IllegalStep(`${name} is already armed.`);
    if (TERMINAL.includes(this.state)) throw new IllegalStep(`No timer is armed on a ${this.state} plan.`);
    this.timers.set(name, when);
    return this;
  }

  /** Move to the timer's time and fire it. */
  fire(name: string): this {
    const when = this.timers.get(name);
    if (when === undefined) throw new IllegalStep(`${name} is not armed.`);
    this.to(Math.max(when, this.now()));
    this.timers.delete(name);
    return this;
  }

  /** The plan no longer needs this timer (a lock, a cancel, an answer). */
  cancel(name: string): this {
    if (!this.timers.delete(name)) throw new IllegalStep(`${name} is not armed.`);
    return this;
  }

  pendingTimers(): string[] {
    return [...this.timers.keys()].sort();
  }

  /** G10's pass line: an end state, and no timer left pending. */
  end(): { state: PlanState; steps: TName[] } {
    if (!TERMINAL.includes(this.state)) throw new IllegalStep(`The plan ended in ${this.state}, not an end state.`);
    if (this.timers.size > 0) throw new IllegalStep(`Timers left pending: ${this.pendingTimers().join(", ")}.`);
    return { state: this.state, steps: this.steps.map((s) => s.t) };
  }
}

export const END_STATES: readonly PlanState[] = TERMINAL;
