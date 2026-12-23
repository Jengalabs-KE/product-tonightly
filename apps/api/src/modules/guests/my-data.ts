/**
 * pfgdel: a guest with only a link sees and deletes what Plansy keeps about them for one plan. Rules: the
 * comment in `packages/contracts/src/guest-data.ts`.
 *
 * Unlike the other guest routes this one opens a plan at every stage, link switched off included: the
 * right to delete does not end with the night. It gives nothing away about the plan for it. Without this
 * browser's own guest token the answer is the same as on every other guest route.
 */
import type { GuestMyData } from "@tonightly/contracts";
import { ApiError } from "../../lib/errors";
import { isoReq, type Tx } from "../../lib/db";
import { handler, type Handlers } from "../../lib/http";
import { lockPlanRow } from "../plans/engine";
import { typedBy } from "../plans/i-decide-words";
import { offerResizeAfterOut } from "../plans/night";
import { settleSeats } from "../plans/seats";
import { current } from "../squareup/routes";
import { guardLinkMisses, loadGuest, loadPlan, type GuestRow, type PlanRow } from "./routes";

type OwnPlan = Pick<PlanRow, "id" | "title" | "status" | "linkResetAt">;

/** The plan the link names and the guest this browser's token names on it. `lock` takes the plan row first. */
async function ownGuest(tx: Tx, code: string, header: string | undefined, lock: boolean): Promise<{ p: OwnPlan; g: GuestRow }> {
  if (header !== undefined) {
    const [p] = await tx<OwnPlan[]>`
      select id, title, status, link_reset_at from public.plans where link_code = ${code} and kind = 'plan' ${lock ? tx`for update` : tx``}`;
    if (p) {
      const g = await loadGuest(tx, p as PlanRow, header);
      if (g) return { p, g };
    }
  }
  // The link alone. A link that has ended is 404 like everywhere else, so this route says no more than they do.
  await loadPlan(tx, code, false, true);
  throw new ApiError(401, "guest_token_invalid", "This browser is not on this plan.");
}

const listed = (tx: Tx) => tx`
  left join public.places pl on pl.id = pi.place_id and private.place_is_live(pl.id)
  left join public.events ev on ev.id = pi.event_id and private.event_is_live(ev.id)
  left join public.activities ac on ac.id = pi.activity_id and private.activity_is_listed(ac.id)`;

