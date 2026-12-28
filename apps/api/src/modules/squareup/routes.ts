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
 * - "I've paid" is saved only for the bill and the amount the payer saw (`seen`, pwfix M1);
 * - the collector can start over only while nobody else has paid;
 * - the collector's M-Pesa number is shown to the Plan only while the Square up is open, and cleared
 *   once it is settled or dropped. A person who shares a block with the collector never gets it;
 * - when the collector leaves the Plan or deletes their account, their open Square up is cancelled and the
 *   number cleared (migration pf37a_01), so someone else can start one. Until then everyone else still reads
 *   it (`payerGone`), and nobody can change it. One the collector dropped by hand is not shown;
 * - when anyone in it deletes their account, their part stays, with no name or ID (`left`, migration
 *   pxleftshare_01). The collector can still confirm it or let it off; there is nobody to remind.
 * - when a member leaves the Plan owing, the others still see their first name, and no reminder is queued for
 *   them in the app: they can no longer open the bill.
 *
 * B23's code is imported by path until apps/api lists "@tonightly/payments" in its package.json.
 */
import { blockedBetween, blockedWith } from "../blocks/between";
import { billChangedWords, type GuestSquareUpView, type SeenShare, type SquareUpSplit, type SquareUpView } from "@tonightly/contracts";
import { type Tx } from "../../lib/db";
import { ApiError, bad, forbidden, notFound } from "../../lib/errors";
import { handler, type Handlers } from "../../lib/http";
import { guardLinkMisses, guestByLink } from "../guests/routes";
import { membership, requireMember } from "../plans/read";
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

/** Stands in for the ID of someone who is gone, as `private.draft_without_person` does in the saved split. */
const NO_ONE = "00000000-0000-0000-0000-000000000000";
const DECIDED = ["locked", "booking", "booked", "happened"];

