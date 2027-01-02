/**
 * pbp62: a plan made from an Ask keeps everything. "Start a plan with these 3" sends the request the
 * Ask answered (date, window, area, budget a head, head count) and the cards it showed. The plan
 * keeps the request, and the cards become its first pitches.
 *
 * Three rules live here:
 *  - A card that is over cannot be pitched: an event that has ended or was cancelled, a place that
 *    has closed, anything no longer listed. The whole plan is refused, naming the card, so nobody
 *    votes on something that is gone.
 *  - The trust label and the sources of a card are read from our own data when the plan is made. The
 *    caller sends only the id. A label or a link sent by the phone is never trusted.
 *  - The request is kept on the plan (`settings.request`), as the plan was made. A later pbp65 re-plan
 *    reads it back. Nothing here sends a message or contacts a venue.
 *
 * The rules for what a card's label and sources are mirror the Ask's own catalog (ask/catalog.ts), so
 * the plan shows the same label and the same link the card showed.
 */
import { PlanRequest, type PlanRequestInput } from "@tonightly/contracts";
import type { Tx } from "../../lib/db";
import { ApiError, bad } from "../../lib/errors";
import { NON_PUBLIC_SOURCE } from "../places/public-sources";

export type CardInput = PlanRequestInput["cards"][number];
type Trust = "verified" | "found" | "unconfirmed";
type Source = { label: string; url: string; seenAt: string };

/** An event with no end time runs this long (the Ask's catalog uses the same 3 hours). */
export const EVENT_DEFAULT_LENGTH_MS = 3 * 3600_000;
/** A place checked within this long ago is labelled Verified (the catalog's rule). */
const VERIFIED_FOR_MS = 180 * 86_400_000;

const SOURCE_LABELS: Record<string, string> = {
  overture: "Overture Maps",
  osm: "OpenStreetMap",
  fsq: "Foursquare",
  venue: "Venue",
  partner: "Partner",
  user: "Plansy members",
  staff: "Checked by Plansy",
  vendor: "Data partner",
};

/** What the plan needs to know about a place card. */
export interface PlaceFacts {
  kind: "place";
  id: string;
  name: string;
  /** `listing_status = 'live'`. */
  listed: boolean;
  /** `places.status`: open, closed_temporarily, closed_permanently, opening_soon, unverified. */
  status: string;
  /** Only an address that may be shown (private.place_website_shown). */
  website: string | null;
  isClaimed: boolean;
  lastVerified: Date | null;
  checkedAt: Date;
  /** `place_sources.source` values: overture, osm, venue, partner, ... */
  sources: string[];
}

/** What the plan needs to know about an event card. */
export interface EventFacts {
  kind: "event";
  id: string;
  name: string;
  listed: boolean;
  /** `events.status`: scheduled, sold_out, cancelled, postponed, moved, expected. */
  status: string;
  startsAt: Date;
  endsAt: Date | null;
  /** Only a link that may be shown (private.event_ticket_shown). */
  ticketUrl: string | null;
  /** `events.label`: verified, found, unconfirmed. */
  label: string;
  checkedAt: Date;
}

/** What the plan needs to know about a thing to do. */
export interface ActivityFacts {
  kind: "activity";
  id: string;
  name: string;
  /** Live, with a readable source, and its venue (if it has one) live. */
  listed: boolean;
  bookingUrl: string | null;
  checkedAt: Date;
}

export type CardFacts = PlaceFacts | EventFacts | ActivityFacts;

/**
 * Why a card cannot be pitched, in plain words, or null when it can. "Ended" covers an event that is
 * over, an event that was cancelled, a place that has closed, and anything no longer listed.
 */
