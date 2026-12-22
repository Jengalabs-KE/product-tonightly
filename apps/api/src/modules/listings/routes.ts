/**
 * pf22: "Report a problem" and "Claim this page" on a place or event page.
 *
 * Both only open a case that a person decides in the admin console. Neither changes a listing, and a
 * claim request gives no access: it is a `pending` venue_claims row with a link to check, and no code
 * is ever issued for it.
 *
 *   Reports: `reports` (the admin console's Moderation page), plus `field_reports` (the freshness
 *   signal, plan/02) when the reason says which fact is wrong.
 *   Claims:  `venue_claims` (the admin console's Venue claims page).
 *
 * Repeats: one open report per person per listing, and no new one for 24 hours after it was filed;
 * ten new reports a person a day. One waiting claim per person per place, three requests a day, and a
 * week's wait after we turn one down.
 */
import {
  LISTING_REPORTS_PER_DAY,
  PAGE_CLAIMS_PER_DAY,
  PAGE_CLAIM_WAIT_DAYS,
  webLink,
  type ListingKind,
  type ListingReportReason,
} from "@tonightly/contracts";
import type { Tx } from "../../lib/db";
import { ApiError, bad, notFound } from "../../lib/errors";
import { handler, type Handlers } from "../../lib/http";
import { dueTimes } from "../takes/shared";

const TABLE: Record<ListingKind, "places" | "events"> = { place: "places", event: "events" };
const NOT_LISTED: Record<ListingKind, string> = { place: "That place isn't listed.", event: "That event isn't listed." };

/** The fact a reason says is wrong, for the moderator and the freshness signal. */
const FIELD: Record<ListingReportReason, string | null> = {
  closed: "status", cancelled: "status", moved: "location", wrong_hours: "hours", wrong_price: "price", safety: null, other: null,
};

/** field_reports.claim takes these; "other" is a note for a person, not a claim about a fact. */
const isFieldClaim = (r: ListingReportReason) => r !== "other";

/** The one report this person already has on this listing that stops a new one, if any. */
async function ownReport(tx: Tx, userId: string, table: string, id: string) {
  const [r] = await tx<{ id: string; reason: string; open: boolean }[]>`
    select id, reason, status in ('open', 'reviewing') as open from public.reports
     where reporter_id = ${userId} and target_table = ${table} and target_id = ${id}
       and (status in ('open', 'reviewing') or created_at > now() - interval '24 hours')
     order by open desc, created_at desc limit 1`;
  return r ?? null;
}

async function claimState(tx: Tx, userId: string, placeId: string): Promise<"claimed" | "waiting" | "turned_down" | "free"> {
  const [p] = await tx<{ claimed: boolean; mine: boolean; turnedDown: boolean }[]>`
    select (p.claimed_by is not null or p.is_claimed
              or exists (select 1 from public.venue_claims c where c.place_id = p.id and c.status = 'verified')) as claimed,
           exists (select 1 from public.venue_claims c where c.place_id = p.id and c.user_id = ${userId} and c.status = 'pending') as mine,
           exists (select 1 from public.venue_claims c where c.place_id = p.id and c.user_id = ${userId} and c.status = 'rejected'
                      and c.ended_at > now() - make_interval(days => ${PAGE_CLAIM_WAIT_DAYS})) as turned_down
      from public.places p where p.id = ${placeId}`;
  if (p!.mine) return "waiting";
  if (p!.claimed) return "claimed";
  return p!.turnedDown ? "turned_down" : "free";
}

function refuseClaim(state: "claimed" | "turned_down"): ApiError {
  return state === "claimed"
    ? new ApiError(409, "conflict", "This page is already claimed. If that's wrong, use Report a problem.")
    : new ApiError(409, "conflict", `We checked your last request for this page recently. You can ask again ${PAGE_CLAIM_WAIT_DAYS} days after our answer.`);
}

