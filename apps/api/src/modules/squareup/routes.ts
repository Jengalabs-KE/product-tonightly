/**
 * Square up (plan/13 V6; B16 screens; B23 maths and share states; founder decision 3): a calculator.
 * Nobody's money passes through Plansy.
 *
 * The rules (the same as B16's port, `apps/mobile/src/features/night/data/squareUp.ts`):
 * - only an approved member of a decided Plan can start one, and they become the collector (they paid
 *   the bill); everyone in the split must be in the Plan, the collector first;
 * - the amounts are B23's answer for the split sent, never typed by hand; the collector's own part is
 *   settled at once (they paid the bill);
 * - only the payer marks their own share paid; only the collector confirms, says "not received", lets
 *   someone off or sends a reminder (two at most per person);
 * - the collector can start over only while nobody else has paid;
 * - the collector's M-Pesa number is shown to the Plan only while the Square up is open, and cleared
 *   once it is settled or dropped;
 * - a Square up is dropped when its collector leaves the Plan, is removed or deletes their account (database
 *   triggers, migration plpayfx_01); a settled one whose collector is gone is not shown.
 *
 * B23's code is imported by path until apps/api lists "@tonightly/payments" in its package.json.
 */
import type { SquareUpSplit, SquareUpView } from "@tonightly/contracts";
import { type Tx } from "../../lib/db";
import { ApiError, bad, forbidden, notFound } from "../../lib/errors";
import { handler, type Handlers } from "../../lib/http";
import { requireMember } from "../plans/read";
import { queueNotification } from "../whatsapp/notify-lib";
import { squareUp, SquareUpError, type SquareUpInput } from "../../../../../services/payments/src/squareup";
import { MoneyError } from "../../../../../services/payments/src/money";
import {
  confirmReceived,
  markPaid,
  newShare,
  notReceived,
  recordReminder,
  type Share,
  ShareError,
  waive,
} from "../../../../../services/payments/src/shares";

const DECIDED = ["locked", "booking", "booked", "happened"];

interface Row {
  id: string;
  planId: string;
  createdBy: string;
  mode: "even" | "custom" | "by_item";
  status: "open" | "settled" | "cancelled";
  payToNumber: string | null;
  venueName: string | null;
  totalMinor: number;
  tipMinor: number;
  draft: SquareUpSplit | null;
  postedAt: Date | null;
  createdAt: Date;
}
interface ShareRow {
  userId: string;
  amountMinor: number;
  state: Share["state"];
  remindersSent: number;
}

async function current(tx: Tx, planId: string, forUpdate = false): Promise<Row | null> {
  const [r] = await tx<Row[]>`
    select id, plan_id, created_by, mode, status, pay_to_number, venue_name, total_minor, tip_minor, draft, posted_at, created_at
      from public.square_ups where plan_id = ${planId} and status <> 'cancelled' and created_by is not null
     order by (status = 'open') desc, created_at desc limit 1 ${forUpdate ? tx`for update` : tx``}`;
  return r ?? null;
}

async function view(tx: Tx, r: Row | null): Promise<{ squareUp: SquareUpView | null }> {
  if (!r) return { squareUp: null };
  const shares = await tx<ShareRow[]>`
    select user_id, amount_minor, state, reminders_sent from public.square_up_shares where square_up_id = ${r.id}`;
  const order = r.draft?.members ?? [];
  shares.sort((a, b) => (order.indexOf(a.userId) + 1 || 999) - (order.indexOf(b.userId) + 1 || 999));
  const total = r.totalMinor / 100;
  const tip = r.tipMinor / 100;
  return {
    squareUp: {
      id: r.id,
      planId: r.planId,
      collectorId: r.createdBy,
      mode: r.mode,
      status: r.status === "settled" ? "settled" : "open",
      currency: "KES",
      payTo: r.status === "open" && r.payToNumber ? { kind: "mpesa", number: r.payToNumber } : null,
      venueName: r.venueName,
      billShillings: total - tip,
      tipShillings: tip,
      totalShillings: total,
      lines: shares.map((s) => ({ userId: s.userId, share: s.amountMinor / 100, due: s.amountMinor / 100, state: s.state, remindersSent: s.remindersSent })),
      postedAt: r.postedAt ? r.postedAt.toISOString() : null,
      createdAt: r.createdAt.toISOString(),
    },
  };
}