export function whyNotPitchable(card: CardFacts, nowMs: number): string | null {
  if (!card.listed) return `${card.name} isn't listed any more.`;
  if (card.kind === "activity") return null;
  if (card.kind === "place") {
    if (card.status === "closed_permanently") return `${card.name} has closed.`;
    if (card.status === "closed_temporarily") return `${card.name} is closed for now.`;
    return null;
  }
  if (card.status === "cancelled") return `${card.name} was cancelled.`;
  const end = card.endsAt ? card.endsAt.getTime() : card.startsAt.getTime() + EVENT_DEFAULT_LENGTH_MS;
  if (end <= nowMs) return `${card.name} has ended.`;
  return null;
}

/** Verified when the venue claimed the place or we checked it within 180 days; otherwise Found. An event keeps its own label. */
export function trustOf(card: CardFacts, nowMs: number): Trust {
  if (card.kind === "event") return card.label === "verified" || card.label === "found" ? card.label : "unconfirmed";
  // A thing to do has a source but no venue claim or check of ours that would make it Verified.
  if (card.kind === "activity") return "found";
  const fresh = card.lastVerified !== null && nowMs - card.lastVerified.getTime() < VERIFIED_FOR_MS;
  return card.isClaimed || fresh ? "verified" : "found";
}

/** The credit link of a card: the venue's or the ticket page when it has an https one, else our own listing page. */
export function sourcesOf(card: CardFacts): Source[] {
  const seenAt = card.checkedAt.toISOString();
  if (card.kind === "activity") {
    const booking = card.bookingUrl && /^https:\/\//.test(card.bookingUrl) ? card.bookingUrl : null;
    return [{ label: booking ? "Booking page" : "Plansy listing", url: booking ?? `/activities/${card.id}`, seenAt }];
  }
  if (card.kind === "event") {
    const ticket = card.ticketUrl && /^https:\/\//.test(card.ticketUrl) ? card.ticketUrl : null;
    return [{ label: ticket ? "Ticket page" : "Plansy listing", url: ticket ?? `/events/${card.id}`, seenAt }];
  }
  const site = card.website && /^https?:\/\//.test(card.website) ? card.website : null;
  const label = card.sources.map((s) => SOURCE_LABELS[s] ?? "Listing")[0] ?? "Plansy listing";
  return [{ label, url: site ?? `/places/${card.id}`, seenAt }];
}

/** The target id of a card (its place, its event or its thing to do). */
export const targetOf = (c: CardInput): string => (c.placeId ?? c.eventId ?? c.activityId)!;

/** What `createPlan` flattens a request into: the fields the plan row and the pitch loop already read. */
export function flattenRequest<B extends { request?: PlanRequestInput }>(body: B): Omit<B, "request"> & {
  planDate: string;
  proposedWindow: { start: string; end: string };
  areaId?: string;
  headCount?: number;
  options: string[];
} {
  const { request, ...rest } = body;
  if (!request) throw bad("Send a request.");
  const targets = request.cards.map(targetOf);
  if (new Set(targets).size !== targets.length) throw bad("The same card is in the list twice.", [{ path: "request.cards", message: "duplicate card" }]);
  return {
    ...rest,
    planDate: request.planDate,
    proposedWindow: request.window,
    ...(request.areaId ? { areaId: request.areaId } : {}),
    ...(request.headCount !== undefined ? { headCount: request.headCount } : {}),
    options: targets,
  };
}

const kindOf = (c: CardInput): CardFacts["kind"] => (c.placeId ? "place" : c.eventId ? "event" : "activity");

/**
 * Things to do from our own data. `listed` is private.activity_is_listed, the one rule for planning and
 * showing them: the service connection (and staff under row-level security) can also read hidden rows.
 */
export async function readActivities(tx: Tx, ids: string[]): Promise<ActivityFacts[]> {
  if (ids.length === 0) return [];
  const rows = await tx<Omit<ActivityFacts, "kind">[]>`
    select a.id, a.title as name,
           private.activity_is_listed(a.id) as listed,
           a.booking_url, coalesce(a.last_checked, a.updated_at) as checked_at
      from public.activities a where a.id = any(${ids}::uuid[])`;
  return rows.map((a) => ({ ...a, kind: "activity" as const }));
}

