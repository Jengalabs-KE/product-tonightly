/**
 * Party routes (B31): host a party, the share link, RSVP without the app, the host's guest list,
 * accept or decline, host messages, call it off, report. Rules: docs/product/09 "Private parties",
 * plan/01 6.2 ("Private parties: host, co-hosts, and guests with an accepted RSVP; address only
 * after acceptance"). Reads and writes run with the service key; who sees what is decided in
 * `read.ts`, and the address in the database (`private.party_address_for`).
 */
import type { GuestStanding } from "@tonightly/contracts";
import { isAdultTarget, refuseAdultTarget, saidUnder18 } from "../../lib/age";
import { linkCode } from "../../lib/crypto";
import { isoReq, type Tx } from "../../lib/db";
import { ApiError, bad, EndedLink, forbidden, notFound } from "../../lib/errors";
import { handler, type Handlers } from "../../lib/http";
import { countingLinkMisses } from "../../lib/link-misses";
import { hasLines, joinNotes } from "../../lib/report-note";
import { dueTimes } from "../takes/shared";
import { dropOldDecision, fewerNotTold, letInAndNotToldNo, notifyAll, partyAudience, scheduleReminders } from "./jobs";
import {
  approvalNeeded,
  blockedWithHost,
  isHost,
  linkOn,
  loadParty,
  loadRsvp,
  partyIdByLink,
  partyStatus,
  partyView,
  preview,
  rsvpOpen,
  seesDetails,
  counts,
  stillHere,
  type PartyRow,
} from "./read";

const MAX_HOURS = 24;
/** Limits on top of the route classes: parties a day per host, host messages a day per party. */
const PARTY_CREATE_LIMIT = [{ name: "party.create.day", windowSeconds: 86_400, max: 10 }];
const PARTY_MESSAGE_LIMIT = [{ name: "party.message.day", windowSeconds: 86_400, max: 10 }];
/** What a report is about, for its place in the staff list (docs/product/06). */
const REPORT_CATEGORY = { safety: "safety", harassment: "harm", spam: "spam", other: "other" } as const;
/** These come before everything else in the staff list. */
const URGENT = new Set<string>(["harm", "legal", "safety"]);
const PARTY_REPORT_LIMIT = [{ name: "party.report.day", windowSeconds: 86_400, max: 10 }];

async function dbNow(tx: Tx): Promise<number> {
  const [r] = await tx<{ now: number }[]>`select (extract(epoch from now()) * 1000)::float8 as now`;
  return r!.now;
}

/** The date in the city's time zone ("2027-02-12"). */
function localDate(ms: number, zone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(ms);
}

function checkWindow(planDate: string, w: { start: string; end: string }, now: number, zone: string) {
  const s = Date.parse(w.start);
  const e = Date.parse(w.end);
  if (s <= now) throw bad("The party has to start in the future.");
  if (e - s > MAX_HOURS * 3600_000) throw bad(`A party can last at most ${MAX_HOURS} hours.`);
  if (localDate(s, zone) !== planDate) throw bad("The date and the start time don't match.");
}

/** A new RSVP deadline: still ahead, and not after the start. */
function checkDeadline(deadline: string, startMs: number, now: number) {
  const d = Date.parse(deadline);
  if (d <= now) throw bad("The RSVP deadline is already over.");
  if (d > startMs) throw bad("The RSVP deadline must be before the party starts.");
}

async function cityOf(tx: Tx, cityId: string | undefined, userId: string): Promise<{ id: string; timeZone: string }> {
  const [c] = await tx<{ id: string; timeZone: string }[]>`
    select c.id, c.time_zone from public.cities c
     where c.id = coalesce(${cityId ?? null}::uuid, (select city_id from public.users where id = ${userId}),
                           (select id from public.cities where slug = 'nairobi'))`;
  if (!c) throw bad("Pick a city we cover.");
  return c;
}

