import { isIPv6 } from "node:net";
import type { Deps } from "../../deps";
import { hmac } from "../../lib/crypto";
import type { Tx } from "../../lib/db";
import { ApiError, forbidden, notFound } from "../../lib/errors";
import { ipKey } from "../../lib/limits";
// services/trust is B30's pure rules package. Imported by path until apps/api lists
// "@tonightly/trust" as a dependency (one line for B09, README "Hand-over").
import {
  AUTO_HOLD_REASONS,
  CATEGORY_OF,
  DUE_HOURS,
  FIRST_LOOK_HOURS,
  TAKE_RULES,
  hasAbusiveText,
  hasPhoneNumber,
  type AutoHoldReason,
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
    on conflict (target_table, target_id, reason) where status in ('open', 'reviewing') and reporter_id is null and source in ('auto', 'pattern')
    do update set detail = excluded.detail, updated_at = now()
    returning id`;
  return row?.id ?? null;
}

/** The automatic holds a text calls for: a phone number, abusive or sexual words, or both. */
export function autoHoldsFor(text: string | null | undefined): AutoHoldReason[] {
  const hit: Record<AutoHoldReason, boolean> = { auto_phone_number: hasPhoneNumber(text), auto_abusive_text: hasAbusiveText(text) };
  return AUTO_HOLD_REASONS.filter((r) => hit[r]);
}

/** What the report's detail says was found: the kind only, never the text or the words. */
const FOUND: Record<AutoHoldReason, string> = { auto_phone_number: "phone_number", auto_abusive_text: "listed_words" };

/**
 * Hides an item until a person checks it: one that seems to hold a phone number, or abusive or
 * sexual words (the automatic hides; plan/03 section 3, Apple 1.2). Files the report and tells the
 * author at once, with the true reason. Each reason has its own report and notice.
 */
export async function autoHide(
  tx: Tx,
  r: { table: "takes" | "take_comments"; id: string; authorId: string | null; reason?: AutoHoldReason },
): Promise<void> {
  const reason = r.reason ?? "auto_phone_number";
  const hid = await tx.unsafe(`update public.${r.table} set status = 'hidden_pending' where id = $1 and status = 'live' returning id`, [r.id]);
  const reportId = await systemReport(tx, { table: r.table, id: r.id, reason, source: "auto", detail: { found: FOUND[reason] } });
  if (!r.authorId) return;
  if (hid.length === 0) {
    // Not live: tell the author only when another automatic hold hid it (a phone number and listed
    // words together). Held by a moderator, or removed: "edit it and it comes back" would not be true.
    const [s] = (await tx.unsafe(`select status from public.${r.table} where id = $1`, [r.id])) as unknown as { status: string }[];
    if (s?.status !== "hidden_pending") return;
    const [h] = await tx<{ held: boolean }[]>`select private.b30_held(${r.table}, ${r.id}::uuid) as held`;
    if (h!.held) return;
  }
  const [open] = await tx`select 1 from public.moderation_notices n join public.reports p on p.id = n.report_id
    where n.target_table = ${r.table} and n.target_id = ${r.id} and n.auto and n.appeal_state in ('none', 'requested')
      and p.reason = ${reason}`;
  if (open) return;
  const [n] = await tx<{ id: string }[]>`
    insert into public.moderation_notices (user_id, target_table, target_id, action, category, auto, message, report_id, appeal_until)
    values (${r.authorId}, ${r.table}, ${r.id}, 'hide', 'harm', true,
            private.pp46_auto_notice_text(${r.table}, ${reason}), ${reportId}, now() + interval '30 days')
    returning id`;
  await tx`insert into public.notifications (user_id, type, payload, channel)
           values (${r.authorId}, 'moderation_notice', ${tx.json({ notice_id: n!.id })}, 'in_app')`;
}

/**
 * The author took the number (or the words) out: that automatic report closes and its notice needs
 * no appeal. The item comes back at once unless something else still holds it: the other automatic
 * hold, another open harm report, or a moderator's hide. Only an automatic report that is still
 * open and has no moderator decision is released: a report a moderator picked up or decided stays.
 */
export async function releaseAutoHide(
  tx: Tx,
  table: "takes" | "take_comments",
  id: string,
  reason: AutoHoldReason = "auto_phone_number",
): Promise<void> {
  const reports = await tx<{ id: string }[]>`
    update public.reports set status = 'dismissed', decision = 'author_edited'
     where target_table = ${table} and target_id = ${id} and reason = ${reason} and status = 'open' and decided_by is null
    returning id`;
  if (reports.length === 0) return;
  await tx`update public.moderation_notices n set appeal_state = 'closed'
            from public.reports p
           where p.id = n.report_id and p.reason = ${reason}
             and n.target_table = ${table} and n.target_id = ${id} and n.auto and n.appeal_state in ('none', 'requested')`;
  const [other] = await tx`select 1 from public.reports
    where target_table = ${table} and target_id = ${id} and status in ('open', 'reviewing') and category = 'harm'`;
  // Held by a moderator (a hide under review, or one decided in the console and not undone).
  const [h] = await tx<{ held: boolean }[]>`select private.b30_held(${table}, ${id}::uuid) as held`;
  if (!other && !h!.held) await tx.unsafe(`update public.${table} set status = 'live' where id = $1 and status = 'hidden_pending'`, [id]);
}

export function placeOrEvent(row: { placeId: string | null; eventId: string | null }) {
  return row.placeId ? ({ kind: "place", placeId: row.placeId } as const) : ({ kind: "event", eventId: row.eventId! } as const);
}

export const DAY_MS = 86_400_000;
