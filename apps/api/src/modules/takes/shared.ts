import { isIPv6 } from "node:net";
import type { Deps } from "../../deps";
import { hmac } from "../../lib/crypto";
import type { Tx } from "../../lib/db";
import { ApiError, forbidden, notFound } from "../../lib/errors";
import { ipKey } from "../../lib/limits";
// services/trust is B30's pure rules package. Imported by path until apps/api lists
// "@tonightly/trust" as a dependency (one line for B09, README "Hand-over").
import {
  CATEGORY_OF,
  DUE_HOURS,
  FIRST_LOOK_HOURS,
  TAKE_RULES,
  type ModerationCategory,
  type ReportReason,
  type SystemReason,
} from "../../../../../services/trust/src";

export type TargetTable = "takes" | "take_comments" | "venue_replies" | "users";

/** What a Take is about: a place, or an event (with its venue when it has one). */
export interface TargetInfo {
  kind: "place" | "event";
  id: string;
  /** The venue: the place itself, or the event's place. */
  venueId: string | null;
  category: string;
  subcategory: string | null;
  cityId: string | null;
  timeZone: string;
  live: boolean;
  startsAt: Date | null;
  lat: number | null;
  lng: number | null;
  hours: unknown;
}

export async function loadTarget(tx: Tx, t: { placeId?: string | null; eventId?: string | null }): Promise<TargetInfo> {
  if (t.placeId) {
    const [p] = await tx<TargetInfo[]>`
      select 'place' as kind, p.id, p.id as venue_id, p.category, p.subcategory, p.city_id,
             coalesce(c.time_zone, 'Africa/Nairobi') as time_zone, private.place_is_live(p.id) as live, null::timestamptz as starts_at,
             extensions.st_y(p.location::extensions.geometry) as lat, extensions.st_x(p.location::extensions.geometry) as lng, p.hours
        from public.places p left join public.cities c on c.id = p.city_id where p.id = ${t.placeId}`;
    if (!p) throw notFound("That place isn't listed.");
    return p;
  }
  const [e] = await tx<TargetInfo[]>`
    select 'event' as kind, e.id, e.place_id as venue_id, e.category, nullif(array_to_string(e.subcategories, ' '), '') as subcategory,
           e.city_id, e.time_zone, private.event_is_live(e.id) as live, e.starts_at,
           extensions.st_y(p.location::extensions.geometry) as lat, extensions.st_x(p.location::extensions.geometry) as lng, p.hours
      from public.events e left join public.places p on p.id = e.place_id where e.id = ${t.eventId!}`;
  if (!e) throw notFound("That event isn't listed.");
  return e;
}

/** A setting from app_config (city, then country, then global), or null. */
export async function configValue<T = unknown>(tx: Tx, key: string, cityId: string | null = null): Promise<T | null> {
  const [r] = await tx<{ v: T | null }[]>`select private.config_value(${key}, ${cityId}::uuid) as v`;
  return r?.v ?? null;
}

/**
 * Owners and staff cannot review their own venue or close competitors within 1 km (docs/product/06,
 * Conflicts of interest). Staff means a `venue_staff` row, the person who claimed the place, or a
 * verified claim. A competitor is a place in the same top-level category.
 */
export async function venueConflict(tx: Tx, userId: string, target: TargetInfo): Promise<"own" | "competitor" | null> {
  if (!target.venueId) return null;
  const [r] = await tx<{ own: boolean; competitor: boolean }[]>`
    with mine as (
      select place_id from public.venue_staff where user_id = ${userId}
      union select id from public.places where claimed_by = ${userId}
      union select place_id from public.venue_claims where user_id = ${userId} and status = 'verified'
    )
    select exists (select 1 from mine where place_id = ${target.venueId}) as own,
           exists (select 1 from mine m join public.places p on p.id = m.place_id, public.places v
                    where v.id = ${target.venueId} and p.id <> v.id and p.category = v.category
                      and extensions.st_dwithin(p.location, v.location, ${TAKE_RULES.competitorRadiusM})) as competitor`;
  return r?.own ? "own" : r?.competitor ? "competitor" : null;
}

export function conflictError(kind: "own" | "competitor"): ApiError {
  return kind === "own"
    ? forbidden("Owners and staff can't review their own venue.")
    : forbidden("Owners and staff can't review a competing venue within 1 km of their own.");
}