async function checkPlaceAndArea(tx: Tx, userId: string, cityId: string, placeId: string | null | undefined, areaId: string | null | undefined) {
  if (placeId) {
    const [pl] = await tx`select 1 from public.places where id = ${placeId} and listing_status = 'live'`;
    if (!pl) throw bad("We couldn't find that venue.");
    await refuseAdultTarget(tx, userId, { placeId });
  }
  if (areaId) {
    const [a] = await tx`select 1 from public.areas where id = ${areaId} and city_id = ${cityId}`;
    if (!a) throw bad("That area isn't in this city.");
  }
}

async function requireHost(tx: Tx, p: PartyRow, userId: string): Promise<void> {
  if (!(await isHost(tx, p.id, userId))) throw notFound("No such party.");
}

function requireNotCancelled(p: PartyRow) {
  if (p.status === "cancelled") throw new ApiError(409, "plan_closed", "This party was called off.");
}

/** Going guests the host has let in, with plus-ones, leaving one person out (they are answering). */
async function goingExcept(tx: Tx, planId: string, userId: string): Promise<number> {
  const [r] = await tx<{ n: number }[]>`
    select coalesce(sum(1 + r.plus_ones), 0)::int as n from public.party_rsvps r join public.plans p on p.id = r.plan_id
     where r.plan_id = ${planId} and r.user_id <> ${userId} and r.answer = 'going' and r.accepted and not r.declined
       and exists (select 1 from public.users u where u.id = r.user_id and ${stillHere(tx)})
       and not private.is_blocked_between(p.organiser_id, r.user_id)`;
  return r!.n;
}

/** How many places are left, in words: "Only 1 place is left", "Only 2 more places are left". Never at none. */
const onlyLeft = (n: number, more = false) => `Only ${n} ${more ? "more " : ""}${n === 1 ? "place is" : "places are"} left`;

/**
 * The guests as a host may see them, first answered first; `only` for one of them. Somebody who shares a block
 * with the host or with the co-host who asks is not among them, and neither is an account that is gone.
 */
async function guestRows(tx: Tx, p: PartyRow, viewerId: string, only?: string) {
  const rows = await tx<{
    userId: string; firstName: string | null; kind: "member" | "guest"; answer: "going" | "maybe" | "cant"; accepted: boolean;
    declined: boolean; plusOnes: number; answers: Record<string, string>; confirmed18Plus: boolean; answeredAt: Date;
  }[]>`
    select r.user_id, u.first_name, u.kind, r.answer, r.accepted, r.declined, r.plus_ones, r.answers,
           r.confirmed_18_plus_at is not null as confirmed_18_plus, r.updated_at as answered_at
      from public.party_rsvps r join public.users u on u.id = r.user_id
     where r.plan_id = ${p.id} and ${stillHere(tx)} and (${only ?? null}::uuid is null or r.user_id = ${only ?? null}::uuid)
       and not private.is_blocked_between(${p.organiserId}::uuid, r.user_id) and not private.is_blocked_between(${viewerId}::uuid, r.user_id)
     order by r.created_at, r.user_id`;
  return rows.map((g) => ({ ...g, answeredAt: isoReq(g.answeredAt) }));
}

/** One of them, or the same 404 for somebody who never answered, left, or is across a block. */
async function guestRow(tx: Tx, p: PartyRow, viewerId: string, userId: string) {
  const [g] = await guestRows(tx, p, viewerId, userId);
  if (!g) throw notFound("That person isn't on the guest list any more.");
  return g;
}