async function decided(tx: Tx, planId: string, userId: string): Promise<void> {
  await requireMember(tx, planId, userId);
  const [p] = await tx<{ status: string }[]>`select status from public.plans where id = ${planId}`;
  if (!p || !DECIDED.includes(p.status)) throw new ApiError(409, "conflict", "Square up opens once the Plan is decided.");
}

/** The contract's split as B23's input. Deposits are not on the bill at launch. */
function toInput(s: SquareUpSplit): SquareUpInput {
  const tip = s.tip ?? { kind: "none" as const };
  if (s.mode === "even") return { mode: "even", members: s.members, totalCents: s.totalCents, tip };
  if (s.mode === "custom") return { mode: "custom", members: s.members, totalCents: s.totalCents, tip, tipSplit: s.tipSplit, fixed: s.fixed };
  return {
    mode: "by_item", members: s.members, tip, tipSplit: s.tipSplit, extrasSplit: s.extrasSplit, extras: s.extras,
    items: s.items.map((i) => ({ id: i.id, label: i.label, unitPriceCents: i.unitPriceCents, quantity: i.quantity, sharedBy: i.sharedBy })),
  };
}

const shareOf = (s: ShareRow): Share => ({ memberId: s.userId, amount: s.amountMinor / 100, state: s.state, remindersSent: s.remindersSent });

