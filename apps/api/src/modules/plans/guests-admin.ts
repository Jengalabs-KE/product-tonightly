/**
 * The organiser's guest routes (plan/12 1.4 and 1.10): add a named guest, "they know", undo a name
 * chip claim, approve, remove, and reset the plan link. The organiser alone: the co-organiser and
 * members get 403, anyone else 404. Each change locks the plan row first, so it cannot slip in
 * beside a guest's own join or claim.
 */
import { type PlanGuest } from "@tonightly/contracts";
import { linkCode } from "../../lib/crypto";
import type { Tx } from "../../lib/db";
import { ApiError, bad, conflict, notFound } from "../../lib/errors";
import { handler, type Handlers } from "../../lib/http";
import { isLoop, lockPlanRow, type PlanRow } from "./engine";
import { requireOrganiser } from "./read";
import { organiserSeat, takeSeatOr } from "./seats";

async function asOrganiser(tx: Tx, planId: string, userId: string, lock = true): Promise<PlanRow> {
  const row = await lockPlanRow(tx, planId, lock);
  await requireOrganiser(tx, row, userId);
  if (!isLoop(row)) throw bad("Guests are for group-loop Plans only.");
  return row;
}

/** Adding, ticking and approving stop once the plan is over. Removing and resetting never do. */
function requireLive(row: PlanRow) {
  if (["cancelled", "expired", "happened"].includes(row.status)) throw new ApiError(409, "plan_closed", "This Plan is closed.");
}

async function list(tx: Tx, planId: string): Promise<{ guests: PlanGuest[] }> {
  const guests = await tx<PlanGuest[]>`
    select id as guest_id, kind, first_name, state, they_know, (kind = 'named' and token_hash is not null) as claimed,
           join_approved as approved
      from public.plan_guests where plan_id = ${planId} order by created_at, id`;
  return { guests: [...guests] };
}

async function find(tx: Tx, planId: string, guestId: string) {
  const [g] = await tx<{ kind: "light" | "named"; claimed: boolean }[]>`
    select kind, token_hash is not null as claimed from public.plan_guests
     where plan_id = ${planId} and id = ${guestId} for update`;
  if (!g) throw notFound("No such guest on this Plan.");
  return g;
}

/**
 * Takes a claim back: the token stops working, what was said under it goes, and the guest is the
 * name the organiser added again (in, so they count for the head count).
 */
async function unclaim(tx: Tx, planId: string, guestId: string) {
  await tx`delete from public.votes where plan_id = ${planId} and guest_id = ${guestId}`;
  await tx`delete from public.plan_cants where plan_id = ${planId} and guest_id = ${guestId}`;
  await tx`delete from public.plan_slot_answers where plan_id = ${planId} and guest_id = ${guestId}`;
  await tx`delete from public.plan_guest_still_coming where plan_id = ${planId} and guest_id = ${guestId}`;
  await tx`update public.plan_guests set token_hash = null, joined_via = 'added_by_organiser',
                  reachable = false, answered_at = null, updated_at = now()
            where plan_id = ${planId} and id = ${guestId}`;
  // T36: a name waiting in line keeps its place there when the plan has its most people going.
  await takeSeatOr(tx, (sp) => sp`update public.plan_guests set state = 'in', updated_at = now() where plan_id = ${planId} and id = ${guestId}`);
}