async function myData(tx: Tx, p: OwnPlan, g: GuestRow): Promise<GuestMyData> {
  const votes = await tx<GuestMyData["votes"]>`
    select coalesce(pl.name, ev.title, ac.title) as place, v.value from public.votes v
      join public.pitches pi on pi.id = v.pitch_id ${listed(tx)}
     where v.guest_id = ${g.id} order by v.created_at, v.id`;
  const times = await tx<{ at: Date }[]>`
    select s.starts_at as at from public.plan_slot_answers a join public.plan_slots s on s.id = a.slot_id
     where a.guest_id = ${g.id} order by s.starts_at`;
  const cant = await tx<GuestMyData["cant"]>`
    select coalesce(pl.name, ev.title, ac.title) as place, x.reason
      from (select pitch_id, reason, created_at from public.plan_cants where guest_id = ${g.id}
            union all select pitch_id, null, created_at from public.plan_rejects where guest_id = ${g.id}) x
      join public.pitches pi on pi.id = x.pitch_id ${listed(tx)}
     order by x.created_at`;
  const [needs] = await tx<{ diet: string[]; allergies: string[]; maxSpendMinor: string | number | null; currency: string | null; areas: string[] }[]>`
    select l.diet, l.allergies, l.max_spend_minor, l.currency,
           array(select a.name from public.areas a where a.id = any (l.cant_travel_areas) order by a.name) as areas
      from public.plan_guest_limits l where l.guest_id = ${g.id}`;
  const suggested = await tx<{ place: string | null; start: Date | null; chosen: boolean }[]>`
    select coalesce(pl.name, ev.title, ac.title) as place, null::timestamptz as start, p.decided_pitch_id is not distinct from pi.id as chosen
      from public.pitches pi join public.plans p on p.id = pi.plan_id ${listed(tx)}
     where pi.guest_id = ${g.id}
    union all
    select pl.name, (s ->> 'start')::timestamptz, false
      from public.plans p
      cross join lateral jsonb_array_elements(case when jsonb_typeof(p.settings #> '{i_decide,suggestions}') = 'array'
                                                   then p.settings #> '{i_decide,suggestions}' else '[]'::jsonb end) s
      left join public.places pl on pl.id = (s ->> 'place_id')::uuid and private.place_is_live(pl.id)
     where p.id = ${p.id} and s ->> 'guest_id' = ${g.id}`;
  // One whose payer is gone is cancelled too, but stands (and may be owed) until a new one takes its place.
  const stands = (await current(tx, p.id))?.id ?? null;
  const bills = await tx<{ cancelled: boolean; amountMinor: string | number; currency: string; state: GuestMyData["bills"][number]["state"] }[]>`
    select h.amount_minor, s.currency, h.state, s.status = 'cancelled' and s.id is distinct from ${stands}::uuid as cancelled
      from public.square_up_guest_shares h join public.square_ups s on s.id = h.square_up_id
     where h.guest_id = ${g.id} order by h.created_at`;
  const [rest] = await tx<{ iDecide: boolean; still: GuestMyData["stillComing"]; waiting: boolean; asked: boolean; photos: number }[]>`
    select (select settings ? 'i_decide' from public.plans where id = ${p.id}) as i_decide,
           (select answer from public.plan_guest_still_coming where guest_id = ${g.id}) as still,
           exists (select 1 from public.plan_seat_line where guest_id = ${g.id}) as waiting,
           exists (select 1 from public.plan_repick_asks where guest_id = ${g.id}) as asked,
           (select count(*)::int from public.plan_album_photos where guest_id = ${g.id} and removed_at is null) as photos`;
  return {
    plan: { title: p.title, status: p.status },
    firstName: g.firstName,
    nameFromOrganiser: g.kind === "named",
    joinedAt: isoReq(g.createdAt),
    answer: g.state,
    stillComing: rest!.still,
    waitingForSeat: rest!.waiting,
    votes: [...votes],
    times: times.map((t) => isoReq(t.at)),
    cant: [...cant],
    needs: needs ? { ...needs, maxSpendMinor: needs.maxSpendMinor === null ? null : Number(needs.maxSpendMinor), currency: needs.currency as never } : null,
    suggestions: suggested.map((s) => ({ place: s.place, start: s.start ? isoReq(s.start) : null, chosen: s.chosen })),
    iDecide: rest!.iDecide,
    typed: await typedBy(tx, g.id),
    askedForAnotherPlace: rest!.asked,
    photos: rest!.photos,
    bills: bills.map((b) => ({ amountMinor: Number(b.amountMinor), currency: b.currency as never, state: b.state, ...(b.cancelled ? { cancelled: true } : {}) })),
  };
}

export const guestDataHandlers: Handlers = {
  getGuestMyData: guardLinkMisses(handler("getGuestMyData", ({ deps, params, c }) =>
    deps.db.service(null, async (tx) => {
      const { p, g } = await ownGuest(tx, params.linkCode, c.req.header("x-guest-token"), false);
      return myData(tx, p, g);
    }))),

  deleteGuestMyData: guardLinkMisses(handler("deleteGuestMyData", ({ deps, params, c }) =>
    deps.db.service(null, async (tx) => {
      const { p, g } = await ownGuest(tx, params.linkCode, c.req.header("x-guest-token"), true);
      // On a decided plan this is somebody dropping out: the organiser is offered the smaller table, with a
      // number and no name. A name the organiser added stays counted, so nothing drops then.
      if (g.kind !== "named" && g.state === "in") await offerResizeAfterOut(tx, await lockPlanRow(tx, p.id, true), g.id);
      const [done] = await tx<{ how: "deleted" | "name_stays" | null }[]>`select private.delete_guest(${p.id}, ${g.id}) as how`;
      if (!done?.how) throw new ApiError(401, "guest_token_invalid", "This browser is not on this plan.");
      // A seat they held, or were offered, goes to the next in line.
      await settleSeats(tx, p.id);
      return { deleted: true as const, nameStays: done.how === "name_stays" };
    }))),
};