export const listingHandlers: Handlers = {
  reportListing: handler("reportListing", async ({ deps, user, body }) => {
    const table = TABLE[body.kind];
    // Only a listing anyone can see can be reported: read it as a signed-out visitor.
    const [live] = await deps.db.asAnon((tx) =>
      body.kind === "place" ? tx`select 1 from public.places where id = ${body.id}` : tx`select 1 from public.events where id = ${body.id}`);
    if (!live) throw notFound(NOT_LISTED[body.kind]);

    const urgent = body.reason === "safety";
    const category = urgent ? ("safety" as const) : ("other" as const);
    const before = await deps.db.service(user.userId, async (tx) => {
      const mine = await ownReport(tx, user.userId, table, body.id);
      // A safety concern on top of an open, less urgent report moves that report up.
      if (mine?.open && urgent && mine.reason !== "safety") {
        const { dueBy, firstLookBy } = await dueTimes(tx, category);
        await tx`update public.reports set reason = ${body.reason}, category = ${category}, target_field = null,
                        note = coalesce(${body.note || null}, note), due_by = ${dueBy}, first_look_by = ${firstLookBy}
                  where id = ${mine.id}`;
      }
      return mine;
    });
    if (before) return { received: true as const, repeat: true };

    await deps.limiter.hit([{ name: "listing_report.day", windowSeconds: 86400, max: LISTING_REPORTS_PER_DAY }], `user:${user.userId}`);
    const filed = await deps.db.service(user.userId, async (tx) => {
      const { dueBy, firstLookBy } = await dueTimes(tx, category);
      const [r] = await tx<{ id: string }[]>`
        insert into public.reports (reporter_id, target_table, target_id, target_field, reason, category, source, note, due_by, first_look_by)
        values (${user.userId}, ${table}, ${body.id}, ${FIELD[body.reason]}, ${body.reason}, ${category}, 'user', ${body.note || null}, ${dueBy}, ${firstLookBy})
        on conflict (reporter_id, target_table, target_id) where status in ('open', 'reviewing') and reporter_id is not null
        do nothing
        returning id`;
      if (!r) return false;
      if (isFieldClaim(body.reason))
        await tx`
          insert into public.field_reports (user_id, target_table, target_id, field, claim)
          select ${user.userId}, ${table}, ${body.id}, ${FIELD[body.reason]}, ${body.reason}
           where not exists (select 1 from public.field_reports f
                              where f.user_id = ${user.userId} and f.target_table = ${table} and f.target_id = ${body.id}
                                and f.claim = ${body.reason} and f.created_at > now() - interval '30 days')`;
      return true;
    });
    return { received: true as const, repeat: !filed };
  }),

  requestPageClaim: handler("requestPageClaim", async ({ deps, user, params, body }) => {
    const link = webLink(body.link);
    if (!link) throw bad("Give a full web address, starting with https://");
    const [live] = await deps.db.asAnon((tx) => tx`select 1 from public.places where id = ${params.placeId}`);
    if (!live) throw notFound(NOT_LISTED.place);

    const state = await deps.db.service(user.userId, (tx) => claimState(tx, user.userId, params.placeId));
    const waiting = { received: true as const, status: "waiting" as const };
    if (state === "waiting") return { ...waiting, repeat: true };
    if (state !== "free") throw refuseClaim(state);

    await deps.limiter.hit([{ name: "page_claim.day", windowSeconds: 86400, max: PAGE_CLAIMS_PER_DAY }], `user:${user.userId}`);
    return deps.db.service(user.userId, async (tx) => {
      // Two taps at once make one request: the second waits here, then finds the first one.
      await tx`select pg_advisory_xact_lock(hashtextextended(${`page_claim|${user.userId}|${params.placeId}`}, 0))`;
      const now = await claimState(tx, user.userId, params.placeId);
      if (now === "waiting") return { ...waiting, repeat: true };
      if (now !== "free") throw refuseClaim(now);
      const [c] = await tx<{ id: string }[]>`
        insert into public.venue_claims (place_id, user_id, method, status, terms_version, channel, role, whatsapp_bookings, venue_link)
        values (${params.placeId}, ${user.userId}, 'site_link', 'pending', ${body.termsVersion}, 'app', ${body.role}, false, ${link})
        returning id`;
      await tx`select private.log('venue_claim.started', 'venue_claims', ${c!.id}, ${tx.json({ method: "site_link", from: "place_page" })})`;
      return { ...waiting, repeat: false };
    });
  }),
};