export const guestAdminHandlers: Handlers = {
  listPlanGuests: handler("listPlanGuests", ({ deps, user, params }) =>
    deps.db.service(user.userId, async (tx) => {
      const row = await asOrganiser(tx, params.planId, user.userId, false);
      return list(tx, row.id);
    })),

  addNamedGuest: handler("addNamedGuest", ({ deps, user, params, body }) =>
    deps.db.service(user.userId, async (tx) => {
      const row = await asOrganiser(tx, params.planId, user.userId);
      requireLive(row);
      const [c] = await tx<{ n: number }[]>`
        select (select count(*) from public.plan_members where plan_id = ${row.id})::int
             + (select count(*) from public.plan_guests where plan_id = ${row.id})::int as n`;
      if (c!.n >= row.maxMembers) throw new ApiError(409, "plan_full", `A plan has at most ${row.maxMembers} people.`);
      await organiserSeat(tx, (sp) => sp`insert into public.plan_guests (plan_id, kind, first_name, they_know, state, joined_via, added_by)
               values (${row.id}, 'named', ${body.firstName}, ${body.theyKnow ?? false}, 'in', 'added_by_organiser', ${user.userId})`);
      return list(tx, row.id);
    })),

  setGuestTheyKnow: handler("setGuestTheyKnow", ({ deps, user, params, body }) =>
    deps.db.service(user.userId, async (tx) => {
      const row = await asOrganiser(tx, params.planId, user.userId);
      requireLive(row);
      const g = await find(tx, row.id, params.guestId);
      if (g.kind !== "named") throw conflict("conflict", "Only a name you added has \"they know\".");
      // A token may sit on a named guest only while "they know" (database check).
      if (!body.theyKnow && g.claimed) await unclaim(tx, row.id, params.guestId);
      await tx`update public.plan_guests set they_know = ${body.theyKnow}, updated_at = now() where id = ${params.guestId}`;
      return list(tx, row.id);
    })),

  undoGuestClaim: handler("undoGuestClaim", ({ deps, user, params }) =>
    deps.db.service(user.userId, async (tx) => {
      const row = await asOrganiser(tx, params.planId, user.userId);
      const g = await find(tx, row.id, params.guestId);
      if (g.kind !== "named" || !g.claimed) throw conflict("conflict", "Nobody has joined with that name.");
      await unclaim(tx, row.id, params.guestId);
      return list(tx, row.id);
    })),

  approveGuest: handler("approveGuest", ({ deps, user, params }) =>
    deps.db.service(user.userId, async (tx) => {
      const row = await asOrganiser(tx, params.planId, user.userId);
      requireLive(row);
      await find(tx, row.id, params.guestId);
      // The database lets only the organiser flip this; `service(user.userId)` names them.
      await organiserSeat(tx, (sp) => sp`update public.plan_guests set join_approved = true, updated_at = now() where id = ${params.guestId}`);
      return list(tx, row.id);
    })),

  removeGuest: handler("removeGuest", ({ deps, user, params }) =>
    deps.db.service(user.userId, async (tx) => {
      const row = await asOrganiser(tx, params.planId, user.userId);
      // Votes, Can'ts and slot answers go with the row (foreign keys).
      const gone = await tx`delete from public.plan_guests where plan_id = ${row.id} and id = ${params.guestId} returning id`;
      if (gone.length === 0) throw notFound("No such guest on this Plan.");
      return list(tx, row.id);
    })),

  resetPlanLink: handler("resetPlanLink", ({ deps, user, params, query }) =>
    deps.db.service(user.userId, async (tx) => {
      // `?confirm=true` is checked by the route's query schema (strict: other keys and values are 400).
      const confirm = query.confirm === "true";
      const row = await asOrganiser(tx, params.planId, user.userId);
      const over = ["happened", "cancelled", "expired"].includes(row.status);
      const decided = ["locked", "booking", "booked"].includes(row.status);
      const [n] = await tx<{ light: number; total: number }[]>`
        select (select count(*) from public.plan_guests where plan_id = ${row.id} and kind = 'light' and join_approved and state = 'in')::int as light,
               (select count(*) from public.plan_members where plan_id = ${row.id} and join_approved and state = 'in')::int
             + (select count(*) from public.plan_guests where plan_id = ${row.id} and join_approved and state = 'in')::int as total`;
      // A head count set by hand does not move when guests go: the message must not say it does.
      const byHand = row.headCount != null;
      if (decided && !confirm && n!.light > 0) {
        const noun = n!.light === 1 ? "guest" : "guests";
        const count = byHand
          ? `The head count stays at ${row.headCount} (set by hand).`
          : `The head count goes to ${n!.total - n!.light}.`;
        throw conflict("conflict", `${n!.light} ${noun} will need to rejoin. ${count} Reset again to confirm.`);
      }
      const code = linkCode();
      await tx`update public.plans set link_code = ${code}, link_reset_at = now(), updated_at = now() where id = ${row.id}`;
      // Claims are freed the way an undo frees them: the next claimant inherits nothing.
      const claimed = await tx<{ id: string }[]>`
        select id from public.plan_guests where plan_id = ${row.id} and kind = 'named' and token_hash is not null`;
      for (const g of claimed) {
        // On a plan that is over, the night's record stays whole: only the token goes (it is refused
        // either way). Votes, Can'ts and slot answers are kept.
        if (over) await tx`update public.plan_guests set token_hash = null, updated_at = now() where plan_id = ${row.id} and id = ${g.id}`;
        else await unclaim(tx, row.id, g.id);
      }
      // Light guests from before the reset are refused by their date (guests/routes), so they could
      // never answer. On a plan still running their rows are deleted (votes, Can'ts, slot answers
      // and repick asks go with the row by foreign key, on delete cascade): the same friends
      // rejoining are not counted twice, and no dead row fills the plan size or the hourly join
      // limit. On a plan that is over the rows stay as the record of who came.
      if (!over) {
        await tx`delete from public.plan_guests where plan_id = ${row.id} and kind = 'light'`;
        await tx`update public.plan_guest_counts set joined_at = '{}' where plan_id = ${row.id}`;
        // On a decided plan the head count just dropped: the card's "What changed" and the venue step
        // must learn of it. A head count set by hand does not move, so nothing is logged then.
        // TODO(booking): on a booked plan, tell the venue of the drop (plan/12 1.4: a change of 2 or
        // more goes to the venue after one tap). Nothing is sent from here.
        if (decided && !byHand && n!.light > 0) {
          const [now] = await tx<{ total: number }[]>`
            select (select count(*) from public.plan_members where plan_id = ${row.id} and join_approved and state = 'in')::int
                 + (select count(*) from public.plan_guests where plan_id = ${row.id} and join_approved and state = 'in')::int as total`;
          await tx`insert into public.plan_changes (plan_id, what, by_user, summary)
                   values (${row.id}, 'head_count', ${user.userId}, ${`Head count: ${now!.total}.`})`;
        }
      }
      return { linkCode: code };
    })),
};