/** The words kept for a thing to do. Its title is never saved on the plan: it is read each time, so a hidden one is not shown. */
const KEPT_ACTIVITY_NAME = "A thing to do";

/**
 * Reads each card from our own data and refuses the plan when one is over, gone or unknown. Returns
 * the facts in the order of the request. Everything is read in one query per kind.
 */
export async function loadCards(tx: Tx, cards: CardInput[], nowMs: number, single = false): Promise<CardFacts[]> {
  const placeIds = cards.flatMap((c) => (c.placeId ? [c.placeId] : []));
  const eventIds = cards.flatMap((c) => (c.eventId ? [c.eventId] : []));
  const activityIds = cards.flatMap((c) => (c.activityId ? [c.activityId] : []));
  const activities = await readActivities(tx, activityIds);
  const places = placeIds.length
    ? await tx<Omit<PlaceFacts, "kind">[]>`
        select p.id, p.name, (p.listing_status = 'live') as listed, p.status, private.place_website_shown(p.id) as website, p.is_claimed, p.last_verified,
               coalesce(p.last_verified, p.last_seen) as checked_at,
               coalesce((select array_agg(distinct s.source) from public.place_sources s where s.place_id = p.id and s.source <> ${NON_PUBLIC_SOURCE}), '{}') as sources
          from public.places p where p.id = any(${placeIds}::uuid[])`
    : [];
  const events = eventIds.length
    ? await tx<Omit<EventFacts, "kind">[]>`
        select e.id, e.title as name,
               (e.listing_status = 'live' and (e.place_id is null or exists (select 1 from public.places v where v.id = e.place_id and v.listing_status = 'live'))) as listed,
               e.status, e.starts_at, e.ends_at, private.event_ticket_shown(e.id) as ticket_url, e.label, coalesce(e.last_checked, e.last_seen) as checked_at
          from public.events e where e.id = any(${eventIds}::uuid[])`
    : [];
  const byId = new Map<string, CardFacts>([
    ...places.map((p) => [p.id, { ...p, kind: "place" as const }] as const),
    ...events.map((e) => [e.id, { ...e, kind: "event" as const }] as const),
    ...activities.map((a) => [a.id, a] as const),
  ]);
  return cards.map((c, i) => {
    const facts = byId.get(targetOf(c));
    // The id must be of the kind it was sent as (a place id sent as an event is not found).
    if (!facts || facts.kind !== kindOf(c)) {
      const message = c.activityId ? "That thing to do isn't here." : "One of those places or events isn't here.";
      throw new ApiError(404, "not_found", message, undefined, [{ path: `request.cards.${i}`, message: "not found" }]);
    }
    // A listing that is hidden, taken down or never published is not named: its words must not be shown.
    const why = facts.listed ? whyNotPitchable(facts, nowMs) : c.activityId ? "That thing to do isn't listed." : "That place or event isn't listed.";
    // Adding one item to an existing plan: no card list to leave it out of, so the reason stands alone.
    if (why) throw new ApiError(409, "conflict", single ? why : `${why} Leave it out and try again.`, undefined, [{ path: single ? `${kindOf(c)}Id` : `request.cards.${i}`, message: why }]);
    return facts;
  });
}

/** One card as the plan keeps it: label and sources from our data. A kept card never carries a reason line (a personal line must not reach a shared plan). */
export function keptCard(input: CardInput, facts: CardFacts, pitchId: string, nowMs: number): PlanRequest["cards"][number] {
  return {
    placeId: input.placeId ?? null,
    eventId: input.eventId ?? null,
    ...(input.activityId ? { activityId: input.activityId } : {}),
    pitchId,
    name: input.activityId ? KEPT_ACTIVITY_NAME : facts.name,
    trust: trustOf(facts, nowMs),
    sources: input.activityId ? [] : sourcesOf(facts),
    reason: null,
    checkedAt: facts.checkedAt.toISOString(),
  };
}

