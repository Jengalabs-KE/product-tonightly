import { z } from "zod";

/**
 * Free and paid limits (plan 19 row B2, brief `briefs/pb2b-limits.md`). The one place every price
 * and limit lives: the phone app, the web app, the API and the notify service all read it, so
 * Nilay's answers to the B2 decision row (task pbb1) land as one change here.
 *
 * Every figure is an Example until `decided` is true. Nobody pays: `plusOnSale` is false, so every
 * upgrade tap ends at "Payment is not open yet". No payment state is stored anywhere (row B3).
 *
 * The rule every screen keeps: a limit never stops anyone starting a plan, adding people, joining,
 * voting, deciding, inviting or booking. It only caps Tilly asks and how many people Tilly reminds.
 */

export type TierId = "free" | "plus";

export interface CompareRow {
  id: string;
  label: string;
  free: string;
  plus: string;
  group: string;
  /** False hides the row: no decision or build behind it yet (brief question 8). */
  shown: boolean;
  /** The row's figures are prices or limits, so they carry the Example tag until decided. */
  figure: boolean;
}

export interface TierSettings {
  /** True hides every "Example" tag: Nilay has decided the B2 row. */
  decided: boolean;
  /** False sends every upgrade to "Payment is not open yet". */
  plusOnSale: boolean;
  free: { asksPerDay: number; remindPerPlan: number };
  plus: { asksPerDay: number; remindPerPlan: number; priceMonthKes: number; priceYearKes: number };
  group: { priceMonthKes: number; shown: boolean };
  /** When the quiet "near the limit" lines appear (brief question 6). */
  near: { asksLeft: number; peopleBelow: number };
  /** Asks come back at midnight in this time zone (Nairobi, UTC+3, no daylight saving). */
  resetTimeZone: string;
}

/**
 * The figures. Free asks are 20 a day, the cap the server already runs (decision 18 era, MVP_LIMITS),
 * so no screen ever shows a number the server does not keep; the prototype drew 10 (brief question 2).
 * The rest are the prototype's Examples.
 */
export const TIERS: TierSettings = {
  decided: false,
  plusOnSale: false,
  free: { asksPerDay: 20, remindPerPlan: 15 },
  plus: { asksPerDay: 60, remindPerPlan: 40, priceMonthKes: 299, priceYearKes: 2500 },
  group: { priceMonthKes: 799, shown: true },
  near: { asksLeft: 2, peopleBelow: 3 },
  resetTimeZone: "Africa/Nairobi",
};

export function formatKes(n: number): string {
  return `KES ${Math.round(n).toLocaleString("en-US")}`;
}

/** What a year of Plus saves against twelve months, worked out from the two prices (never typed). */
export function yearlySaving(t: TierSettings = TIERS): { kes: number; label: string | null } {
  const kes = t.plus.priceMonthKes * 12 - t.plus.priceYearKes;
  return { kes, label: kes > 0 ? `Save ${formatKes(kes)} a year` : null };
}

/**
 * The comparison table's rows. Priority booking, promoted cards and crew perks are hidden: nothing is
 * decided or built behind them (promoted placements start in V2, decision 20). Flip `shown` to show one.
 */
export function compareRows(t: TierSettings = TIERS, opts: { all?: boolean } = {}): CompareRow[] {
  const rows: CompareRow[] = [
    { id: "price", label: "Price a month", free: formatKes(0), plus: formatKes(t.plus.priceMonthKes), group: formatKes(t.group.priceMonthKes), shown: true, figure: true },
    { id: "plans", label: "Plans and voting", free: "Yes", plus: "Yes", group: "Yes", shown: true, figure: false },
    { id: "explore", label: "Explore and trending", free: "Yes", plus: "Yes", group: "Yes", shown: true, figure: false },
    { id: "asks", label: "Tilly asks a day", free: String(t.free.asksPerDay), plus: String(t.plus.asksPerDay), group: String(t.plus.asksPerDay), shown: true, figure: true },
    { id: "remind", label: "Tilly reminds people in a plan", free: String(t.free.remindPerPlan), plus: String(t.plus.remindPerPlan), group: String(t.plus.remindPerPlan), shown: true, figure: true },
    { id: "priority", label: "Priority booking", free: "—", plus: "Yes", group: "Yes", shown: false, figure: false },
    { id: "promoted", label: "Promoted cards", free: "Some", plus: "None", group: "None", shown: false, figure: false },
    { id: "perks", label: "Perks for your crew", free: "—", plus: "—", group: "Yes", shown: false, figure: false },
  ];
  return opts.all ? rows : rows.filter((r) => r.shown);
}

