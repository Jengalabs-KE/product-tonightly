/**
 * Square up: what the app needs from the Square up routes (`getSquareUp`, `createSquareUp`,
 * `squareUpShare`, `squareUpPosted`, `discardSquareUp`; maths and share states from B23), behind one
 * small interface. The live port is `liveSquareUp.ts`. `localSquareUps` below is a stand-in that
 * keeps a Square up on this phone: screen tests use it as a double, the app does not.
 *
 * At launch Square up is a calculator (founder decision 3; plan/03 9.2 MVP): nobody's money passes
 * through Plansy. The person who paid the bill (the collector) shares each person's amount and their
 * own M-Pesa number; each payer sends it from their own M-Pesa and taps "I've paid"; the collector
 * confirms. Reminders: at most two per person (B23 MAX_REMINDERS).
 *
 * The rules every port must keep (the live routes too):
 * - only someone in the plan can start one, and they become the collector (they paid the bill);
 * - the shares are B23's answer for the split they saw, never typed by hand;
 * - only the payer marks their own share paid; only the collector confirms, says "not received",
 *   lets someone off or sends a reminder;
 * - the collector can start over only while nobody else has paid.
 */
import type { SeenShare } from "@tonightly/contracts";
import type { Kv } from "@/src/shell/kv";
import { keepForPlan, nightKeys } from "./store";
import {
  ShareError,
  canRemind,
  computeSplit,
  confirmReceived,
  markPaid,
  newShare,
  notReceived,
  recordReminder,
  waive,
  type Share,
  type SplitDraft,
  type SquareUpResult,
} from "../logic/split";

/** The collector's own M-Pesa number, which they chose to show the crew. Payers send to it from their own M-Pesa. */
export type PayTo = { kind: "mpesa"; number: string };

export interface SquareUp {
  id: string;
  planId: string;
  /** Null once the person who paid has deleted their account (or, with `payerGone`, left). */
  collectorId: string | null;
  collectorName: string;
  /** Names as the plan shows them, for the share lines. */
  names: Record<string, string>;
  venue: string | null;
  payTo: PayTo;
  /** What the collector typed. Only the phone's own stand-in keeps it; the routes keep the split on the server. */
  draft: SplitDraft | null;
  result: SquareUpResult;
  shares: Share[];
  /** How each person says they paid, by member. */
  paidIn?: Record<string, "mpesa" | "cash" | null>;
  /** pwfix7: they said they had paid this way and were told it has not arrived, by member. */
  notArrived?: Record<string, "mpesa" | "cash">;
  /** Guests by link in the split: they have no app, so nothing can be sent to them from here. */
  guestIds?: string[];
  /** Members who have deleted their account since (pxleftshare): their part stays, nobody can be reminded. */
  leftIds?: string[];
  /** Every share is paid or let off: the collector's number is no longer shown. */
  settled?: boolean;
  /** The person who paid left the plan or deleted their account before everyone paid: read only, no number (pf37a). */
  payerGone?: boolean;
  /** When the split reached the plan chat; null when it hasn't yet (offline, or the post failed). */
  postedAt: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface NewSquareUp {
  collectorName: string;
  names: Record<string, string>;
  venue: string | null;
  payTo: PayTo;
  draft: SplitDraft;
}

export type { SeenShare };
export type ShareAction = "mark_paid" | "paid_cash" | "confirm" | "not_received" | "waive" | "remind";

export interface SquareUpPort {
  /** True when everyone in the plan sees the same Square up (the routes). False: this phone only. */
  readonly live: boolean;
  /** `names` are the plan's members' first names, for the lines (the routes carry ids only). */
  get(planId: string, viewerId: string, names?: Record<string, string>): Promise<SquareUp | null>;
  /** `members` are the plan's members; the viewer must be one of them and becomes the collector. */
  create(planId: string, viewerId: string, members: readonly string[], s: NewSquareUp): Promise<SquareUp>;
  /** `seen`: the bill and amount on the payer's screen. If they changed, the routes save nothing and say so. */
  act(planId: string, viewerId: string, memberId: string, action: ShareAction, seen?: SeenShare): Promise<SquareUp>;
  /** The collector starts over (only while nobody else has paid). */
  discard(planId: string, viewerId: string): Promise<void>;
  /** The split reached the plan chat (collector only). */
  notePosted(planId: string, viewerId: string): Promise<SquareUp>;
  subscribe(planId: string, viewerId: string, cb: (s: SquareUp | null) => void): () => void;
}

export class SquareUpRefused extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SquareUpRefused";
  }
}

