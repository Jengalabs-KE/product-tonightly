/**
 * Loading a party and building what each person may see (docs/product/09, plan/01 6.2).
 *
 * - Anyone with the link: the preview. Never the address, the venue or anyone's name but the host's.
 * - The host (and co-hosts, V1): everything, through `listPartyGuests` for the guest list.
 * - A guest: their own answer; the address, the venue and the host's messages only while the host
 *   has accepted them and they are going or maybe; first names of who is going only if the host
 *   shows the guest list.
 * The address is decided in the database too (`private.party_address_for`).
 */
import type { PartyPreview, PartyView, RsvpAnswer } from "@tonightly/contracts";
import { iso, isoReq, type Tx } from "../../lib/db";
import { notFound } from "../../lib/errors";

export interface PartyRow {
  id: string;
  title: string | null;
  status: string;
  linkCode: string;
  settings: Record<string, unknown>;
  stateVersion: number;
  planDate: string;
  wStart: Date;
  wEnd: Date;
  cityId: string | null;
  timeZone: string;
  areaId: string | null;
  areaName: string | null;
  organiserId: string | null;
  hostFirstName: string | null;
  type: string;
  cover: string | null;
  plusOnesAllowed: number;
  maxGuests: number | null;
  rsvpDeadline: Date | null;
  questions: string[];
  adultsOnly: boolean;
  showGuestList: boolean;
  placeId: string | null;
  placeName: string | null;
  placeAreaName: string | null;
  goingCount: number;
  now: Date;
}

export interface RsvpRow {
  userId: string;
  answer: RsvpAnswer;
  accepted: boolean;
  declined: boolean;
  answers: Record<string, string>;
  plusOnes: number;
  confirmed18PlusAt: Date | null;
  updatedAt: Date;
}

/**
 * A guest whose account is there, for a query with `public.users u`. One that waits to be deleted still is: the
 * person can keep it until its day, so their places stay taken and their row stays on the list, for everybody alike.
 * If their places went before that day, others could take them, and there would be too few when the person came back.
 */
export const stillHere = (tx: Tx) => tx`(u.deleted_at is null or u.deleted_at > now())`;

/** One party (a Plan of kind party), or 404. `forUpdate` locks the Plan row for a write. */
export async function loadParty(tx: Tx, planId: string, opts: { forUpdate?: boolean } = {}): Promise<PartyRow> {
  if (opts.forUpdate) await tx`select 1 from public.plans where id = ${planId} and kind = 'party' for update`;
  const [p] = await tx<PartyRow[]>`
    select p.id, p.title, p.status, p.link_code, p.settings, p.state_version, to_char(p.plan_date, 'YYYY-MM-DD') as plan_date,
           lower(p.proposed_window) as w_start, upper(p.proposed_window) as w_end, p.city_id,
           coalesce(c.time_zone, 'Africa/Nairobi') as time_zone, p.area_id, coalesce(a.name, pa.name) as area_name,
           p.organiser_id, u.first_name as host_first_name,
           coalesce(d.type, 'other') as type, d.cover, d.plus_ones_allowed, d.max_guests, d.rsvp_deadline, d.questions,
           d.adults_only, d.show_guest_list, d.place_id, pl.name as place_name, pa.name as place_area_name,
           (select coalesce(sum(1 + r.plus_ones), 0)::int from public.party_rsvps r
             where r.plan_id = p.id and r.answer = 'going' and r.accepted and not r.declined
               and exists (select 1 from public.users u where u.id = r.user_id and ${stillHere(tx)})
               and not private.is_blocked_between(p.organiser_id, r.user_id)) as going_count,
           now() as now
      from public.plans p
      join public.party_details d on d.plan_id = p.id
      left join public.cities c on c.id = p.city_id
      left join public.areas a on a.id = p.area_id
      left join public.users u on u.id = p.organiser_id
      left join public.places pl on pl.id = d.place_id
      left join public.areas pa on pa.id = pl.area_id
     where p.id = ${planId} and p.kind = 'party'`;
  if (!p) throw notFound("No such party.");
  return p;
}

export async function partyIdByLink(tx: Tx, linkCode: string): Promise<string | null> {
  const [p] = await tx<{ id: string }[]>`select id from public.plans where link_code = ${linkCode} and kind = 'party'`;
  return p?.id ?? null;
}

export async function loadRsvp(tx: Tx, planId: string, userId: string, forUpdate = false): Promise<RsvpRow | null> {
  const [r] = forUpdate
    ? await tx<RsvpRow[]>`select user_id, answer, accepted, declined, answers, plus_ones, confirmed_18_plus_at, updated_at
                            from public.party_rsvps where plan_id = ${planId} and user_id = ${userId} for update`
    : await tx<RsvpRow[]>`select user_id, answer, accepted, declined, answers, plus_ones, confirmed_18_plus_at, updated_at
                            from public.party_rsvps where plan_id = ${planId} and user_id = ${userId}`;
  return r ?? null;
}

/** The host and co-hosts (co-hosts are V1; the role already exists in plan_members). */
export async function isHost(tx: Tx, planId: string, userId: string): Promise<boolean> {
  const [m] = await tx`select 1 from public.plan_members where plan_id = ${planId} and user_id = ${userId}
                        and role in ('organiser', 'cohost')`;
  return !!m;
}

export async function blockedWithHost(tx: Tx, p: PartyRow, userId: string): Promise<boolean> {
  if (!p.organiserId || p.organiserId === userId) return false;
  const [b] = await tx<{ blocked: boolean }[]>`select private.is_blocked_between(${p.organiserId}::uuid, ${userId}::uuid) as blocked`;
  return b?.blocked === true;
}