export const FAIR_RANKING_LINE = "Ratings, the order of places and Tilly's picks are the same on every plan.";

/** The organiser's plan sets a plan's reminder limit (brief question 5). Nobody is on Plus yet. */
export function remindLimitFor(organiserTier: TierId, t: TierSettings = TIERS): number {
  return organiserTier === "plus" ? t.plus.remindPerPlan : t.free.remindPerPlan;
}

export function asksPerDayFor(tier: TierId, t: TierSettings = TIERS): number {
  return tier === "plus" ? t.plus.asksPerDay : t.free.asksPerDay;
}

export interface PlanPerson {
  userId: string;
  organiser: boolean;
  /** When they were added; the first added are reminded first. */
  addedAt: Date | string;
}

/**
 * Who Tilly reminds in a plan: the organiser, then people in the order they were added, up to the
 * limit. Everyone else still joins, sees the plan and votes; only Tilly's reminders skip them.
 */
export function remindedSet(people: readonly PlanPerson[], limit: number): Set<string> {
  const ms = (v: Date | string) => (v instanceof Date ? v.getTime() : Date.parse(v));
  const ordered = [...people].sort(
    (a, b) => Number(b.organiser) - Number(a.organiser) || ms(a.addedAt) - ms(b.addedAt) || (a.userId < b.userId ? -1 : a.userId > b.userId ? 1 : 0),
  );
  return new Set(ordered.slice(0, Math.max(0, limit)).map((p) => p.userId));
}

/** The quiet line on the people list, or null below the near point (and always null on Plus). */
export function peopleLine(count: number, organiserTier: TierId, t: TierSettings = TIERS): { text: string; atLimit: boolean } | null {
  if (organiserTier === "plus") return null;
  const limit = remindLimitFor(organiserTier, t);
  if (count > limit) return { text: `${count} people in this plan. Tilly reminds the first ${limit}.`, atLimit: true };
  if (count >= limit - t.near.peopleBelow) return { text: `${count} added · Tilly reminds up to ${limit} on a free plan`, atLimit: false };
  return null;
}

/**
 * The quiet line above Tilly's box. Null when the count did not load (never a guessed number), and
 * null while more than `near.asksLeft` are left.
 */
export function asksLine(quota: { asksLeft: number } | null | undefined, t: TierSettings = TIERS): string | null {
  if (!quota || !Number.isFinite(quota.asksLeft)) return null;
  if (quota.asksLeft <= 0) return "No asks left today";
  if (quota.asksLeft <= t.near.asksLeft) return `${quota.asksLeft} ${quota.asksLeft === 1 ? "ask" : "asks"} left today`;
  return null;
}

/** The next midnight in the reset zone (Nairobi is UTC+3 all year), as an instant. */
export function nextResetAt(now: Date): Date {
  const offsetMs = 3 * 3_600_000;
  const local = new Date(now.getTime() + offsetMs);
  const midnight = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + 1);
  return new Date(midnight - offsetMs);
}

/** The Nairobi day (YYYY-MM-DD) an instant falls in: an ask counts for the day it was sent. */
export function resetDayOf(at: Date): string {
  return new Date(at.getTime() + 3 * 3_600_000).toISOString().slice(0, 10);
}

// The plan page in Me (`GET /me/plan`) and "Tell me when it opens" ------------------------------

export const MyPlan = z.object({
  tier: z.enum(["free", "plus"]),
  /** Null when today's count could not be read: the app then shows no number. */
  asksUsedToday: z.number().int().min(0).nullable(),
  asksPerDay: z.number().int().min(0),
  remindPerPlan: z.number().int().min(0),
  /** The next midnight, Nairobi time. */
  resetsAt: z.string(),
  /** "Tell me when it opens": when they asked, or null. Nothing is sent now. */
  notifyWhenOpenAt: z.string().nullable(),
});
export type MyPlan = z.infer<typeof MyPlan>;

export const tierRoutes = {
  getMyPlan: {
    method: "GET", path: "/me/plan", access: "member", limit: "read", response: MyPlan, status: 200,
    summary: "Your Plansy plan: today's Tilly asks, the reminder limit and when asks come back.",
  },
  notifyWhenPlusOpens: {
    method: "PUT", path: "/me/plan/notify-when-open", access: "member", limit: "write", response: MyPlan, status: 200,
    summary: "Remember that you want to hear when Plus opens. Saves a date only; sends nothing.",
  },
} as const;