let seq = 0;

/** Builds a new Square up from what the collector saw. Shared by every port. */
export function makeSquareUp(planId: string, collectorId: string, members: readonly string[], s: NewSquareUp, now: number): SquareUp {
  if (!members.includes(collectorId)) throw new SquareUpRefused("Only people in this plan can square up.");
  if (s.draft.members[0] !== collectorId) throw new SquareUpRefused("The person who paid the bill comes first in the split.");
  for (const m of s.draft.members) if (!members.includes(m)) throw new SquareUpRefused("Someone in the split isn't in this plan.");
  if (!/^\+\d{8,15}$/.test(s.payTo.number)) throw new SquareUpRefused("Add the M-Pesa number to pay.");
  const answer = computeSplit(s.draft);
  if (!answer.ok) throw new SquareUpRefused(answer.message);
  const shares = answer.result.lines.map((l) => {
    const sh = newShare(l.memberId, l.due);
    // Paying the collector back: they paid the bill, so their own part is settled.
    return l.memberId === collectorId && sh.state === "owed" ? confirmReceived(sh, { kind: "organiser", memberId: collectorId }) : sh;
  });
  return {
    id: `su-${now.toString(36)}-${++seq}`,
    planId,
    collectorId,
    collectorName: s.collectorName,
    names: s.names,
    venue: s.venue,
    payTo: s.payTo,
    draft: s.draft,
    result: answer.result,
    shares,
    postedAt: null,
    createdAt: now,
    updatedAt: now,
  };
}

/** Applies one action under the rules above. Shared by every port. */
export function applyAction(su: SquareUp, viewerId: string, memberId: string, action: ShareAction, now: number): SquareUp {
  const i = su.shares.findIndex((s) => s.memberId === memberId);
  const share = su.shares[i];
  if (!share) throw new SquareUpRefused("That person isn't in this split.");
  const collector = viewerId === su.collectorId;
  let next: Share;
  try {
    switch (action) {
      case "mark_paid":
        next = markPaid(share, { kind: "payer", memberId: viewerId });
        break;
      case "paid_cash":
        // The collector saying "paid me in cash" settles it; the payer saying so waits to be confirmed.
        next = collector && memberId !== viewerId ? confirmReceived(share, { kind: "organiser", memberId: viewerId }) : markPaid(share, { kind: "payer", memberId: viewerId });
        break;
      case "confirm":
        if (!collector) throw new SquareUpRefused(`Only ${su.collectorName} can confirm money arrived.`);
        next = confirmReceived(share, { kind: "organiser", memberId: viewerId });
        break;
      case "not_received":
        if (!collector) throw new SquareUpRefused(`Only ${su.collectorName} can say it hasn't arrived.`);
        next = notReceived(share, { kind: "organiser", memberId: viewerId });
        break;
      case "waive":
        if (!collector) throw new SquareUpRefused(`Only ${su.collectorName} can let someone off.`);
        next = waive(share, { kind: "organiser", memberId: viewerId });
        break;
      case "remind":
        if (!collector) throw new SquareUpRefused(`Only ${su.collectorName} sends reminders.`);
        if (!canRemind(share)) throw new SquareUpRefused("You've sent the two reminders already.");
        next = recordReminder(share);
        break;
    }
  } catch (e) {
    if (e instanceof ShareError) throw new SquareUpRefused(plainShareError(e.message));
    throw e;
  }
  const shares = su.shares.slice();
  shares[i] = next;
  const paidIn = { ...su.paidIn };
  if (action === "paid_cash") paidIn[memberId] = "cash";
  else if (action === "mark_paid") paidIn[memberId] = "mpesa";
  else if (action === "not_received" || action === "waive") paidIn[memberId] = null;
  const notArrived = { ...su.notArrived };
  if (action === "not_received") notArrived[memberId] = su.paidIn?.[memberId] ?? "mpesa";
  else if (action !== "remind") delete notArrived[memberId];
  return { ...su, shares, paidIn, notArrived, updatedAt: now };
}

function plainShareError(msg: string): string {
  if (/only the person who owes/.test(msg)) return "Only the person who owes this can mark it paid.";
  if (/cannot mark a marked_paid/.test(msg)) return "You've already marked this paid.";
  if (/cannot mark a confirmed/.test(msg)) return "This is already paid.";
  if (/cannot mark a waived/.test(msg)) return "You've been let off this one.";
  if (/confirmed share cannot be waived/.test(msg)) return "This is already paid.";
  return "That can't be changed now.";
}