/** The request as the plan keeps it. */
export function keptRequest(request: PlanRequestInput, cards: PlanRequest["cards"]): PlanRequest {
  return {
    planDate: request.planDate,
    window: request.window,
    areaId: request.areaId ?? null,
    budgetPerHeadMinor: request.budgetPerHeadMinor ?? null,
    currency: request.budgetPerHeadMinor !== undefined ? (request.currency ?? null) : null,
    headCount: request.headCount ?? null,
    cards,
  };
}

/** Writes the kept request into the plan's settings (the plan's other settings stay as they are). */
export async function saveRequest(tx: Tx, planId: string, kept: PlanRequest): Promise<void> {
  await tx`update public.plans set settings = settings || ${tx.json({ request: kept } as never)}, updated_at = now() where id = ${planId}`;
}

/** The request out of a plan's database settings, or null on a plan that was not made from an Ask. */
export function requestOut(settings: Record<string, unknown>): PlanRequest | null {
  const parsed = PlanRequest.safeParse(settings.request);
  // Older saved plans may still hold a free-text line: a shared plan never shows it.
  return parsed.success ? { ...parsed.data, cards: parsed.data.cards.map((c) => ({ ...c, reason: null })) } : null;
}

/** A link that leaves the app. */
const outside = (s: Source): boolean => !s.url.startsWith("/");

/**
 * The request as it is shown now: each thing to do takes its title and link from the listing as it is
 * today. One that is hidden or taken down is left out of the cards. A place keeps the words the plan was made
 * with, but its link is looked at again: an address we may not show (any more) gives way to our own page. The same
 * for an event's ticket link. This is the one rule for a saved request, on the plan's page and in a data download.
 */
export async function shownRequest(tx: Tx, settings: Record<string, unknown>): Promise<PlanRequest | null> {
  const kept = requestOut(settings);
  if (!kept) return null;
  const live = new Map(
    (await readActivities(tx, kept.cards.flatMap((c) => (c.activityId ? [c.activityId] : []))))
      .filter((a) => a.listed)
      .map((a) => [a.id, a] as const),
  );
  const linked = kept.cards.flatMap((c) => (c.placeId && c.sources.some(outside) ? [c.placeId] : []));
  const sites = new Map(
    linked.length
      ? (await tx<{ id: string; website: string | null }[]>`
          select x.id, private.place_website_shown(x.id) as website from unnest(${linked}::uuid[]) as x(id)`).map((r) => [r.id, r.website] as const)
      : [],
  );
  const tickets = kept.cards.flatMap((c) => (c.eventId ? c.sources.filter(outside).map((s) => ({ id: c.eventId, url: s.url })) : []));
  const pair = (id: string, url: string) => `${id} ${url}`;
  const fine = new Set(
    tickets.length
      ? (await tx<{ id: string; url: string }[]>`
          select x.id, x.url from jsonb_to_recordset(${tx.json(tickets as never)}::jsonb) as x(id uuid, url text)
           where private.event_link_may_show(x.id, x.url)`).map((r) => pair(r.id, r.url))
      : [],
  );
  return {
    ...kept,
    cards: kept.cards.flatMap((c) => {
      if (c.placeId) {
        const placeId = c.placeId;
        const site = sites.get(placeId) ?? null;
        return [{ ...c, sources: c.sources.map((s) => (outside(s) && s.url !== site ? { ...s, url: `/places/${placeId}` } : s)) }];
      }
      if (c.eventId) {
        const eventId = c.eventId;
        return [{ ...c, sources: c.sources.map((s) => (outside(s) && !fine.has(pair(eventId, s.url)) ? { ...s, label: "Plansy listing", url: `/events/${eventId}` } : s)) }];
      }
      if (!c.activityId) return [c];
      const a = live.get(c.activityId);
      return a ? [{ ...c, name: a.name, sources: sourcesOf(a) }] : [];
    }),
  };
}
