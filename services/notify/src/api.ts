import { ALL_TYPES, CATALOGUE, settingsTypes, typeDef } from "./catalogue";
import type { NotifyDb } from "./db";
import { keptFrom, offeredIds } from "./facts";
import type { Content } from "./templates";
import { parseQuietRange } from "./time";

/**
 * What the API's notification routes do (contract: packages/contracts/src/notify.ts). apps/api
 * wraps each in a handler with one line (B09 request in STATUS.md). Every function takes the
 * signed-in person's ID from the checked session and touches only that person's rows.
 */

export interface SettingItem {
  type: string;
  label: string;
  group: string;
  push: boolean;
  whatsapp: boolean;
}

export interface SettingsView {
  /** Master switches and the person's own quiet hours (minutes after local midnight). */
  all: { push: boolean; whatsapp: boolean; quietHours: { from: number; to: number } | null };
  types: SettingItem[];
  /** Crews whose Thursday ideas are muted. */
  mutedCrews: string[];
}

/** `parties: false` leaves everything about parties out (the API's PARTIES setting). Not given: nothing is left out. */
export interface PartiesOption {
  parties?: boolean;
}
const isParty = (type: string) => type.startsWith("party_");

export async function getSettings(db: NotifyDb, userId: string, o: PartiesOption = {}): Promise<SettingsView> {
  const rows = await db.service(userId, (tx) => tx<{ type: string; push: boolean; whatsapp: boolean; quietHours: string | null; mutedCrews: string[] }[]>`
    select type, push, whatsapp, quiet_hours::text as quiet_hours, muted_crews from public.notification_prefs where user_id = ${userId}`);
  const all = rows.find((r) => r.type === ALL_TYPES);
  const q = parseQuietRange(all?.quietHours);
  return {
    all: { push: all?.push ?? true, whatsapp: all?.whatsapp ?? true, quietHours: q },
    types: settingsTypes().filter((d) => o.parties !== false || !isParty(d.type)).map((d) => {
      const r = rows.find((x) => x.type === d.type);
      return { type: d.type, label: d.label, group: d.group, push: r?.push ?? true, whatsapp: r?.whatsapp ?? true };
    }),
    mutedCrews: [...new Set(rows.filter((r) => r.type === ALL_TYPES || r.type === "thursday_plan").flatMap((r) => r.mutedCrews ?? []))],
  };
}

export interface SettingUpdate {
  /** The switch for this type (or for everything, on "all"). Off means off on every channel. */
  push?: boolean;
  /** Only to allow or stop WhatsApp on its own; without it, WhatsApp follows `push`. */
  whatsapp?: boolean;
  /** Only on "all": extra quiet hours on top of 23:00-09:00, or null to clear. */
  quietHours?: { from: number; to: number } | null;
  /** Only on "thursday_plan": mute or unmute one Crew. */
  muteCrew?: { crewId: string; muted: boolean };
}

export class SettingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SettingError";
  }
}

/**
 * One switch. Types that cannot be turned off on their own (bookings, home-safe, sign-in) are
 * refused; the master switch on "all" still covers them. Quiet hours go on "all" only.
 */