export const squareUpHandlers: Handlers = {
  getSquareUp: handler("getSquareUp", ({ deps, user, params }) =>
    deps.db.service(user.userId, async (tx) => {
      await requireMember(tx, params.planId, user.userId);
      return view(tx, await current(tx, params.planId));
    })),

  createSquareUp: handler("createSquareUp", ({ deps, user, params, body }) =>
    deps.db.service(user.userId, async (tx) => {
      await decided(tx, params.planId, user.userId);
      const members = body.split.members;
      if (new Set(members).size !== members.length) throw bad("Someone is in the split twice.");
      if (members[0] !== user.userId) throw bad("The person who paid the bill comes first in the split.");
      const inPlan = await tx<{ userId: string }[]>`
        select user_id from public.plan_members where plan_id = ${params.planId} and join_approved and user_id = any (${members}::uuid[])`;
      if (inPlan.length !== members.length) throw bad("Someone in the split isn't in this Plan.");
      const open = await current(tx, params.planId, true);
      if (open?.status === "open") throw new ApiError(409, "conflict", "This Plan already has a Square up. Start over first.");

      let result;
      try {
        result = squareUp(toInput(body.split));
      } catch (e) {
        if (e instanceof SquareUpError || e instanceof MoneyError) throw bad(`Check the split: ${e.message}.`);
        throw e;
      }
      if (result.lines.some((l) => l.due < 0)) throw bad("Check the split.");
      const [row] = await tx<{ id: string }[]>`
        insert into public.square_ups (plan_id, created_by, total_minor, tip_minor, currency, mode, pay_to, pay_to_number, draft, venue_name)
        values (${params.planId}, ${user.userId}, ${result.totalShillings * 100}, ${result.tipShillings * 100}, 'KES', ${body.split.mode},
                'organiser', ${body.payToNumber}, ${tx.json(body.split as never)}, ${body.venueName ?? null})
        returning id`;
      for (const l of result.lines) {
        let s = newShare(l.memberId, l.due);
        // Paying the collector back: they paid the bill, so their own part is settled.
        if (l.memberId === user.userId && s.state === "owed") s = confirmReceived(s, { kind: "organiser", memberId: user.userId });
        await tx`insert into public.square_up_shares (square_up_id, user_id, amount_minor, state)
                 values (${row!.id}, ${l.memberId}, ${s.amount * 100}, ${s.state})`;
        if (s.state === "owed")
          await queueNotification(tx, { userId: l.memberId, type: "squareup_request", payload: { planId: params.planId }, dedupeKey: `squareup_request:${row!.id}` });
      }
      return view(tx, await current(tx, params.planId));
    })),

  squareUpShare: handler("squareUpShare", ({ deps, user, params, body }) =>
    deps.db.service(user.userId, async (tx) => {
      await requireMember(tx, params.planId, user.userId);
      const r = await current(tx, params.planId, true);
      if (!r || r.status !== "open") throw notFound("This Plan has no open Square up.");
      const [s] = await tx<ShareRow[]>`
        select user_id, amount_minor, state, reminders_sent from public.square_up_shares
         where square_up_id = ${r.id} and user_id = ${params.userId} for update`;
      if (!s) throw notFound("They're not in this Square up.");
      const collector = { kind: "organiser" as const, memberId: user.userId };
      if (body.action === "mark_paid") {
        if (params.userId !== user.userId) throw forbidden("Only the person who owes a share can mark it paid.");
      } else if (user.userId !== r.createdBy) {
        throw forbidden("Only the person who paid the bill can do that.");
      }
      let next: Share;
      try {
        const cur = shareOf(s);
        next =
          body.action === "mark_paid" ? markPaid(cur, { kind: "payer", memberId: user.userId }) :
          body.action === "confirm" ? confirmReceived(cur, collector) :
          body.action === "not_received" ? notReceived(cur, collector) :
          body.action === "waive" ? waive(cur, collector) :
          recordReminder(cur);
      } catch (e) {
        if (e instanceof ShareError) throw new ApiError(409, "conflict", `That can't be done now: ${e.message}.`);
        throw e;
      }
      await tx`update public.square_up_shares set state = ${next.state}, reminders_sent = ${next.remindersSent}, updated_at = now()
                where square_up_id = ${r.id} and user_id = ${params.userId}`;
      if (body.action === "remind")
        await queueNotification(tx, { userId: params.userId, type: "squareup_reminder", payload: { planId: params.planId }, dedupeKey: `squareup_reminder:${r.id}:${next.remindersSent}` });
      const [left] = await tx<{ n: number }[]>`
        select count(*)::int as n from public.square_up_shares where square_up_id = ${r.id} and state not in ('confirmed', 'waived')`;
      if (left!.n === 0) await tx`update public.square_ups set status = 'settled', pay_to_number = null, updated_at = now() where id = ${r.id}`;
      return view(tx, await current(tx, params.planId));
    })),

  squareUpPosted: handler("squareUpPosted", ({ deps, user, params }) =>
    deps.db.service(user.userId, async (tx) => {
      await requireMember(tx, params.planId, user.userId);
      const r = await current(tx, params.planId, true);
      if (!r || r.status !== "open") throw notFound("This Plan has no open Square up.");
      if (r.createdBy !== user.userId) throw forbidden("Only the person who paid the bill can do that.");
      await tx`update public.square_ups set posted_at = coalesce(posted_at, now()), updated_at = now() where id = ${r.id}`;
      return view(tx, await current(tx, params.planId));
    })),

  discardSquareUp: handler("discardSquareUp", ({ deps, user, params }) =>
    deps.db.service(user.userId, async (tx) => {
      await requireMember(tx, params.planId, user.userId);
      const r = await current(tx, params.planId, true);
      if (!r || r.status !== "open") throw notFound("This Plan has no open Square up.");
      if (r.createdBy !== user.userId) throw forbidden("Only the person who paid the bill can start over.");
      const [paid] = await tx<{ n: number }[]>`
        select count(*)::int as n from public.square_up_shares
         where square_up_id = ${r.id} and user_id <> ${r.createdBy} and amount_minor > 0 and state in ('marked_paid', 'confirmed')`;
      if (paid!.n > 0) throw new ApiError(409, "conflict", "Someone has already paid, so this Square up can't start over.");
      await tx`update public.square_ups set status = 'cancelled', pay_to_number = null, updated_at = now() where id = ${r.id}`;
      return { ok: true as const };
    })),
};