interface Row {
  id: string;
  planId: string;
  /** Null once the person who paid has deleted their account. */
  createdBy: string | null;
  /** Cancelled because the person who paid is gone: still shown, read only. */
  payerGone: boolean;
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
/**
 * One share: a member's (user id) or, ps34 T40, a guest's who came by link (guest id). A guest removed since
 * the split (or dropped by a link reset) still owes: their share stays, named by its own id. So does a member's
 * who deleted their account (`left`), kept with the guests' shares and with no name.
 */
interface ShareRow {
  id: string;
  /** Kept in the guests' table. */
  guest: boolean;
  /** Deleted their account since the split. */
  left: boolean;
  name: string | null;
  amountMinor: number;
  state: Share["state"];
  remindersSent: number;
  paidIn: "mpesa" | "cash" | null;
  notArrived: "mpesa" | "cash" | null;
}

async function shares(tx: Tx, squareUpId: string, only?: string, forUpdate = false): Promise<ShareRow[]> {
  const one = (col: string) => (only ? tx`and ${tx(col)} = ${only}` : tx``);
  const lock = forUpdate ? tx`for update` : tx``;
  const members = await tx<ShareRow[]>`
    select user_id as id, false as guest, false as left, null::text as name, amount_minor, state, reminders_sent, paid_in, not_arrived
      from public.square_up_shares where square_up_id = ${squareUpId} ${one("user_id")} ${lock}`;
  const guests = await tx<ShareRow[]>`
    select case when paid_bill then ${NO_ONE}::uuid else coalesce(guest_id, id) end as id, true as guest, left_account as left, first_name as name, amount_minor, state, reminders_sent, paid_in, not_arrived
      from public.square_up_guest_shares
     where square_up_id = ${squareUpId} ${only ? tx`and coalesce(guest_id, id) = ${only}` : tx``} ${lock}`;
  return [...members, ...guests];
}

async function saveShare(tx: Tx, squareUpId: string, s: ShareRow, next: Share, paidIn: "mpesa" | "cash" | null, notArrived: "mpesa" | "cash" | null): Promise<void> {
  if (s.guest)
    await tx`update public.square_up_guest_shares set state = ${next.state}, reminders_sent = ${next.remindersSent}, paid_in = ${paidIn},
              not_arrived = ${notArrived}, updated_at = now() where square_up_id = ${squareUpId} and coalesce(guest_id, id) = ${s.id}`;
  else
    await tx`update public.square_up_shares set state = ${next.state}, reminders_sent = ${next.remindersSent}, paid_in = ${paidIn},
              not_arrived = ${notArrived}, updated_at = now() where square_up_id = ${squareUpId} and user_id = ${s.id}`;
}

/**
 * Members in the split who have since left the Plan: the app no longer has their names from its member list.
 * Someone who asked to be deleted is not named, as on the plan card and the guest page. Nor is anyone across a block.
 */
async function goneNames(tx: Tx, planId: string, ids: string[], viewer: string | null): Promise<Map<string, string>> {
  const rows = await tx<{ id: string; firstName: string }[]>`
    select u.id, u.first_name from public.users u
     where u.id = any (${ids}::uuid[]) and u.first_name is not null and u.deleted_at is null
       and not private.is_blocked_between(u.id, ${viewer}::uuid)
       and not exists (select 1 from public.plan_members m where m.plan_id = ${planId} and m.user_id = u.id and m.join_approved)`;
  return new Map(rows.map((r) => [r.id, r.firstName]));
}

/** Settled once nobody owes: every share confirmed or let off, members and guests alike. */
async function settleIfDone(tx: Tx, squareUpId: string): Promise<void> {
  const left = (await shares(tx, squareUpId)).filter((x) => x.state !== "confirmed" && x.state !== "waived").length;
  if (left === 0) await tx`update public.square_ups set status = 'settled', pay_to_number = null, updated_at = now() where id = ${squareUpId}`;
}

/** The open one, else the newest that is settled or whose payer is gone. */
export async function current(tx: Tx, planId: string, forUpdate = false): Promise<Row | null> {
  const [r] = await tx<Row[]>`
    select id, plan_id, created_by, payer_gone, mode, status, pay_to_number, venue_name, total_minor, tip_minor, draft, posted_at, created_at
      from public.square_ups where plan_id = ${planId} and (status <> 'cancelled' or payer_gone)
     order by (status = 'open') desc, created_at desc limit 1 ${forUpdate ? tx`for update` : tx``}`;
  return r ?? null;
}

/** Refuses a tap made for another bill or amount than the one that is there now. Same bill: the usual checks follow. */
async function requireSeenBill(tx: Tx, seen: SeenShare | undefined, r: Row | null, personId: string): Promise<void> {
  if (!seen) return;
  const [s] = r ? await shares(tx, r.id, personId) : [];
  if (r?.id === seen.squareUpId && (!s || s.amountMinor === seen.due * 100)) return;
  throw new ApiError(409, "conflict", billChangedWords(seen, r?.status === "open" && s ? s.amountMinor / 100 : null));
}

async function view(tx: Tx, r: Row | null, viewer: string | null): Promise<{ squareUp: SquareUpView | null }> {
  if (!r) return { squareUp: null };
  const closed = r.status === "cancelled"; // `current` reads a cancelled one only when its payer is gone
  // Gone from the Plan: the others cannot look them up, so their own line goes out without their ID.
  const kept = await shares(tx, r.id);
  const gone = await goneNames(tx, r.planId, kept.filter((s) => !s.guest).map((s) => s.id), viewer);
  const all = kept.map((s) => (closed && s.id === r.createdBy ? { ...s, id: NO_ONE } : { ...s, name: s.name ?? gone.get(s.id) ?? null }));
  const order = r.draft?.members ?? [];
  all.sort((a, b) => (order.indexOf(a.id) + 1 || 999) - (order.indexOf(b.id) + 1 || 999));
  // The number does not cross a block. To the reader it is a bill without a number, and nothing says why.
  const number = r.status === "open" && r.payToNumber && !(viewer && r.createdBy && (await blockedBetween(tx, r.createdBy, viewer))) ? r.payToNumber : null;
  const total = r.totalMinor / 100;
  const tip = r.tipMinor / 100;
  return {
    squareUp: {
      id: r.id,
      planId: r.planId,
      // They have no part in it if they come back.
      collectorId: closed ? null : r.createdBy,
      mode: r.mode,
      status: r.status === "settled" ? "settled" : "open",
      currency: "KES",
      payTo: number ? { kind: "mpesa", number } : null,
      venueName: r.venueName,
      billShillings: total - tip,
      tipShillings: tip,
      totalShillings: total,
      lines: all.map((s) => ({
        userId: s.id, share: s.amountMinor / 100, due: s.amountMinor / 100, state: s.state, remindersSent: s.remindersSent,
        guest: s.guest && !s.left, name: s.name, paidIn: s.paidIn, ...(s.left ? { left: true } : {}),
        ...(s.notArrived ? { notArrived: s.notArrived } : {}),
      })),
      postedAt: r.postedAt ? r.postedAt.toISOString() : null,
      createdAt: r.createdAt.toISOString(),
      ...(closed ? { payerGone: true } : {}),
    },
  };
}

/** The same Square up as a guest by link sees it: no member ids, and their own line marked. */
async function guestView(tx: Tx, r: Row | null, guestId: string): Promise<{ squareUp: GuestSquareUpView | null }> {
  const full = (await view(tx, r, null)).squareUp;
  if (!full) return { squareUp: null };
  const { lines, ...rest } = full;
  delete (rest as Partial<typeof rest>).collectorId;
  return {
    squareUp: {
      ...rest,
      lines: lines.map((l) => ({
        you: l.guest === true && l.userId === guestId, guest: l.guest, name: l.name, share: l.share, due: l.due, state: l.state, paidIn: l.paidIn,
        // Guests by link are never told members' names.
        ...(l.guest ? {} : { name: null }),
        ...(l.left ? { left: true } : {}),
        ...(l.notArrived ? { notArrived: l.notArrived } : {}),
      })),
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

const shareOf = (s: ShareRow): Share => ({ memberId: s.id, amount: s.amountMinor / 100, state: s.state, remindersSent: s.remindersSent });

export const squareUpHandlers: Handlers = {
  getSquareUp: handler("getSquareUp", ({ deps, user, params }) =>
    deps.db.service(user.userId, async (tx) => {
      await requireMember(tx, params.planId, user.userId);
      return view(tx, await current(tx, params.planId), user.userId);
    })),

  createSquareUp: handler("createSquareUp", ({ deps, user, params, body }) =>
    deps.db.service(user.userId, async (tx) => {
      await decided(tx, params.planId, user.userId);
      const members = body.split.members;
      if (new Set(members).size !== members.length) throw bad("Someone is in the split twice.");
      if (members[0] !== user.userId) throw bad("The person who paid the bill comes first in the split.");
      // The same order as an account deletion (accounts, then the Plan, then its members) and as leaving (the
      // Plan, then its members), so none of them waits for another in a circle. Accounts in one order too.
      await tx`select 1 from public.users where id = any (${members}::uuid[]) order by id for key share`;
      await tx`select 1 from public.plans where id = ${params.planId} for key share`;
      const inPlan = await tx<{ userId: string }[]>`
        select user_id from public.plan_members where plan_id = ${params.planId} and join_approved and user_id = any (${members}::uuid[])
           for key share`; // nobody in the split can leave the Plan halfway through this
      // ps34 T40: guests who came by the plan link are in the split too, by their guest id.
      const guests = await tx<{ id: string; firstName: string }[]>`
        select id, first_name from public.plan_guests where plan_id = ${params.planId} and join_approved and id = any (${members}::uuid[])`;
      const guestNames = new Map(guests.map((g) => [g.id, g.firstName]));
      if (inPlan.length + guests.length !== members.length) throw bad("Someone in the split isn't in this Plan.");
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
      const across = await blockedWith(tx, user.userId, inPlan.map((m) => m.userId));
      for (const l of result.lines) {
        let s = newShare(l.memberId, l.due);
        // Paying the collector back: they paid the bill, so their own part is settled.
        if (l.memberId === user.userId && s.state === "owed") s = confirmReceived(s, { kind: "organiser", memberId: user.userId });
        if (guestNames.has(l.memberId)) {
          // A guest has no app: they see their part on the plan link.
          await tx`insert into public.square_up_guest_shares (square_up_id, guest_id, first_name, amount_minor, state)
                   values (${row!.id}, ${l.memberId}, ${guestNames.get(l.memberId)!}, ${s.amount * 100}, ${s.state})`;
          continue;
        }
        await tx`insert into public.square_up_shares (square_up_id, user_id, amount_minor, state)
                 values (${row!.id}, ${l.memberId}, ${s.amount * 100}, ${s.state})`;
        // Asking somebody for money does not cross a block. They still see their part in the Plan.
        if (s.state === "owed" && !across.has(l.memberId))
          await queueNotification(tx, { userId: l.memberId, type: "squareup_request", payload: { planId: params.planId }, dedupeKey: `squareup_request:${row!.id}` });
      }
      return view(tx, await current(tx, params.planId), user.userId);
    })),

  squareUpShare: handler("squareUpShare", ({ deps, user, params, body }) =>
    deps.db.service(user.userId, async (tx) => {
      await requireMember(tx, params.planId, user.userId);
      // A reminder writes to the person's account, so that comes before the bill: the order of an account deletion.
      if (body.action === "remind") await tx`select 1 from public.users where id = ${params.userId} for key share`;
      const r = await current(tx, params.planId, true);
      await requireSeenBill(tx, body.seen, r, params.userId);
      if (!r || r.status !== "open") throw notFound("This Plan has no open Square up.");
      const [s] = await shares(tx, r.id, params.userId, true);
      if (!s) throw notFound("They're not in this Square up.");
      const collector = { kind: "organiser" as const, memberId: user.userId };
      const isCollector = user.userId === r.createdBy;
      const own = !s.guest && params.userId === user.userId;
      if (body.action === "mark_paid") {
        if (!own) throw forbidden("Only the person who owes a share can mark it paid.");
      } else if (body.action === "paid_cash") {
        if (!own && !isCollector) throw forbidden("Only the person who owes a share, or who paid the bill, can say it was paid in cash.");
      } else if (!isCollector) {
        throw forbidden("Only the person who paid the bill can do that.");
      }
      if (body.action === "remind" && s.left) throw new ApiError(409, "conflict", "They deleted their account, so there is nobody to remind.");
      if (body.action === "remind" && s.guest) throw new ApiError(409, "conflict", "A guest has no app to remind: send them the plan link.");
      let next: Share;
      let paidIn = s.paidIn;
      try {
        const cur = shareOf(s);
        if (body.action === "paid_cash") {
          // The collector's word is the confirmation; the payer's is a "paid" for the collector to confirm.
          next = isCollector ? confirmReceived(cur, collector) : markPaid(cur, { kind: "payer", memberId: user.userId });
          paidIn = "cash";
        } else {
          next =
            body.action === "mark_paid" ? markPaid(cur, { kind: "payer", memberId: user.userId }) :
            body.action === "confirm" ? confirmReceived(cur, collector) :
            body.action === "not_received" ? notReceived(cur, collector) :
            body.action === "waive" ? waive(cur, collector) :
            recordReminder(cur);
          if (body.action === "mark_paid") paidIn = "mpesa";
          if (body.action === "not_received" || body.action === "waive") paidIn = null;
        }
      } catch (e) {
        if (e instanceof ShareError) throw new ApiError(409, "conflict", `That can't be done now: ${e.message}.`);
        throw e;
      }
      // A reminder changes nothing about what was said; anything else does.
      const notArrived = body.action === "not_received" ? s.paidIn ?? "mpesa" : body.action === "remind" ? s.notArrived : null;
      await saveShare(tx, r.id, s, next, paidIn, notArrived);
      // Someone who has left the Plan cannot open the bill, so nothing is queued for them in the app.
      if (body.action === "remind" && (await membership(tx, params.planId, params.userId))?.joinApproved && !(await blockedBetween(tx, user.userId, params.userId)))
        await queueNotification(tx, { userId: params.userId, type: "squareup_reminder", payload: { planId: params.planId }, dedupeKey: `squareup_reminder:${r.id}:${next.remindersSent}` });
      await settleIfDone(tx, r.id);
      return view(tx, await current(tx, params.planId), user.userId);
    })),

  squareUpPosted: handler("squareUpPosted", ({ deps, user, params }) =>
    deps.db.service(user.userId, async (tx) => {
      await requireMember(tx, params.planId, user.userId);
      const r = await current(tx, params.planId, true);
      if (!r || r.status !== "open") throw notFound("This Plan has no open Square up.");
      if (r.createdBy !== user.userId) throw forbidden("Only the person who paid the bill can do that.");
      await tx`update public.square_ups set posted_at = coalesce(posted_at, now()), updated_at = now() where id = ${r.id}`;
      return view(tx, await current(tx, params.planId), user.userId);
    })),

  discardSquareUp: handler("discardSquareUp", ({ deps, user, params }) =>
    deps.db.service(user.userId, async (tx) => {
      await requireMember(tx, params.planId, user.userId);
      const r = await current(tx, params.planId, true);
      if (!r || r.status !== "open") throw notFound("This Plan has no open Square up.");
      if (r.createdBy !== user.userId) throw forbidden("Only the person who paid the bill can start over.");
      const paid = (await shares(tx, r.id)).filter((x) => x.id !== r.createdBy && x.amountMinor > 0 && (x.state === "marked_paid" || x.state === "confirmed"));
      if (paid.length > 0) throw new ApiError(409, "conflict", "Someone has already paid, so this Square up can't start over.");
      await tx`update public.square_ups set status = 'cancelled', pay_to_number = null, updated_at = now() where id = ${r.id}`;
      return { ok: true as const };
    })),

  // ps34 T40: guests by link. The token is the guest page's (x-guest-token); they see the list and pay back.
  getGuestSquareUp: guardLinkMisses(handler("getGuestSquareUp", ({ deps, params, c }) =>
    deps.db.service(null, async (tx) => {
      const g = await guestByLink(tx, params.linkCode, c.req.header("x-guest-token"));
      // Only a guest with a part sees the bill and the number to pay: not one still waiting to be let in.
      const r = await current(tx, g.planId);
      if (!r || (await shares(tx, r.id, g.guestId)).length === 0) return { squareUp: null };
      return guestView(tx, r, g.guestId);
    }))),

  guestPaidSquareUp: guardLinkMisses(handler("guestPaidSquareUp", ({ deps, params, body, c }) =>
    deps.db.service(null, async (tx) => {
      const g = await guestByLink(tx, params.linkCode, c.req.header("x-guest-token"));
      const r = await current(tx, g.planId, true);
      await requireSeenBill(tx, body.seen, r, g.guestId);
      if (!r || r.status !== "open") throw notFound("This Plan has no open Square up.");
      const [s] = await shares(tx, r.id, g.guestId, true);
      if (!s || !s.guest) throw notFound("You're not in this Square up.");
      let next: Share;
      try {
        next = markPaid(shareOf(s), { kind: "payer", memberId: g.guestId });
      } catch (e) {
        if (e instanceof ShareError) throw new ApiError(409, "conflict", `That can't be done now: ${e.message}.`);
        throw e;
      }
      await saveShare(tx, r.id, s, next, body.paidIn, null);
      await settleIfDone(tx, r.id);
      return guestView(tx, await current(tx, g.planId), g.guestId);
    }))),
};
