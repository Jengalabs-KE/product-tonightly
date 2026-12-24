/**
 * The live Square up port: the five Square up routes through the shared typed client
 * (`getSquareUp`, `createSquareUp`, `squareUpShare`, `squareUpPosted`, `discardSquareUp`).
 *
 * Nobody's money passes through Plansy (founder decision 3). The routes keep the split and each
 * person's state ("owed", "marked_paid", "confirmed", "waived"); the person who paid the bill sees
 * a payer's "I paid" tick the next time they open the screen or the screen reloads.
 *
 * A failed call throws the client's own error; the screens show it and let the person try again.
 * Nothing here retries by itself: a tap sends one call.
 */
import { ApiCallError, type Client, type SquareUpSplit, type SquareUpView } from "@tonightly/contracts";
import { messageFor } from "@/src/shell/api";
import { computeSplit, leftName, type Share, type SquareUpResult } from "../logic/split";
import type { SquareUpInput } from "../logic/b23/squareup";
import { SquareUpRefused, type NewSquareUp, type ShareAction, type SquareUp, type SquareUpPort } from "./squareUp";

/** The contract's split for what the collector typed (B23's input, minus anything the routes don't take). */
export function toContractSplit(input: SquareUpInput): SquareUpSplit {
  const tip = input.tip ?? { kind: "none" as const };
  if (input.mode === "even") return { mode: "even", members: [...input.members], totalCents: input.totalCents, tip };
  if (input.mode === "custom") {
    return { mode: "custom", members: [...input.members], totalCents: input.totalCents, tip, tipSplit: input.tipSplit, fixed: input.fixed.map((f) => ({ memberId: f.memberId, shillings: f.shillings })) };
  }
  return {
    mode: "by_item",
    members: [...input.members],
    tip,
    tipSplit: input.tipSplit,
    extrasSplit: input.extrasSplit,
    items: input.items.map((i) => ({ id: i.id, label: i.label, unitPriceCents: i.unitPriceCents, quantity: i.quantity, sharedBy: [...i.sharedBy] })),
    extras: input.extras ? input.extras.map((e) => ({ label: e.label, amountCents: e.amountCents })) : undefined,
  };
}

/** The route's answer as the screens read it. */
export function fromView(v: SquareUpView, names: Record<string, string>): SquareUp {
  const shares: Share[] = v.lines.map((l) => ({ memberId: l.userId, amount: l.due, state: l.state, remindersSent: l.remindersSent }));
  const result: SquareUpResult = {
    mode: v.mode,
    billCents: v.billShillings * 100,
    billShillings: v.billShillings,
    tipShillings: v.tipShillings,
    totalShillings: v.totalShillings,
    creditShillings: 0,
    toCollectShillings: v.totalShillings,
    lines: v.lines.map((l) => ({ memberId: l.userId, share: l.share, credit: 0, due: l.due })),
  };
  const created = Date.parse(v.createdAt);
  // Guests by link aren't on the plan's member list; their first names come on their own lines.
  const all = { ...names };
  for (const l of v.lines) {
    // Someone who deleted their account has no name anywhere any more.
    if (l.left) all[l.userId] = leftName(l.userId);
    else if (l.name && !all[l.userId]) all[l.userId] = l.name;
  }
  return {
    id: v.id,
    planId: v.planId,
    collectorId: v.collectorId,
    collectorName: v.collectorId === null ? "A former member" : all[v.collectorId] ?? "The organiser",
    names: all,
    paidIn: Object.fromEntries(v.lines.map((l) => [l.userId, l.paidIn ?? null])),
    notArrived: Object.fromEntries(v.lines.flatMap((l) => (l.notArrived ? [[l.userId, l.notArrived] as const] : []))),
    leftIds: v.lines.filter((l) => l.left).map((l) => l.userId),
    guestIds: v.lines.filter((l) => l.guest).map((l) => l.userId),
    venue: v.venueName,
    // Shown only while it is open; once settled the number is gone and no screen asks for it.
    payTo: { kind: "mpesa", number: v.payTo?.number ?? "" },
    draft: null,
    result,
    shares,
    settled: v.status === "settled",
    payerGone: v.payerGone === true,
    postedAt: v.postedAt ? Date.parse(v.postedAt) : null,
    createdAt: created,
    updatedAt: created,
  };
}

