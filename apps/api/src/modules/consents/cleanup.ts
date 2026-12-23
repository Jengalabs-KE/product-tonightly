import type { ConsentType } from "@tonightly/contracts";
import type { z } from "zod";
import type { Db, Tx } from "../../lib/db";
import { clearAfterNo } from "./clear";
import { retrying } from "./retry";
import { lockConsent, readConsent } from "./switch";

/**
 * The one-time clean-up of what earlier withdrawals left behind: a no given before `recordConsent`
 * cleared everything it clears now. Run by hand (src/consent-cleanup.ts), never by a deploy or a job.
 * It only counts, unless told to delete. Only people whose latest answer is a no; "not answered yet"
 * is not a no.
 */
type Type = z.infer<typeof ConsentType>;

interface Left {
  type: Type;
  what: string;
  /** Rows still kept, per person, for people whose latest answer to `type` is a no (the table `no`). */
  find: (tx: Tx) => Promise<{ userId: string; n: number }[]>;
}

/** Everyone whose latest answer to this consent is a no, as the table `no`. */
const no = (tx: Tx, type: Type) => tx`
  no as (select user_id from (select distinct on (user_id) user_id, granted from public.consents
                               where type = ${type} order by user_id, seq desc) a where not granted)`;

/**
 * The WhatsApp numbers of the people in `no`, as the table `mine`: linked by the app, or a contact that wrote
 * to us, which has no link. `kinds` is what the gateway holds a yes for now, by its latest answer.
 */
const mine = (tx: Tx) => tx`
  numbers as (select no.user_id, l.phone_hash, true as linked from public.whatsapp_member_links l join no on l.member_ref = no.user_id::text
              union all
              select no.user_id, c.phone_hash, false from public.whatsapp_contacts c join no on c.user_id = no.user_id),
  mine as (select n.user_id, n.phone_hash, bool_or(n.linked) as linked,
                  array(select a.kind from (select distinct on (kind) kind, granted from public.whatsapp_consent_log
                                             where phone_hash = n.phone_hash order by kind, seq desc) a where a.granted) as kinds
             from numbers n group by 1, 2)`;

type Found = { userId: string; n: number }[];
const LEFT: Left[] = [
  { type: "personalisation", what: "taste profiles", find: (tx) => tx<Found>`
      with ${no(tx, "personalisation")} select user_id, count(*)::int as n from public.taste_profiles join no using (user_id) group by 1` },
  { type: "personalisation", what: "places in taste lists", find: (tx) => tx<Found>`select user_id, places as n from private.taste_lists_after_no()` },
  { type: "notifications", what: "push tokens", find: (tx) => tx<Found>`
      with ${no(tx, "notifications")} select user_id, count(*)::int as n from public.devices join no using (user_id) group by 1` },
  // Turning WhatsApp off takes back both yeses, so a number counts while either is left.
  { type: "whatsapp_reminders", what: "WhatsApp numbers still on", find: (tx) => tx<Found>`
      with ${no(tx, "whatsapp_reminders")}, ${mine(tx)}
      select user_id, count(*)::int as n from mine where linked or kinds && array['wa_plan_updates', 'wa_marketing'] group by 1` },
  { type: "marketing", what: "WhatsApp news and offers still on", find: (tx) => tx<Found>`
      with ${no(tx, "marketing")}, ${mine(tx)}
      select user_id, count(*)::int as n from mine where 'wa_marketing' = any(kinds) group by 1` },
  { type: "microphone", what: "waiting voice notes", find: (tx) => tx<Found>`
      with ${no(tx, "microphone")} select user_id, count(*)::int as n from public.ask_voice_uploads join no using (user_id) group by 1` },
  { type: "microphone", what: "recordings in Take drafts", find: (tx) => tx<Found>`
      with ${no(tx, "microphone")} select no.user_id, count(*)::int as n
        from public.take_drafts d join no on d.author_id = no.user_id where d.audio_path is not null group by 1` },
  { type: "location", what: "start points in Plans", find: (tx) => tx<Found>`
      with ${no(tx, "location")} select user_id, count(*)::int as n
        from public.plan_private_needs join no using (user_id) where start_point is not null group by 1` },
  { type: "location", what: "passed location checks", find: (tx) => tx<Found>`
      with ${no(tx, "location")} select user_id, count(*)::int as n from public.take_location_checks join no using (user_id) group by 1` },
  { type: "sensitive_profile", what: "profiles with allergies, diet or faith", find: (tx) => tx<Found>`
      with ${no(tx, "sensitive_profile")} select user_id, count(*)::int as n from public.user_sensitive join no using (user_id) group by 1` },
  { type: "sensitive_profile", what: "diet or allergies in Plans", find: (tx) => tx<Found>`
      with ${no(tx, "sensitive_profile")} select user_id, count(*)::int as n
        from public.plan_private_needs join no using (user_id) where cardinality(diet) > 0 or cardinality(allergies) > 0 group by 1` },
  { type: "contacts", what: "friend matches", find: (tx) => tx<Found>`
      with ${no(tx, "contacts")} select user_id, count(*)::int as n from public.contact_matches join no using (user_id) group by 1` },
];

export interface CleanupLine {
  type: Type;
  what: string;
  people: number;
  rows: number;
}
export interface CleanupReport {
  lines: CleanupLine[];
  /** Only when deleting. `newerYes`: said yes between the count and their turn, so nothing was touched. */
  done: { cleared: number; newerYes: number; failed: number } | null;
}

export async function consentCleanup(db: Db, opts: { delete: boolean }): Promise<CleanupReport> {
  const lines: CleanupLine[] = [];
  const todo = new Map<string, { userId: string; type: Type }>();
  for (const l of LEFT) {
    const found = await db.service(null, l.find);
    lines.push({ type: l.type, what: l.what, people: found.length, rows: found.reduce((n, r) => n + r.n, 0) });
    for (const { userId } of found) todo.set(`${l.type}:${userId}`, { userId, type: l.type });
  }
  if (!opts.delete) return { lines, done: null };
  const done = { cleared: 0, newerYes: 0, failed: 0 };
  // One person and one consent at a time, under the lock an answer takes: a yes given since the count
  // is seen here, and one given now waits.
  for (const { userId, type } of todo.values()) {
    try {
      const cleared = await retrying(() => db.service(null, async (tx) => {
        await lockConsent(tx, userId, type);
        const latest = await readConsent(tx, userId, type);
        if (latest?.granted !== false) return false;
        // The list may be there without a profile, where `clearAfterNo` cannot reach it.
        if (type === "personalisation") await tx`select private.clear_taste(${userId})`;
        await clearAfterNo(tx, userId, type, latest.wordingVersion);
        return true;
      }));
      if (cleared) done.cleared++;
      else done.newerYes++;
    } catch {
      done.failed++; // nothing of this one was changed; the next run finds it again
    }
  }
  return { lines, done };
}
