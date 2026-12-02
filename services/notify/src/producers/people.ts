import { ALL_TYPES } from "../catalogue";
import type { Tx } from "../db";
import type { PrefRow } from "./rules";

export interface PersonSwitches {
  notificationsGranted: boolean | null;
  notificationsWording: string | null;
  marketingGranted: boolean | null;
  all: PrefRow | null;
  own: PrefRow | null;
}

/**
 * The latest consent answers and the `all` and per-type switches for a set of people, in two
 * queries, so a producer can leave out everyone who opted out before it queues anything.
 */
export async function loadSwitches(tx: Tx, userIds: readonly string[], type: string): Promise<Map<string, PersonSwitches>> {
  const out = new Map<string, PersonSwitches>();
  if (userIds.length === 0) return out;
  const ids = [...new Set(userIds)];
  for (const id of ids) out.set(id, { notificationsGranted: null, notificationsWording: null, marketingGranted: null, all: null, own: null });

  const consents = await tx<{ userId: string; type: string; granted: boolean; wordingVersion: string | null }[]>`
    select distinct on (user_id, type) user_id, type, granted, wording_version from public.consents
     where user_id = any(${ids}::uuid[]) and type in ('notifications', 'marketing')
     order by user_id, type, at desc, created_at desc`;
  for (const c of consents) {
    const p = out.get(c.userId);
    if (!p) continue;
    if (c.type === "notifications") {
      p.notificationsGranted = c.granted;
      p.notificationsWording = c.wordingVersion;
    } else p.marketingGranted = c.granted;
  }

  const prefs = await tx<{ userId: string; type: string; push: boolean; whatsapp: boolean; mutedCrews: string[] | null }[]>`
    select user_id, type, push, whatsapp, muted_crews from public.notification_prefs
     where user_id = any(${ids}::uuid[]) and type in (${ALL_TYPES}, ${type})`;
  for (const r of prefs) {
    const p = out.get(r.userId);
    if (!p) continue;
    const row: PrefRow = { push: r.push, whatsapp: r.whatsapp, mutedCrews: r.mutedCrews ?? [] };
    if (r.type === ALL_TYPES) p.all = row;
    else p.own = row;
  }
  return out;
}