/** A guest who came by the plan link: not a member, but can be in a split. */
export interface LinkGuest {
  id: string;
  name: string;
  state: "invited" | "in";
}

export type LinkGuestsLoad = { kind: "ok"; guests: LinkGuest[] } | { kind: "error"; message: string };

/**
 * The plan's link guests, for the organiser's split. The route answers the organiser of a group plan
 * only, so a refusal means "none to add"; a failure is said, so nobody is left out without knowing.
 */
export async function loadLinkGuests(api: Client, planId: string): Promise<LinkGuestsLoad> {
  try {
    const { guests } = await api.call("listPlanGuests", { params: { planId } });
    return {
      kind: "ok",
      guests: guests.flatMap((g) => (g.approved && g.state !== "out" ? [{ id: g.guestId, name: g.firstName, state: g.state }] : [])),
    };
  } catch (e) {
    if (e instanceof ApiCallError && (e.status === 400 || e.status === 403 || e.status === 404)) return { kind: "ok", guests: [] };
    return { kind: "error", message: messageFor(e) };
  }
}

export function liveSquareUps(api: Client): SquareUpPort {
  /** Names per plan, learned from the screens (the routes carry ids only). */
  const known = new Map<string, Record<string, string>>();
  const subs = new Map<string, Set<{ cb: (s: SquareUp | null) => void }>>();
  const namesFor = (planId: string, given?: Record<string, string>) => {
    if (given) known.set(planId, given);
    return known.get(planId) ?? {};
  };
  const emit = (planId: string, su: SquareUp | null) => subs.get(planId)?.forEach((s) => s.cb(su));
  const show = (planId: string, v: SquareUpView | null) => {
    const su = v ? fromView(v, namesFor(planId)) : null;
    emit(planId, su);
    return su;
  };

  return {
    live: true,
    async get(planId, _viewerId, names) {
      namesFor(planId, names);
      const { squareUp } = await api.call("getSquareUp", { params: { planId } });
      // Every screen part showing this Square up gets what was just read.
      return show(planId, squareUp);
    },
    async create(planId, viewerId, members, s: NewSquareUp) {
      if (s.payTo.kind !== "mpesa") throw new SquareUpRefused("Pay the organiser from your own M-Pesa.");
      namesFor(planId, s.names);
      const answer = computeSplit(s.draft);
      if (!answer.ok) throw new SquareUpRefused(answer.message);
      if (!members.includes(viewerId)) throw new SquareUpRefused("Only people in this plan can square up.");
      const { squareUp } = await api.call("createSquareUp", {
        params: { planId },
        body: { split: toContractSplit(answer.input), payToNumber: s.payTo.number, shareNumber: true, venueName: s.venue ? s.venue.slice(0, 120) : null },
      });
      const su = show(planId, squareUp);
      if (!su) throw new SquareUpRefused("That didn't save. Try again.");
      return su;
    },
    async act(planId, _viewerId, memberId, action: ShareAction, seen) {
      const { squareUp } = await api.call("squareUpShare", { params: { planId, userId: memberId }, body: seen ? { action, seen } : { action } });
      const su = show(planId, squareUp);
      if (!su) throw new SquareUpRefused("There's no Square up for this plan any more.");
      return su;
    },
    async discard(planId) {
      await api.call("discardSquareUp", { params: { planId } });
      emit(planId, null);
    },
    async notePosted(planId) {
      const { squareUp } = await api.call("squareUpPosted", { params: { planId } });
      const su = show(planId, squareUp);
      if (!su) throw new SquareUpRefused("There's no Square up for this plan any more.");
      return su;
    },
    subscribe(planId, _viewerId, cb) {
      const set = subs.get(planId) ?? new Set();
      const entry = { cb };
      set.add(entry);
      subs.set(planId, set);
      return () => set.delete(entry);
    },
  };
}