export async function updateSetting(db: NotifyDb, userId: string, type: string, u: SettingUpdate, o: PartiesOption = {}): Promise<SettingsView> {
  if (type !== ALL_TYPES) {
    const d = typeDef(type);
    if (!d || !d.switchable || (o.parties === false && isParty(type))) throw new SettingError("That notification can't be switched off on its own.");
    if (u.quietHours !== undefined) throw new SettingError("Quiet hours apply to all notifications.");
  }
  if (u.muteCrew && type !== "thursday_plan") throw new SettingError("Crews can be muted only for Thursday ideas.");
  const q = u.quietHours;
  if (q && (!Number.isInteger(q.from) || !Number.isInteger(q.to) || q.from < 0 || q.from >= 1440 || q.to < 0 || q.to >= 1440 || q.from === q.to)) {
    throw new SettingError("Quiet hours need a start and an end time.");
  }
  // Stored as B08's int4range of minutes after midnight; an end before the start wraps past midnight.
  const range = q ? `[${q.from},${q.to > q.from ? q.to : q.to + 1440})` : null;
  // Turning a type off must not quietly move it to WhatsApp; turning it back on leaves a separate
  // "WhatsApp off" alone.
  const whatsapp = u.whatsapp ?? (u.push === false ? false : undefined);
  await db.service(userId, async (tx) => {
    if (u.muteCrew) {
      const [m] = await tx`select 1 from public.crew_members where crew_id = ${u.muteCrew.crewId} and user_id = ${userId}`;
      if (!m) throw new SettingError("You're not in that crew.");
    }
    await tx`
      insert into public.notification_prefs (user_id, type, push, whatsapp, quiet_hours, muted_crews)
      values (${userId}, ${type}, ${u.push ?? true}, ${whatsapp ?? true}, ${range}::int4range,
              ${u.muteCrew?.muted ? [u.muteCrew.crewId] : []}::uuid[])
      on conflict (user_id, type) do update set
        push = coalesce(${u.push ?? null}::boolean, notification_prefs.push),
        whatsapp = coalesce(${whatsapp ?? null}::boolean, notification_prefs.whatsapp),
        quiet_hours = case when ${u.quietHours !== undefined} then ${range}::int4range else notification_prefs.quiet_hours end,
        muted_crews = case when ${u.muteCrew ? u.muteCrew.crewId : null}::uuid is null then notification_prefs.muted_crews
                           when ${u.muteCrew?.muted ?? false} then array(select distinct unnest(notification_prefs.muted_crews || ${u.muteCrew?.crewId ?? null}::uuid))
                           else array_remove(notification_prefs.muted_crews, ${u.muteCrew?.crewId ?? null}::uuid) end,
        updated_at = now()`;
  });
  return getSettings(db, userId, o);
}

export interface ActivityItem {
  id: string;
  type: string;
  title: string;
  body: string;
  url: string;
  at: string;
  opened: boolean;
}

/**
 * The Activity tab: everything we have for the person, newest first, including messages that were
 * held back from the lock screen (limits, quiet hours, no device) or that no phone took, but not
 * ones that no longer apply or that the person turned off, except two party notices that are kept also then
 * (`keepsLine` in the catalogue): a call-off, and a no to a guest who had been let in. A message past its expiry is left out, so
 * "tonight" or "has a table for 4" is not read days later as news. "How was it?" stays: its expiry only
 * stops delivery, and the ask is still true the next day. An older idea or alert about an 18+ place is
 * left out while the person says they are under 18, so a page can be shorter than its limit. A message about
 * somebody the person shares a block with, or that names that organiser (whatever they are called now), is left out while the block stands.
 */
/**
 * The page cursor is "<created_at as Postgres prints it>_<id>": the exact microseconds (a JS Date
 * keeps only milliseconds) plus the ID, so rows made in the same instant are never skipped.
 */
export function parseCursor(raw: string | undefined): { at: string; id: string } | null {
  if (!raw) return null;
  // base64url on the wire, so "+" and spaces survive a query string.
  const c = /^[A-Za-z0-9_-]+$/.test(raw) ? Buffer.from(raw, "base64url").toString("utf8") : "";
  const m = /^(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(?:\.\d{1,6})?[+-]\d{2}(?::\d{2})?)_([0-9a-f-]{36})$/i.exec(c);
  if (!m) throw new SettingError("That page link is not valid.");
  return { at: m[1]!, id: m[2]! };
}

/** Alerts (ideas, deals, freed tables) with no expiry of their own age out by their type. */
const ALERTS = CATALOGUE.filter((d) => d.base === "alert");