export const partyHandlers: Handlers = {
  createParty: handler("createParty", async ({ deps, user, body }) => {
    await deps.limiter.hit(PARTY_CREATE_LIMIT, `user:${user.userId}`);
    const planId = await deps.db.service(user.userId, async (tx) => {
      const city = await cityOf(tx, body.cityId, user.userId);
      const now = await dbNow(tx);
      checkWindow(body.planDate, body.window, now, city.timeZone);
      if (body.rsvpDeadline) checkDeadline(body.rsvpDeadline, Date.parse(body.window.start), now);
      await checkPlaceAndArea(tx, user.userId, city.id, body.placeId, body.areaId);
      const settings = { anonymous_pitches: true, open_voting: false, show_pitched_by: false, tilly_picks: false,
        anyone_with_link: true, approval_needed: body.approvalNeeded };
      const [p] = await tx<{ id: string }[]>`
        insert into public.plans (kind, title, organiser_id, occasion, city_id, area_id, plan_date, proposed_window, settings,
                                  link_code, status)
        values ('party', ${body.title}, ${user.userId}, 'party', ${city.id}, ${body.areaId ?? null}, ${body.planDate},
                tstzrange(${body.window.start}::timestamptz, ${body.window.end}::timestamptz, '[)'),
                ${tx.json(settings)}, ${linkCode()}, 'gathering')
        returning id`;
      await tx`insert into public.party_details (plan_id, host_id, type, visibility, place_id, cover, plus_ones_allowed, max_guests,
                                                 rsvp_deadline, questions, adults_only, show_guest_list)
               values (${p!.id}, ${user.userId}, ${body.type}, 'private', ${body.placeId ?? null}, ${body.cover ?? null},
                       ${body.plusOnesAllowed}, ${body.maxGuests ?? null}, ${body.rsvpDeadline ?? null}, ${tx.json(body.questions)},
                       ${body.adultsOnly}, ${body.showGuestList})`;
      if (body.address) await tx`select private.seal_party_address(${p!.id}::uuid, ${body.address})`;
      await scheduleReminders(tx, p!.id);
      return p!.id;
    });
    return deps.db.service(user.userId, (tx) => partyView(tx, planId, user.userId));
  }),

  listMyParties: handler("listMyParties", async ({ deps, user }) => {
    const rows = await deps.db.service(user.userId, (tx) => tx<
      { planId: string; title: string | null; planDate: string; wStart: Date; wEnd: Date; status: string; role: "host" | "guest"; answer: "going" | "maybe" | "cant" | null; now: Date }[]
    >`select p.id as plan_id, p.title, to_char(p.plan_date, 'YYYY-MM-DD') as plan_date, lower(p.proposed_window) as w_start,
             upper(p.proposed_window) as w_end, p.status, x.role, x.answer, now() as now
        from (select m.plan_id, 'host'::text as role, null::text as answer from public.plan_members m
               where m.user_id = ${user.userId} and m.role in ('organiser', 'cohost')
              union all
              select r.plan_id, 'guest', r.answer from public.party_rsvps r join public.plans pp on pp.id = r.plan_id
               where r.user_id = ${user.userId} and not r.declined
                 and not private.is_blocked_between(pp.organiser_id, r.user_id)) x
        join public.plans p on p.id = x.plan_id and p.kind = 'party'
       order by upper(p.proposed_window) < now(),
                case when upper(p.proposed_window) >= now() then lower(p.proposed_window) end asc,
                lower(p.proposed_window) desc
       limit 100`);
    return {
      parties: rows.map((r) => ({
        planId: r.planId,
        title: r.title ?? "A party",
        planDate: r.planDate,
        window: { start: isoReq(r.wStart), end: isoReq(r.wEnd) },
        status: r.status === "cancelled" ? ("cancelled" as const) : r.status === "happened" || r.wEnd <= r.now ? ("over" as const) : ("open" as const),
        role: r.role,
        answer: r.answer,
      })),
    };
  }),

  partyPreview: handler("partyPreview", async ({ deps, auth, params, ip }) =>
    countingLinkMisses(deps.limiter, ip, () => deps.db.service(null, async (tx) => {
      const id = await partyIdByLink(tx, params.linkCode);
      if (!id) throw notFound("This link has expired.");
      const p = await loadParty(tx, id);
      // A link that is off, called off or over shows the same page as one that never existed.
      const ended = new EndedLink(404, "not_found", "This link has expired.");
      if (!linkOn(p) || partyStatus(p) !== "open") throw ended;
      if (auth && (await blockedWithHost(tx, p, auth.userId))) throw ended;
      return preview(p);
    }))),

  getMyParty: handler("getMyParty", ({ deps, user, params, query }) =>
    deps.db.service(user.userId, (tx) => partyView(tx, params.planId, user.userId, { linkCode: query.linkCode }))),

  updateParty: handler("updateParty", async ({ deps, user, params, body }) => {
    await deps.db.service(user.userId, async (tx) => {
      const p = await loadParty(tx, params.planId, { forUpdate: true });
      await requireHost(tx, p, user.userId);
      requireNotCancelled(p);
      if (partyStatus(p) === "over") throw new ApiError(409, "plan_closed", "This party is over.");
      const now = await dbNow(tx);
      const timeChanged = body.window !== undefined &&
        (Date.parse(body.window.start) !== p.wStart.getTime() || Date.parse(body.window.end) !== p.wEnd.getTime());
      // An unchanged date and time are not checked again (a form may send them with any edit).
      if (body.window && body.planDate && (timeChanged || body.planDate !== p.planDate)) checkWindow(body.planDate, body.window, now, p.timeZone);
      const startMs = body.window ? Date.parse(body.window.start) : p.wStart.getTime();
      // The deadline is checked only when it changes; a form that sends the old one with any edit is fine.
      const deadlineChanged = !!body.rsvpDeadline && Date.parse(body.rsvpDeadline) !== p.rsvpDeadline?.getTime();
      if (deadlineChanged) checkDeadline(body.rsvpDeadline!, startMs, now);
      else if (body.rsvpDeadline !== null && timeChanged && p.rsvpDeadline && p.rsvpDeadline.getTime() > startMs)
        throw bad("The RSVP deadline must be before the party starts. Move it too.");
      if (p.cityId) await checkPlaceAndArea(tx, user.userId, p.cityId, body.placeId, body.areaId);
      const [old] = body.address !== undefined
        ? await tx<{ address: string | null }[]>`select private.party_address_for(${p.id}::uuid, ${user.userId}::uuid) as address`
        : [{ address: null }];
      const settings = {
        ...p.settings,
        ...(body.approvalNeeded !== undefined ? { approval_needed: body.approvalNeeded } : {}),
        ...(body.linkOn !== undefined ? { anyone_with_link: body.linkOn } : {}),
      };
      await tx`update public.plans set
                 title = ${body.title ?? p.title},
                 area_id = ${body.areaId !== undefined ? body.areaId : p.areaId},
                 plan_date = ${body.planDate ?? p.planDate},
                 proposed_window = ${body.window ? tx`tstzrange(${body.window.start}::timestamptz, ${body.window.end}::timestamptz, '[)')` : tx`proposed_window`},
                 settings = ${tx.json(settings as never)},
                 updated_at = now()
               where id = ${p.id}`;
      await tx`update public.party_details set
                 type = ${body.type ?? p.type},
                 place_id = ${body.placeId !== undefined ? body.placeId : p.placeId},
                 cover = ${body.cover !== undefined ? body.cover : p.cover},
                 plus_ones_allowed = ${body.plusOnesAllowed ?? p.plusOnesAllowed},
                 max_guests = ${body.maxGuests !== undefined ? body.maxGuests : p.maxGuests},
                 rsvp_deadline = ${body.rsvpDeadline !== undefined ? body.rsvpDeadline : p.rsvpDeadline},
                 questions = ${tx.json(body.questions ?? p.questions)},
                 adults_only = ${body.adultsOnly ?? p.adultsOnly},
                 show_guest_list = ${body.showGuestList ?? p.showGuestList},
                 updated_at = now()
               where plan_id = ${p.id}`;
      if (body.address !== undefined) await tx`select private.seal_party_address(${p.id}::uuid, ${body.address})`;
      // Fewer plus-ones allowed: answers above the new limit are trimmed (they count toward the limit). Somebody told no
      // hears nothing about the party now: theirs are trimmed, and said, when a host lets them in after all.
      const trimmedIds = new Set<string>();
      if (body.plusOnesAllowed !== undefined && body.plusOnesAllowed < p.plusOnesAllowed) {
        const trimmed = await tx<{ userId: string }[]>`
          update public.party_rsvps set plus_ones = ${body.plusOnesAllowed}, updated_at = now()
           where plan_id = ${p.id} and plus_ones > ${body.plusOnesAllowed} and not declined returning user_id`;
        for (const t of trimmed) trimmedIds.add(t.userId);
      }
      // Approval switched off: everyone waiting is let in, oldest first, while the guest limit allows.
      if (body.approvalNeeded === false && approvalNeeded(p)) {
        const waiting = await tx<{ userId: string; answer: string; plusOnes: number }[]>`
          select r.user_id, r.answer, r.plus_ones from public.party_rsvps r
           where r.plan_id = ${p.id} and not r.accepted and not r.declined and r.answer in ('going', 'maybe')
             and not private.is_blocked_between(${p.organiserId}::uuid, r.user_id)
           order by r.created_at`;
        const max = body.maxGuests !== undefined ? body.maxGuests : p.maxGuests;
        const letIn: string[] = [];
        for (const w of waiting) {
          if (w.answer === "going" && max !== null && (await goingExcept(tx, p.id, w.userId)) + 1 + w.plusOnes > max) continue;
          await tx`update public.party_rsvps set accepted = true, updated_at = now() where plan_id = ${p.id} and user_id = ${w.userId}`;
          letIn.push(w.userId);
        }
        await notifyAll(tx, letIn, "party_accepted", { planId: p.id });
      }
      const what: string[] = [];
      if (timeChanged) what.push("time");
      const newAddress = body.address === undefined ? undefined : (body.address?.trim() ?? null);
      if ((newAddress !== undefined && newAddress !== old!.address) || (body.placeId !== undefined && body.placeId !== p.placeId)) what.push("place");
      if (body.adultsOnly === true && !p.adultsOnly) what.push("age");
      if (timeChanged) {
        await tx`update public.plans set state_version = state_version + 1, updated_at = now() where id = ${p.id}`;
        await scheduleReminders(tx, p.id);
      }
      // Everyone coming hears, also those still waiting for the host; one notice each, and guests whose
      // plus-ones were trimmed hear that too.
      const audience = await partyAudience(tx, p.id, { hosts: false, waiting: true });
      const everyone = what.length ? audience : [];
      const trimmedOnly = audience.filter((u) => trimmedIds.has(u));
      await notifyAll(tx, everyone.filter((u) => !trimmedIds.has(u)), "party_updated", { planId: p.id, what });
      await notifyAll(tx, trimmedOnly, "party_updated", { planId: p.id, what: [...what, "plus_ones"] });
    });
    return deps.db.service(user.userId, (tx) => partyView(tx, params.planId, user.userId));
  }),

  cancelParty: handler("cancelParty", async ({ deps, user, params }) => {
    await deps.db.service(user.userId, async (tx) => {
      const p = await loadParty(tx, params.planId, { forUpdate: true });
      await requireHost(tx, p, user.userId);
      if (p.status === "cancelled") return;
      if (partyStatus(p) === "over") throw new ApiError(409, "plan_closed", "This party is over.");
      // Everyone who said going or maybe hears, also those still waiting for the host.
      const to = await partyAudience(tx, p.id, { hosts: false, waiting: true });
      // So does a guest who still believes they are in: their "Not this time" waits, and does not go out for a party that is off.
      const unaware = await letInAndNotToldNo(tx, p.id);
      await tx`update public.plans set status = 'cancelled', state_version = state_version + 1, updated_at = now() where id = ${p.id}`;
      await notifyAll(tx, to, "party_cancelled", { planId: p.id });
      await notifyAll(tx, unaware, "party_cancelled", { planId: p.id, noNotSent: true });
    });
    return deps.db.service(user.userId, (tx) => partyView(tx, params.planId, user.userId));
  }),

  rsvpParty: handler("rsvpParty", async ({ deps, user, params, body }) => {
    await deps.db.service(user.userId, async (tx) => {
      const p = await loadParty(tx, params.planId, { forUpdate: true });
      if (await isHost(tx, p.id, user.userId)) throw new ApiError(409, "conflict", "You're hosting this party.");
      const before = await loadRsvp(tx, p.id, user.userId, true);
      if (await blockedWithHost(tx, p, user.userId)) throw notFound("This link has expired.");
      // The first answer needs the link, while the link works (planIds are not secret enough).
      if (!before && (body.linkCode !== p.linkCode || !linkOn(p))) throw notFound("This link has expired.");
      if (before?.declined) throw forbidden("The host couldn't fit you in this time.");
      requireNotCancelled(p);
      if (!rsvpOpen(p)) throw new ApiError(409, "plan_closed", "Answers for this party have closed.");

      const coming = body.answer !== "cant";
      const plusOnes = coming ? body.plusOnes : 0;
      if (plusOnes > p.plusOnesAllowed)
        throw bad(p.plusOnesAllowed ? `You can bring up to ${p.plusOnesAllowed}.` : "This party has no plus-ones.");
      for (const q of Object.keys(body.answers)) if (!p.questions.includes(q)) throw bad("That question isn't on this invite.");
      // Nobody is asked their age. Someone who has said they are under 18 is not let in to an 18+ party.
      if (coming && (p.adultsOnly || (await isAdultTarget(tx, { placeId: p.placeId }))) && (await saidUnder18(tx, user.userId)))
        throw forbidden("This party is 18+, and you told us you're under 18.");
      // Somebody still waiting when the host stopped asking for approval answers as if for the first time.
      const accepted = before?.accepted || !approvalNeeded(p);
      // The places they have are theirs to keep or give up, also when the host has set the limit lower since.
      const held = before?.accepted && before.answer === "going" ? 1 + before.plusOnes : 0;
      if (accepted && body.answer === "going" && p.maxGuests !== null && 1 + plusOnes > held) {
        // Behind the party's lock, so two answers at once are counted one after the other.
        const left = p.maxGuests - (await goingExcept(tx, p.id, user.userId)) - held;
        if (1 + plusOnes - held > left)
          throw new ApiError(409, "plan_full", left > 0 ? `${onlyLeft(left, held > 0)}.` : "This party is full.");
      }
      await tx`insert into public.party_rsvps (plan_id, user_id, answer, accepted, answers, plus_ones, confirmed_18_plus_at)
               values (${p.id}, ${user.userId}, ${body.answer}, ${accepted}, ${tx.json(body.answers)}, ${plusOnes},
                       ${p.adultsOnly && coming && body.confirmed18Plus ? tx`now()` : null})
               on conflict (plan_id, user_id) do update set
                 answer = excluded.answer, accepted = excluded.accepted, answers = excluded.answers, plus_ones = excluded.plus_ones,
                 confirmed_18_plus_at = coalesce(public.party_rsvps.confirmed_18_plus_at, excluded.confirmed_18_plus_at),
                 updated_at = now()`;
      if (!before || before.answer !== body.answer || before.plusOnes !== plusOnes || before.accepted !== accepted) {
        const hosts = await tx<{ userId: string }[]>`select user_id from public.plan_members where plan_id = ${p.id} and role in ('organiser', 'cohost')
                                                         and not private.is_blocked_between(user_id, ${user.userId}::uuid)`;
        await notifyAll(tx, hosts.map((h) => h.userId), coming && !accepted ? "party_join_request" : "party_rsvp", { planId: p.id, userId: user.userId });
      }
    });
    return deps.db.service(user.userId, (tx) => partyView(tx, params.planId, user.userId));
  }),

  listPartyGuests: handler("listPartyGuests", async ({ deps, user, params }) =>
    deps.db.service(user.userId, async (tx) => {
      const p = await loadParty(tx, params.planId);
      await requireHost(tx, p, user.userId);
      return { guests: await guestRows(tx, p, user.userId), counts: await counts(tx, p.id, user.userId) };
    })),

  /**
   * The host lets a guest in, or says no. A decision can be turned round later, both ways, while the party is
   * still to come: a guest let in after a no sees the address, and one taken off the list no longer does.
   */
  decidePartyGuest: handler("decidePartyGuest", async ({ deps, user, params, body }) =>
    deps.db.service(user.userId, async (tx) => {
      const p = await loadParty(tx, params.planId, { forUpdate: true });
      await requireHost(tx, p, user.userId);
      requireNotCancelled(p);
      if (partyStatus(p) === "over") throw new ApiError(409, "plan_closed", "This party is over.");
      const r = await loadRsvp(tx, p.id, params.userId, true);
      const g = await guestRow(tx, p, user.userId, params.userId);
      if (!r) return g;
      const standing: GuestStanding = r.accepted ? "let_in" : r.declined ? "refused" : "waiting";
      if (standing === (body.accept ? "let_in" : "refused")) return g;
      // Decided from another phone since this page was drawn: that answer stands until somebody has seen it.
      if (body.was && body.was !== standing)
        throw new ApiError(409, "conflict", standing === "let_in" ? "They were already let in from another phone." : standing === "refused" ? "Not this time was already chosen on another phone." : "They answered again. Have another look.");
      const wasLetIn = r.accepted;
      if (body.accept) {
        if (r.answer === "cant") throw new ApiError(409, "conflict", "They can't come any more, so there is nobody to let in.");
        // Fewer plus-ones may be allowed than when they answered.
        const plusOnes = Math.min(r.plusOnes, p.plusOnesAllowed);
        if (r.answer === "going" && p.maxGuests !== null) {
          const left = p.maxGuests - (await goingExcept(tx, p.id, r.userId));
          if (1 + plusOnes > left)
            throw new ApiError(409, "plan_full", left > 0 ? `${onlyLeft(left)}, and they need ${1 + plusOnes}.` : "The party is full.");
        }
        await tx`update public.party_rsvps set accepted = true, declined = false, plus_ones = ${plusOnes}, updated_at = now() where plan_id = ${p.id} and user_id = ${r.userId}`;
        await dropOldDecision(tx, p.id, r.userId);
        await notifyAll(tx, [r.userId], "party_accepted", { planId: p.id });
        if (plusOnes < r.plusOnes || (r.declined && (await fewerNotTold(tx, p.id, r.userId))))
          await notifyAll(tx, [r.userId], "party_updated", { planId: p.id, what: ["plus_ones"] });
      } else {
        await tx`update public.party_rsvps set accepted = false, declined = true, updated_at = now() where plan_id = ${p.id} and user_id = ${r.userId}`;
        await dropOldDecision(tx, p.id, r.userId);
        // Somebody who already said they can't come has nothing to be told. `wasLetIn`: they may still plan to come,
        // so the line stays in their Activity whatever they turned off.
        if (r.answer !== "cant") await notifyAll(tx, [r.userId], "party_declined", { planId: p.id, ...(wasLetIn ? { wasLetIn } : {}) });
      }
      return guestRow(tx, p, user.userId, r.userId);
    })),

  listPartyMessages: handler("listPartyMessages", async ({ deps, user, params }) =>
    deps.db.service(user.userId, async (tx) => {
      const p = await loadParty(tx, params.planId);
      const host = await isHost(tx, p.id, user.userId);
      // Accepted guests who are coming; after a call-off too, so they can read why.
      if (!host && (!seesDetails(await loadRsvp(tx, p.id, user.userId)) || (await blockedWithHost(tx, p, user.userId))))
        throw notFound("No such party.");
      const rows = await tx<{ id: string; body: string; createdAt: Date }[]>`
        select id, body, created_at from public.plan_messages
         where plan_id = ${p.id} and kind = 'party_update'
           and (author_id is null or author_id = ${user.userId} or not private.is_blocked_between(author_id, ${user.userId}::uuid)) order by created_at desc, id desc limit 50`;
      return { messages: rows.map((m) => ({ id: m.id, body: m.body, createdAt: isoReq(m.createdAt) })) };
    })),

  postPartyMessage: handler("postPartyMessage", async ({ deps, user, params, body }) => {
    // Only the host's own messages count toward the party's daily limit.
    await deps.db.service(user.userId, async (tx) => requireHost(tx, await loadParty(tx, params.planId), user.userId));
    await deps.limiter.hit(PARTY_MESSAGE_LIMIT, `party:${params.planId}`);
    return deps.db.service(user.userId, async (tx) => {
      const p = await loadParty(tx, params.planId, { forUpdate: true });
      await requireHost(tx, p, user.userId);
      requireNotCancelled(p);
      const [m] = await tx<{ id: string; createdAt: Date }[]>`
        insert into public.plan_messages (plan_id, author_id, author_kind, kind, body)
        values (${p.id}, ${user.userId}, 'user', 'party_update', ${body.body}) returning id, created_at`;
      await notifyAll(tx, await partyAudience(tx, p.id, { hosts: false, from: user.userId }), "party_message", { planId: p.id, messageId: m!.id });
      return { id: m!.id, body: body.body, createdAt: isoReq(m!.createdAt) };
    });
  }),

  reportParty: handler("reportParty", async ({ deps, user, params, body }) => {
    await deps.limiter.hit(PARTY_REPORT_LIMIT, `user:${user.userId}`);
    return deps.db.service(user.userId, async (tx) => {
      const p = await loadParty(tx, params.planId);
      const known = (await isHost(tx, p.id, user.userId)) || !!(await loadRsvp(tx, p.id, user.userId));
      if (!known && body.linkCode !== p.linkCode) throw notFound("No such party.");
      // One report at a time from this person on this party, so two sent at once are one report.
      await tx`select pg_advisory_xact_lock(hashtextextended(${`party_report|${user.userId}|${p.id}`}, 0))`;
      const category = REPORT_CATEGORY[body.reason];
      const reason = body.details ? `${body.reason}: ${body.details}` : body.reason;
      const { dueBy, firstLookBy } = await dueTimes(tx, category);
      // Locked: staff can't decide it while words are added; one decided first is no longer found.
      const [open] = await tx<{ id: string; reason: string; note: string | null; category: string | null }[]>`
        select id, reason, note, category from public.reports where reporter_id = ${user.userId} and target_table = 'party_details'
           and target_id = ${p.id} and status in ('open', 'reviewing') for update`;
      if (open) {
        const up = URGENT.has(category) && !URGENT.has(open.category ?? "other");
        const added = up ? open.reason : reason;
        // Said before only as a whole message: a word inside earlier words is not this report.
        const known = !up && (added === open.reason || hasLines(open.note, `Also: ${added}`));
        const note = known ? open.note : joinNotes(open.note, `Also: ${added}`, { moveUp: up, harm: category === "harm" });
        // Due times only get earlier, and new words about harm get their first look within the hour.
        if (up) {
          await tx`update public.reports set reason = ${reason}, category = ${category}, note = ${note},
                           due_by = least(due_by, ${dueBy}::timestamptz), first_look_by = least(first_look_by, ${firstLookBy}::timestamptz)
                    where id = ${open.id}`;
        } else if (note !== open.note) {
          await tx`update public.reports set note = ${note}, first_look_by = least(first_look_by, ${firstLookBy}::timestamptz) where id = ${open.id}`;
        }
        return { reportId: open.id };
      }
      const [r] = await tx<{ id: string }[]>`
        insert into public.reports (reporter_id, target_table, target_id, reason, category, source, due_by, first_look_by)
        values (${user.userId}, 'party_details', ${p.id}, ${reason}, ${category}, 'user', ${dueBy}, ${firstLookBy}) returning id`;
      return { reportId: r!.id };
    });
  }),
};

