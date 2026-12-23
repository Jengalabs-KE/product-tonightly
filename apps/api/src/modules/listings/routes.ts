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
 * Repeats: one open report per person per listing, and no new one for 24 hours after it was filed
 * (a safety concern is filed anyway, unless it repeats an open report or says nothing new after a
 * recent safety report). What is new in a repeat is kept on the open report. Ten new reports a person a day. One waiting claim per person per place, three requests a day, and a
 * week's wait after we turn one down.
 */
import {
  LISTING_NOTE_MAX,
  LISTING_REPORTS_PER_DAY,
  LISTING_REPORT_REASONS,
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

type ReportBody = { kind: ListingKind; id: string; reason: ListingReportReason; note?: string };

/**
 * The one report this person already has on this listing that stops a new one, if any: an open one,
 * or one filed in the last 24 hours. A safety concern is only a repeat of an open report or of a
 * recent safety report that already holds its words: a decision on something else, or on older words,
 * must never swallow it.
 *
 * The row stays locked, so staff can't decide it while words are added to it. When a decision got
 * there first, this waits for it and then reads the report as decided.
 */
async function ownReport(tx: Tx, userId: string, table: string, id: string, urgent: boolean, words: string) {
  const [r] = await tx<{ id: string; reason: ListingReportReason; note: string | null; open: boolean }[]>`
    select id, reason, note, status in ('open', 'reviewing') as open from public.reports
     where reporter_id = ${userId} and target_table = ${table} and target_id = ${id}
       and (status in ('open', 'reviewing')
            or (created_at > now() - interval '24 hours' and (not ${urgent} or (reason = 'safety' and position(${words} in coalesce(note, '')) > 0))))
     order by open desc, created_at desc limit 1
       for update`;
  return r ?? null;
}

/** A reason in words, for a note. Empty for "something else", which is no fact of its own. */
function alsoFact(kind: ListingKind, reason: ListingReportReason): string {
  const label = isFieldClaim(reason) && LISTING_REPORT_REASONS[kind].find((x) => x.key === reason)?.label;
  return label ? `Also: ${label}.` : "";
}

/** Both notes within the database's limit. The one that matters more is kept whole. */
export function joinNotes(old: string | null, added: string, addedFirst: boolean): string {
  if (!old) return added.slice(0, LISTING_NOTE_MAX);
  if (!added || old.includes(added)) return old;
  const room = (keep: string) => Math.max(0, LISTING_NOTE_MAX - keep.length - 1);
  const joined = addedFirst ? `${old.slice(0, room(added))}\n${added}` : `${old}\n${added.slice(0, room(old))}`;
  return joined.trim().slice(0, LISTING_NOTE_MAX);
}

/** The freshness signal: the same fact from the same person counts once a month. */
async function signal(tx: Tx, userId: string, table: string, body: ReportBody) {
  if (!isFieldClaim(body.reason)) return;
  await tx`
    insert into public.field_reports (user_id, target_table, target_id, field, claim)
    select ${userId}, ${table}, ${body.id}, ${FIELD[body.reason]}, ${body.reason}
     where not exists (select 1 from public.field_reports f
                        where f.user_id = ${userId} and f.target_table = ${table} and f.target_id = ${body.id}
                          and f.claim = ${body.reason} and f.created_at > now() - interval '30 days')`;
}

/**
 * Answers a repeat, keeping what is new in it, or returns null when a new report should be filed.
 * Takes a lock for this person and listing, so two reports sent at once are handled one by one.
 */
async function settleRepeat(tx: Tx, userId: string, table: string, body: ReportBody) {
  await tx`select pg_advisory_xact_lock(hashtextextended(${`listing_report|${userId}|${table}|${body.id}`}, 0))`;
  const urgent = body.reason === "safety";
  const mine = await ownReport(tx, userId, table, body.id, urgent, body.note ?? "");
  if (!mine) return null;
  if (!mine.open) return { received: true as const, repeat: true, checked: true };

  const moveUp = urgent && mine.reason !== "safety";
  // A different fact from the one on the report is written in the note, where staff will see it.
  const also = !urgent && body.reason !== mine.reason ? alsoFact(body.kind, body.reason) : "";
  const added = [also, body.note ?? ""].filter(Boolean).join(" ");
  // Moving up replaces the reason, so the first fact goes into the note too, before the person's words.
  const old = moveUp ? [alsoFact(body.kind, mine.reason), mine.note ?? ""].filter(Boolean).join(" ") || null : mine.note;
  const note = added ? joinNotes(old, added, urgent || mine.reason !== "safety") : old;
  if (moveUp) {
    const { dueBy, firstLookBy } = await dueTimes(tx, "safety");
    await tx`update public.reports set reason = 'safety', category = 'safety', target_field = null,
                    note = ${note}, due_by = ${dueBy}, first_look_by = ${firstLookBy}
              where id = ${mine.id}`;
  } else if (note !== mine.note) {
    await tx`update public.reports set note = ${note} where id = ${mine.id}`;
  }
  await signal(tx, userId, table, body);
  return { received: true as const, repeat: true };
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

    const category = body.reason === "safety" ? ("safety" as const) : ("other" as const);
    const before = await deps.db.service(user.userId, (tx) => settleRepeat(tx, user.userId, table, body));
    if (before) return before;

    await deps.limiter.hit([{ name: "listing_report.day", windowSeconds: 86400, max: LISTING_REPORTS_PER_DAY }], `user:${user.userId}`);
    return deps.db.service(user.userId, async (tx) => {
      // Another report of theirs may have arrived while the limit was counted.
      const meanwhile = await settleRepeat(tx, user.userId, table, body);
      if (meanwhile) return meanwhile;
      const { dueBy, firstLookBy } = await dueTimes(tx, category);
      const [r] = await tx<{ id: string }[]>`
        insert into public.reports (reporter_id, target_table, target_id, target_field, reason, category, source, note, due_by, first_look_by)
        values (${user.userId}, ${table}, ${body.id}, ${FIELD[body.reason]}, ${body.reason}, ${category}, 'user', ${body.note || null}, ${dueBy}, ${firstLookBy})
        on conflict (reporter_id, target_table, target_id) where status in ('open', 'reviewing') and reporter_id is not null
        do nothing
        returning id`;
      if (!r) {
        // Only a report filed by another route can be in the way here: keep these details on it. If it
        // was decided meanwhile, nothing is stored: say so, never "we have it".
        const other = await settleRepeat(tx, user.userId, table, body);
        if (!other) throw new ApiError(409, "conflict", "That didn't go through. Please send it again.");
        return other;
      }
      await signal(tx, user.userId, table, body);
      return { received: true as const, repeat: false };
    });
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