/** Keyed hashes of the device and the network, for the fake-review checks. Never the raw values. */
export function signalHashes(deps: Deps, deviceId: string | null, ip: string): { device: string | null; network: string | null } {
  const device = deviceId ? hmac(deps.config.hashKey, `take-device:${deviceId}`).slice(0, 32) : null;
  let net: string | null = null;
  if (ip && ip !== "unknown") {
    const v4 = /^(?:::ffff:)?(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.\d{1,3}$/i.exec(ip);
    net = v4 ? `${v4[1]}.${v4[2]}.${v4[3]}.0/24` : isIPv6(ip) ? ipKey(ip, 48) : null;
  }
  return { device, network: net ? hmac(deps.config.hashKey, `take-network:${net}`).slice(0, 32) : null };
}

export function categoryOf(reason: ReportReason | SystemReason): ModerationCategory {
  return CATEGORY_OF[reason];
}

/** Due times for a new report, from the live settings or the product doc's table. */
export async function dueTimes(tx: Tx, category: ModerationCategory, from = new Date()): Promise<{ dueBy: Date; firstLookBy: Date | null }> {
  const cfg = (await configValue<Record<string, number>>(tx, "moderation.due_hours")) ?? {};
  const hours = typeof cfg[category] === "number" ? cfg[category]! : DUE_HOURS[category];
  const first = FIRST_LOOK_HOURS[category];
  return {
    dueBy: new Date(from.getTime() + hours * 3_600_000),
    firstLookBy: first ? new Date(from.getTime() + first * 3_600_000) : null,
  };
}

/** A report the system files itself (no reporter). One open per item and reason. */
export async function systemReport(
  tx: Tx,
  r: { table: TargetTable; id: string; reason: SystemReason; source: "auto" | "pattern"; detail?: Record<string, unknown> },
): Promise<string | null> {
  const category = categoryOf(r.reason);
  const { dueBy, firstLookBy } = await dueTimes(tx, category);
  const [row] = await tx<{ id: string }[]>`
    insert into public.reports (reporter_id, target_table, target_id, reason, category, source, detail, due_by, first_look_by)
    values (null, ${r.table}, ${r.id}, ${r.reason}, ${category}, ${r.source}, ${tx.json((r.detail ?? {}) as never)}, ${dueBy}, ${firstLookBy})
    on conflict (target_table, target_id, reason) where status in ('open', 'reviewing') and reporter_id is null
    do update set detail = excluded.detail, updated_at = now()
    returning id`;
  return row?.id ?? null;
}

/**
 * Hides an item that seems to hold a phone number, until a person checks it (the one automatic
 * hide; plan/03 section 3). Files the report and tells the author at once.
 */
export async function autoHide(tx: Tx, r: { table: "takes" | "take_comments"; id: string; authorId: string | null }): Promise<void> {
  const hid = await tx.unsafe(`update public.${r.table} set status = 'hidden_pending' where id = $1 and status = 'live' returning id`, [r.id]);
  const reportId = await systemReport(tx, { table: r.table, id: r.id, reason: "auto_phone_number", source: "auto", detail: { found: "phone_number" } });
  // Already hidden by a moderator: "edit the number out and it comes back" would not be true.
  if (!r.authorId || hid.length === 0) return;
  const [open] = await tx`select 1 from public.moderation_notices
    where target_table = ${r.table} and target_id = ${r.id} and auto and appeal_state in ('none', 'requested')`;
  if (open) return;
  const [n] = await tx<{ id: string }[]>`
    insert into public.moderation_notices (user_id, target_table, target_id, action, category, auto, message, report_id, appeal_until)
    values (${r.authorId}, ${r.table}, ${r.id}, 'hide', 'harm', true,
            private.b30_notice_text(${r.table}, 'hide', 'harm', true), ${reportId}, now() + interval '30 days')
    returning id`;
  await tx`insert into public.notifications (user_id, type, payload, channel)
           values (${r.authorId}, 'moderation_notice', ${tx.json({ notice_id: n!.id })}, 'in_app')`;
}

/**
 * The author took the number out: the item comes back at once, the automatic report closes and
 * its notice needs no appeal. An item a moderator hid stays hidden.
 */
export async function releaseAutoHide(tx: Tx, table: "takes" | "take_comments", id: string): Promise<void> {
  const reports = await tx<{ id: string }[]>`
    update public.reports set status = 'dismissed', decision = 'author_edited'
     where target_table = ${table} and target_id = ${id} and reason = 'auto_phone_number' and status in ('open', 'reviewing')
    returning id`;
  if (reports.length === 0) return;
  await tx`update public.moderation_notices set appeal_state = 'closed'
            where target_table = ${table} and target_id = ${id} and auto and appeal_state in ('none', 'requested')`;
  const [other] = await tx`select 1 from public.reports
    where target_table = ${table} and target_id = ${id} and status in ('open', 'reviewing') and category = 'harm'`;
  const [decided] = await tx`select 1 from public.moderation_actions
    where target_table = ${table} and target_id = ${id} and action in ('hide', 'remove')
      and created_at > coalesce((select max(created_at) from public.moderation_actions
                                  where target_table = ${table} and target_id = ${id} and action in ('restore', 'appeal_overturned')), '-infinity')`;
  if (!other && !decided) await tx.unsafe(`update public.${table} set status = 'live' where id = $1 and status = 'hidden_pending'`, [id]);
}

export function placeOrEvent(row: { placeId: string | null; eventId: string | null }) {
  return row.placeId ? ({ kind: "place", placeId: row.placeId } as const) : ({ kind: "event", eventId: row.eventId! } as const);
}

export const DAY_MS = 86_400_000;