export const linkOn = (p: PartyRow) => p.settings.anyone_with_link !== false;
export const approvalNeeded = (p: PartyRow) => p.settings.approval_needed === true;

export function partyStatus(p: PartyRow): "open" | "over" | "cancelled" {
  if (p.status === "cancelled") return "cancelled";
  if (p.status === "happened" || p.wEnd.getTime() <= p.now.getTime()) return "over";
  return "open";
}

/** Answers can be given or changed until the RSVP deadline, and never after the start. */
export function rsvpOpen(p: PartyRow): boolean {
  if (partyStatus(p) !== "open") return false;
  const now = p.now.getTime();
  if (now >= p.wStart.getTime()) return false;
  return !(p.rsvpDeadline && now >= p.rsvpDeadline.getTime());
}

export const isFull = (p: PartyRow) => p.maxGuests !== null && p.goingCount >= p.maxGuests;

/** A guest the host let in who is coming: they see the address, the venue and the host's messages. */
export const seesDetails = (r: RsvpRow | null) => !!r && r.accepted && !r.declined && r.answer !== "cant";

export function preview(p: PartyRow): PartyPreview {
  const open = rsvpOpen(p);
  return {
    planId: p.id,
    title: p.title ?? "A party",
    type: p.type as PartyPreview["type"],
    hostFirstName: p.hostFirstName,
    planDate: p.planDate,
    window: { start: isoReq(p.wStart), end: isoReq(p.wEnd) },
    areaName: p.areaName,
    cover: p.cover as PartyPreview["cover"],
    adultsOnly: p.adultsOnly,
    plusOnesAllowed: p.plusOnesAllowed,
    rsvpDeadline: iso(p.rsvpDeadline),
    questions: p.questions,
    approvalNeeded: approvalNeeded(p),
    joinable: open && linkOn(p) && !isFull(p),
    rsvpOpen: open,
    goingCount: p.goingCount,
    status: partyStatus(p),
  };
}

/** The host's numbers, for the people `guestRows` lists: nobody across a block with the host or with `viewerId`, no account that is gone. */
export async function counts(tx: Tx, planId: string, viewerId: string) {
  const [c] = await tx<{ going: number; maybe: number; cant: number; waiting: number; plusOnes: number }[]>`
    select count(*) filter (where r.answer = 'going' and r.accepted)::int as going,
           count(*) filter (where r.answer = 'maybe' and r.accepted)::int as maybe,
           count(*) filter (where r.answer = 'cant')::int as cant,
           count(*) filter (where r.answer <> 'cant' and not r.accepted)::int as waiting,
           coalesce(sum(r.plus_ones) filter (where r.answer = 'going' and r.accepted), 0)::int as plus_ones
      from public.party_rsvps r join public.plans p on p.id = r.plan_id join public.users u on u.id = r.user_id
     where r.plan_id = ${planId} and not r.declined and ${stillHere(tx)}
       and not private.is_blocked_between(p.organiser_id, r.user_id) and not private.is_blocked_between(${viewerId}::uuid, r.user_id)`;
  return c!;
}

/** Builds the view for one caller. Throws 404 if the caller may not see this party at all. */
export async function partyView(tx: Tx, planId: string, userId: string, opts: { linkCode?: string } = {}): Promise<PartyView> {
  const p = await loadParty(tx, planId);
  const host = await isHost(tx, planId, userId);
  const rsvp = host ? null : await loadRsvp(tx, planId, userId);
  // Someone the host has blocked (or who blocked the host) sees nothing, answered or not.
  if (!host && (await blockedWithHost(tx, p, userId))) throw notFound("This link has expired.");
  if (!host && !rsvp) {
    // Not answered yet: only with the link, while the link works.
    const ok = opts.linkCode !== undefined && opts.linkCode === p.linkCode && linkOn(p) && partyStatus(p) === "open";
    if (!ok) throw notFound("This link has expired.");
  }
  const details = host || (seesDetails(rsvp) && p.status !== "cancelled");
  const [addr] = await tx<{ address: string | null }[]>`select private.party_address_for(${planId}::uuid, ${userId}::uuid) as address`;
  let whoIsGoing: string[] | null = null;
  if (p.showGuestList && details) {
    const rows = await tx<{ firstName: string | null }[]>`
      select u.first_name from public.party_rsvps r join public.users u on u.id = r.user_id
       where r.plan_id = ${planId} and r.answer = 'going' and r.accepted and not r.declined and ${stillHere(tx)}
         and not private.is_blocked_between(${userId}::uuid, r.user_id)
         and not private.is_blocked_between(${p.organiserId}::uuid, r.user_id)
       order by r.created_at`;
    whoIsGoing = rows.map((r) => r.firstName ?? "A guest");
  }
  return {
    party: preview(p),
    role: host ? "host" : "guest",
    rsvp: rsvp
      ? { answer: rsvp.answer, accepted: rsvp.accepted, declined: rsvp.declined, answers: rsvp.answers, plusOnes: rsvp.plusOnes, updatedAt: isoReq(rsvp.updatedAt) }
      : null,
    address: addr?.address ?? null,
    venue: details && p.placeId && p.placeName ? { placeId: p.placeId, name: p.placeName, areaName: p.placeAreaName } : null,
    whoIsGoing,
    host: host
      ? { linkCode: p.linkCode, linkOn: linkOn(p), maxGuests: p.maxGuests, showGuestList: p.showGuestList, counts: await counts(tx, planId, userId) }
      : null,
  };
}
