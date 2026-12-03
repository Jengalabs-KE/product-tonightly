/**
 * The group loop on the phone (plan/12 1.0 to 1.9, 2.3): who leads, who is in, the head count and when
 * a hold may be offered. The API is the judge of every rule; this only decides what to show, and it
 * follows the same numbers (K1 to K24 in plan/12 1.6).
 */
import type { Pitch, Plan, PlanMember, Totals } from "./types";

export type PlanLoop = NonNullable<Plan["loop"]>;
export const isLoopPlan = (p: Pick<Plan, "loop">): p is Pick<Plan, "loop"> & { loop: PlanLoop } => !!p.loop;
export const isSimple = (p: Pick<Plan, "loop">): boolean => p.loop?.mode === "simple";
export const isRsvp = (p: Pick<Plan, "loop">): boolean => p.loop?.shape === "rsvp";

export const MIN = 60_000;
export const HOUR = 3_600_000;

/** Weekday (0 Sunday) and minutes after midnight in Nairobi. */
export function nairobiParts(ms: number, tz = "Africa/Nairobi"): { weekday: number; minutes: number } {
  const f = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", hour: "numeric", minute: "numeric", hourCycle: "h23" }).formatToParts(new Date(ms));
  const get = (t: string) => f.find((x) => x.type === t)?.value ?? "0";
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return { weekday: days.indexOf(get("weekday")), minutes: Number(get("hour")) * 60 + Number(get("minute")) };
}

/** The table time: the agreed window's start, else the proposed one's. */
export function tableTime(plan: Pick<Plan, "agreedWindow" | "proposedWindow">): number | null {
  const w = plan.agreedWindow ?? plan.proposedWindow;
  return w ? Date.parse(w.start) : null;
}

export interface Standing {
  pitch: Pitch;
  picks: number;
  maybe: number;
  pass: number;
}

/** Places by In first (a Simple-mode pick is an In), fewest Pass next, then the order they were added. Counts only. */
export function standings(pitches: readonly Pitch[], totals: Totals | null): Standing[] {
  const by = new Map((totals?.pitches ?? []).map((t) => [t.pitchId, t]));
  return pitches
    .filter((p) => p.status === "active")
    .map((pitch) => {
      const t = by.get(pitch.id);
      return { pitch, picks: (t?.love ?? 0) + (t?.in ?? 0), maybe: t?.maybe ?? 0, pass: t?.pass ?? 0 };
    })
    .sort((a, b) => b.picks - a.picks || a.pass - b.pass || Date.parse(a.pitch.createdAt) - Date.parse(b.pitch.createdAt));
}

export function leader(pitches: readonly Pitch[], totals: Totals | null): Standing | null {
  const s = standings(pitches, totals);
  return s[0] ?? null;
}

/** Everyone who is in (member or guest), as the head count the booking will use unless set by hand. */
export function inCount(members: readonly PlanMember[]): number {
  return members.filter((m) => m.state === "in" && m.joinApproved).length;
}

export function headCountOf(plan: Pick<Plan, "loop" | "members">): number {
  return plan.loop?.headCount ?? Math.max(1, inCount(plan.members));
}

/** People who joined themselves (in the app, by link or keycode): the rest were added by the organiser. */
export function joinedHere(members: readonly PlanMember[]): number {
  return members.filter((m) => m.state === "in" && m.joinApproved && m.joinedVia !== "added_by_organiser").length;
}

/** Members who have not answered yet: invited and quiet. Silence is not a vote, so they are named only here. */
export function silentMembers(plan: Pick<Plan, "members" | "organiserId">): PlanMember[] {
  return plan.members.filter((m) => m.state === "invited" && m.joinApproved && m.userId !== plan.organiserId);
}

/** K7: the hold's "confirm by" time, K1 plus 20 minutes (shape D: K4 plus 20 minutes). */
export function holdConfirmBy(plan: Pick<Plan, "loop">): number | null {
  const l = plan.loop;
  if (!l) return null;
  const base = l.shape === "rsvp" ? l.rsvpBy : l.cutoff;
  return base ? Date.parse(base) + 20 * MIN : null;
}

export type HoldWhy = "not_loop" | "not_open" | "no_cutoff" | "past" | "too_late" | "too_close" | "outside_hours" | "has_booking";
export type HoldOffer = { ok: true; confirmBy: number; table: number } | { ok: false; why: HoldWhy };