/** Has anyone but the collector paid (or said so)? Then the split is fixed. */
export function anyonePaid(su: SquareUp): boolean {
  return su.shares.some((s) => s.memberId !== su.collectorId && (s.state === "marked_paid" || s.state === "confirmed"));
}

/** Still owed, after the collector's own share. */
export function outstanding(su: SquareUp): number {
  return su.shares.reduce((n, s) => (s.memberId !== su.collectorId && (s.state === "owed" || s.state === "marked_paid") ? n + Math.max(0, s.amount) : n), 0);
}

function readSquareUp(raw: string | null): SquareUp | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as SquareUp;
    return v && typeof v.planId === "string" && Array.isArray(v.shares) ? v : null;
  } catch {
    return null;
  }
}

/**
 * The stand-in. Keeps each Square up on this phone, under the account that made it, so it is still
 * there after the app restarts and is removed at sign-out. Nothing leaves the phone except what the
 * person shares themselves (the plan chat message, WhatsApp).
 *
 * Each account sees only the Square ups it made. With `shared` (screen tests), one store plays the
 * routes for several members, so the member screens can be checked before the routes exist.
 */
export function localSquareUps(opts: { kv: Kv; now?: () => number; shared?: boolean }): SquareUpPort {
  const now = opts.now ?? Date.now;
  const key = (viewerId: string, planId: string) => (opts.shared ? planId : `${viewerId}:${planId}`);
  const mem = new Map<string, SquareUp>();
  const subs = new Map<string, Set<{ viewerId: string; cb: (s: SquareUp | null) => void }>>();
  const emit = (planId: string) => subs.get(planId)?.forEach((s) => s.cb(mem.get(key(s.viewerId, planId)) ?? null));
  const persist = async (su: SquareUp) => {
    const owner = su.collectorId ?? ""; // always set here: the account that made it
    mem.set(key(owner, su.planId), su);
    await keepForPlan(opts.kv, owner, su.planId, nightKeys.squareUp(owner, su.planId), JSON.stringify(su)).catch(() => undefined);
    emit(su.planId);
    return su;
  };
  const load = async (planId: string, viewerId: string) => {
    const m = mem.get(key(viewerId, planId));
    // Removed from storage (expired, or signed out) since it was read: gone here too.
    if (m && (opts.shared || (await opts.kv.get(nightKeys.squareUp(m.collectorId ?? "", planId)).catch(() => null)) !== null)) return m;
    if (m) mem.delete(key(viewerId, planId));
    const stored = readSquareUp(await opts.kv.get(nightKeys.squareUp(viewerId, planId)).catch(() => null));
    if (!stored || stored.planId !== planId || stored.collectorId !== viewerId) return null;
    mem.set(key(viewerId, planId), stored);
    return stored;
  };
  return {
    live: false,
    async get(planId, viewerId) {
      return load(planId, viewerId);
    },
    async create(planId, viewerId, members, s) {
      if (await load(planId, viewerId)) throw new SquareUpRefused("There's already a Square up for this plan.");
      return persist(makeSquareUp(planId, viewerId, members, s, now()));
    },
    async act(planId, viewerId, memberId, action) {
      const su = await load(planId, viewerId);
      if (!su) throw new SquareUpRefused("There's no Square up for this plan yet.");
      return persist(applyAction(su, viewerId, memberId, action, now()));
    },
    async discard(planId, viewerId) {
      const su = await load(planId, viewerId);
      if (!su) return;
      if (su.collectorId !== viewerId) throw new SquareUpRefused(`Only ${su.collectorName} can start over.`);
      if (anyonePaid(su)) throw new SquareUpRefused("Someone has paid already, so the split can't change.");
      mem.delete(key(viewerId, planId));
      await opts.kv.remove(nightKeys.squareUp(viewerId, planId)).catch(() => undefined);
      emit(planId);
    },
    async notePosted(planId, viewerId) {
      const su = await load(planId, viewerId);
      if (!su) throw new SquareUpRefused("There's no Square up for this plan yet.");
      if (su.collectorId !== viewerId) throw new SquareUpRefused(`Only ${su.collectorName} shares the split.`);
      return persist({ ...su, postedAt: now(), updatedAt: now() });
    },
    subscribe(planId, viewerId, cb) {
      const s = subs.get(planId) ?? new Set();
      const entry = { viewerId, cb };
      s.add(entry);
      subs.set(planId, s);
      return () => s.delete(entry);
    },
  };
}