export async function listActivity(db: NotifyDb, userId: string, opts: { before?: string; limit?: number; now?: Date } & PartiesOption = {}): Promise<{ items: ActivityItem[]; nextBefore: string | null }> {
  const now = opts.now ?? new Date();
  const limit = Math.min(Math.max(opts.limit ?? 30, 1), 100);
  const cur = parseCursor(opts.before);
  const rows = await db.service(userId, (tx) => tx<{ id: string; type: string; payload: Record<string, unknown> | null; content: Content | null; createdAt: Date; createdKey: string; openedAt: Date | null }[]>`
    select id, type, payload, content, created_at, created_at::text as created_key, opened_at from public.notifications
     where user_id = ${userId} and content is not null
       and (state in ('sent', 'delivered', 'opened', 'failed') or (state = 'suppressed' and channel = 'in_app'))
       and (${opts.parties !== false} or not starts_with(type, 'party_'))
       and not private.notice_across_block(user_id, type, payload)
       -- A party across a block with its host is gone from both sides, and its title is the host's own words.
       and not (starts_with(type, 'party_') and exists (
             select 1 from public.plans p where p.id::text = payload ->> 'planId' and private.is_blocked_between(p.organiser_id, notifications.user_id)))
       and not (type in ('plan_reopened', 'plan_restored', 'plan_helper_request') and exists (
             select 1 from public.plans p join public.users o on o.id = p.organiser_id
              where p.id::text = payload ->> 'planId' and private.is_blocked_between(o.id, notifications.user_id)
                and not starts_with(content ->> 'body', 'The organiser ')))
       and (type = 'review_nudge' or not coalesce(coalesce(
             case when payload ->> 'expiresAt' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T' then (payload ->> 'expiresAt')::timestamptz end,
             created_at + make_interval(mins => (select s.mins from unnest(${ALERTS.map((d) => d.type)}::text[], ${ALERTS.map((d) => d.staleAfterMin)}::int[]) as s(t, mins)
                                                   where s.t = notifications.type))
           ) <= ${now}, false))
       -- Sent as text: a timestamptz parameter would go through a JS Date and lose the microseconds.
       and (${cur ? cur.at : null}::text is null
            or (created_at, id) < ((${cur ? cur.at : null}::text)::timestamptz, ${cur ? cur.id : null}::uuid))
     order by created_at desc, id desc limit ${limit + 1}`);
  const offers = rows.flatMap((r) => offeredIds(r.type, r.payload));
  const kept = offers.length ? await db.service(userId, (tx) => keptFrom(tx, userId, offers)) : new Set<string>();
  const items = rows.slice(0, limit).filter((r) => !offeredIds(r.type, r.payload).some((id) => kept.has(id))).map((r) => ({
    id: r.id,
    type: r.type,
    title: r.content!.title,
    body: r.content!.body,
    url: r.content!.url,
    at: r.createdAt.toISOString(),
    opened: r.openedAt !== null,
  }));
  const last = rows[limit - 1];
  return { items, nextBefore: rows.length > limit && last ? Buffer.from(`${last.createdKey}_${last.id}`, "utf8").toString("base64url") : null };
}

/** The person tapped it. Only their own, and only once it reached them. */
export async function markOpened(db: NotifyDb, userId: string, notificationId: string, now: Date = new Date()): Promise<boolean> {
  const r = await db.service(userId, (tx) => tx`
    update public.notifications
       set state = case when state in ('sent', 'delivered') then 'opened' else state end,
           opened_at = coalesce(opened_at, ${now}), updated_at = ${now}
     where id = ${notificationId} and user_id = ${userId}
       and (state in ('sent', 'delivered', 'opened') or (state = 'suppressed' and channel = 'in_app'))`);
  return r.count > 0;
}

/** Every type the API may be asked about (for the contract's enum check). */
export const NOTIFICATION_TYPES = CATALOGUE.map((d) => d.type);