/**
 * Whether the hold sheet is offered (plan/12 2.3): the plan is open (or shape D), the booking has not
 * started, K7 is still ahead and inside the agent's sending window K6 (09:00 to 21:00), and the table
 * time is inside desk hours K24 (Thursday to Sunday, 10:00 to 21:00) while a person stands in for the agent.
 */
export function holdOffer(i: { plan: Pick<Plan, "loop" | "status" | "agreedWindow" | "proposedWindow">; now: number; hasBooking: boolean }): HoldOffer {
  const { plan, now } = i;
  if (!plan.loop) return { ok: false, why: "not_loop" };
  if (i.hasBooking) return { ok: false, why: "has_booking" };
  const openOrRsvp = ["gathering", "voting", "draft"].includes(plan.status) || (plan.loop.shape === "rsvp" && plan.status === "locked");
  if (!openOrRsvp) return { ok: false, why: "not_open" };
  const confirmBy = holdConfirmBy(plan);
  const table = tableTime(plan);
  if (confirmBy === null || table === null) return { ok: false, why: "no_cutoff" };
  if (confirmBy <= now) return { ok: false, why: "past" };
  const k7 = nairobiParts(confirmBy);
  if (k7.minutes < 9 * 60 || k7.minutes > 21 * 60) return { ok: false, why: "too_late" };
  // K6: the agent does not send inside 2 hours of the table time, so neither does the desk.
  if (table - confirmBy < 2 * HOUR) return { ok: false, why: "too_close" };
  const t = nairobiParts(table);
  const deskDay = t.weekday === 0 || t.weekday >= 4;
  if (!deskDay || t.minutes < 10 * 60 || t.minutes > 21 * 60) return { ok: false, why: "outside_hours" };
  return { ok: true, confirmBy, table };
}

/** The lock prompt of T3 (1.3), as the organiser sees it: 2 or more In on the leader, nobody passed, and most of the head count in. */
export function lockPrompt(i: { plan: Plan; pitches: readonly Pitch[]; totals: Totals | null; now: number }): Standing | null {
  const l = leader(i.pitches, i.totals);
  if (!l || !i.plan.loop) return null;
  const open = ["gathering", "voting"].includes(i.plan.status);
  if (!open) return null;
  const head = headCountOf(i.plan);
  const wholeGroup = inCount(i.plan.members) >= 2 && (i.totals?.voters ?? 0) >= inCount(i.plan.members) && inCount(i.plan.members) === head;
  // K5: 2 or more In on the leader, nobody passed, and more than half the head count in, or 2 hours since sharing.
  const early = l.picks >= 2 && l.pass === 0 && (l.picks * 2 > head || i.now - Date.parse(i.plan.createdAt) >= 2 * HOUR);
  return early || wholeGroup ? l : null;
}

export interface Snapshot {
  status: string;
  winner: string | null;
  start: string | null;
  pitches: number;
  head: number;
  mode: string | null;
}

export function snapshotOf(i: { plan: Plan; pitches: readonly Pitch[]; totals: Totals | null }): Snapshot {
  const l = leader(i.pitches, i.totals);
  return {
    status: i.plan.status,
    winner: i.plan.loop?.decidedPitchId ?? l?.pitch.id ?? null,
    start: (i.plan.agreedWindow ?? i.plan.proposedWindow)?.start ?? null,
    pitches: i.pitches.filter((p) => p.status === "active").length,
    head: headCountOf(i.plan),
    mode: i.plan.loop?.mode ?? null,
  };
}

/** The first thing that changed since the last time this phone looked, or null. */
export function firstChange(prev: Snapshot | null, next: Snapshot): { kind: "status" | "winner" | "time" | "place_added" | "head_count" | "mode"; key: string } | null {
  if (!prev) return null;
  if (prev.mode === "simple" && next.mode === "open") return { kind: "mode", key: "mode" };
  if (prev.start !== next.start) return { kind: "time", key: next.start ?? "" };
  if (next.pitches > prev.pitches && prev.status === next.status || (next.pitches > prev.pitches && ["gathering", "voting"].includes(next.status))) return { kind: "place_added", key: "pitch" };
  if (prev.status !== next.status) return { kind: "status", key: next.status };
  if (prev.winner !== next.winner && next.winner) return { kind: "winner", key: next.winner };
  if (prev.head !== next.head) return { kind: "head_count", key: String(next.head) };
  return null;
}
