import type { Db, Tx } from "../../lib/db";
import type { Said } from "./person";

/**
 * A no that was given and is not carried out yet: a STOP that came in, an account that is gone, a venue that
 * switched off on its page. Each waits as a job, and a job may come late. So the gateway asks here before each
 * message, and the settings pages say what is found here.
 */

/** When the oldest STOP from this number that is still to be handled was sent, or null. */
export async function stopWaits(tx: Tx, hash: string): Promise<Date | null> {
  const [r] = await tx<{ at: string }[]>`
    select j.payload ->> 'stopAt' as at from public.jobs j
     where j.kind = 'whatsapp.inbound' and j.state in ('queued', 'running') and j.payload ->> 'stop' = ${hash}
       and not exists (select 1 from public.whatsapp_inbound i where i.id = (j.payload ->> 'inboundId')::bigint and i.handled_at is not null)
     order by j.id limit 1`;
  return r ? new Date(r.at) : null;
}

/** A job that is to make the gateway forget a number. */
export interface Forgetting {
  id: number;
  name: string;
  /** Said by the nightly sweep: the account goes, or the number was silent for 12 months. */
  why: string | null;
  at: Date;
}
/**
 * The jobs that are still to make the gateway forget this number, because its account is gone. `digits`: the
 * number itself; the job of an account that only knew its own number names it by the account's hash.
 */
export async function waitingForgets(tx: Tx, hash: string, digits: string | undefined): Promise<Forgetting[]> {
  const rows = await tx<(Omit<Forgetting, "at"> & { at: string })[]>`
    select j.id, j.payload ->> 'name' as name, j.payload ->> 'why' as why, coalesce(j.payload ->> 'at', to_json(j.created_at) #>> '{}') as at from public.jobs j
     where j.kind = 'whatsapp.command' and j.state in ('queued', 'running')
       and case j.payload ->> 'name'
             when 'forget_hash' then j.payload ->> 'phoneHash' = ${hash}
             when 'forget_number' then j.payload ->> 'contactHash' = (select private.contact_hash(${digits ? `+${digits}` : null}))
             when 'forget' then j.payload ->> 'userId' in (select member_ref from public.whatsapp_member_links where phone_hash = ${hash})
             else false end
     order by j.id`;
  return rows.map((r) => ({ ...r, at: new Date(r.at) }));
}

/** When the last account or number of this sender's was to be forgotten, by a job that waits or is done (kept 7 days). */
export async function lastForgotten(tx: Tx, hash: string, digits: string): Promise<Date | null> {
  const [r] = await tx<{ at: Date | null }[]>`
    select max((j.payload ->> 'at')::timestamptz) as at from public.jobs j
     where j.kind = 'whatsapp.command'
       and case j.payload ->> 'name'
             when 'forget_hash' then j.payload ->> 'phoneHash' = ${hash}
             when 'forget_number' then j.payload ->> 'contactHash' = (select private.contact_hash(${`+${digits}`}))
             else false end`;
  return r?.at ? new Date(r.at) : null;
}

/**
 * The no of a venue on this number, by its page or a change of owner. Every venue on it is off: since when. One is
 * off, its job still waits and another is on: `shared`. The gateway may still think that both are on, and a message
 * does not say whose it is, so the number is held until the job has run. Null: no such no, or it is no venue's.
 * `venues`: the places the gateway still has on this number, or has asked there. One may have moved to another number and
 * switched off since.
 */
async function venueOff(tx: Tx, hash: string, venues: string[]): Promise<{ at: Date; shared: boolean } | null> {
  const [r] = await tx<{ off: boolean | null; at: Date | null; waitsAt: Date | null }[]>`
    select bool_and(o.opted_out_at is not null) as off, max(o.opted_out_at) as at,
           max(o.opted_out_at) filter (where exists (
             select 1 from public.jobs j where j.kind = 'whatsapp.command' and j.state in ('queued', 'running')
                and j.payload ->> 'name' = 'venue_optin' and j.payload ->> 'placeId' = o.place_id::text)) as waits_at
      from public.venue_messaging_optins o where o.channel = 'whatsapp' and (o.phone_hash = ${hash} or o.place_id::text = any(${venues}::text[]))`;
  if (r?.off && r.at) return { at: new Date(r.at), shared: false };
  return r?.waitsAt ? { at: new Date(r.waitsAt), shared: true } : null;
}

/**
 * Has one of these venues said STOP from a number it is still moving to? The code from there is not used yet, or it is and
 * the move is not saved: the venue's last yes is older (a pause by staff writes the row, too, but is no yes). Until then the
 * venue is on at the number it leaves. Only a STOP counts that was sent after the code was made and after the venue's last yes
 * (a message carries whole seconds, so in the same second it counts, too). It counts until the move is carried out, the page
 * says something new, or the code runs out.
 */
export async function stoppedWhileMoving(tx: Tx, venues: string[]): Promise<boolean> {
  if (!venues.length) return false;
  const rows = await tx`
    select 1 from public.whatsapp_claim_codes k
      join public.venue_claims vc on vc.id = k.claim_id
      join public.venue_messaging_optins o on o.place_id = k.place_id and o.channel = 'whatsapp'
      cross join lateral (select date_trunc('second', greatest(k.created_at, o.opted_in_at)) as at) since
     where k.place_id::text = any(${venues}::text[]) and k.expected_hash is distinct from o.phone_hash and k.booking_optin and k.expires_at > now()
       and (k.used_at is null or o.opted_in_at < k.used_at)
       -- A claim that somebody else's stands against moves nothing: a person looks at it.
       and (vc.status = 'verified' or (k.purpose = 'claim' and vc.status = 'pending'
            and not exists (select 1 from public.venue_claims x where x.place_id = k.place_id and x.status = 'verified')))
       and (exists (select 1 from public.whatsapp_optouts x where x.phone_hash = k.expected_hash and x.since >= since.at)
         or exists (select 1 from public.jobs j where j.kind = 'whatsapp.inbound' and j.state in ('queued', 'running')
                       and j.payload ->> 'stop' = k.expected_hash and (j.payload ->> 'stopAt')::timestamptz >= since.at)) limit 1`;
  return rows.length > 0;
}

/** A STOP from the number that one of these venues has now, when that is another one than this, or from one it is moving to. */
async function stopWaitsElsewhere(tx: Tx, hash: string, venues: string[]): Promise<boolean> {
  if (!venues.length) return false;
  if (await stoppedWhileMoving(tx, venues)) return true;
  const rows = await tx<{ phoneHash: string }[]>`
    select distinct phone_hash from public.venue_messaging_optins where channel = 'whatsapp' and phone_hash <> ${hash} and place_id::text = any(${venues}::text[])`;
  for (const r of rows) if (await stopWaits(tx, r.phoneHash)) return true;
  return false;
}

/**
 * The gateway's question before every message (Sender.noWaits). `said`: what they wrote that is being answered now.
 * What they wrote after their account went is a new start, and a venue that wrote after it switched off is answered.
 * Nobody is answered over a STOP that waits. 'later': only another venue's off is in the way, or the STOP of a venue that
 * was asked here and has another number now, or is moving to one, for as long as it waits. `venueId`: whose request the
 * message is about: then only that venue's move holds it, not the move of another one on this number.
 */
export function noWaits(db: Db, hash: string, digits: string | undefined, line: "people" | "venue", plain: boolean, said: Said | null, venues: string[] = [], venueId?: string): Promise<boolean | "later"> {
  return db.service(null, async function noWaits(tx) {
    if (await stopWaits(tx, hash)) return true;
    const answered = said && said.hash === hash ? said.at : null;
    if (line === "venue") {
      if (await stopWaitsElsewhere(tx, hash, venueId ? [venueId] : venues)) return "later";
      const off = await venueOff(tx, hash, venues);
      if (!off || (plain && answered && answered > off.at)) return false;
      return off.shared ? "later" : true;
    }
    return (await waitingForgets(tx, hash, digits)).some((f) => !(answered && answered > f.at));
  });
}

/** The claim behind a venue's record that a code from its number made: `venue_claims:<id>:terms:<version>`. */
export const claimOf = (evidenceRef: unknown): string | null => /^venue_claims:([0-9a-f-]{36}):/.exec(String(evidenceRef ?? ""))?.[1] ?? null;

/**
 * Holds the claim and its used codes for this number, so that the page's off and a change of owner come wholly before
 * or wholly after this transaction. Everybody takes the codes first, then the claim, then the venue's row.
 */
export async function holdCodes(tx: Tx, claimId: string, hash: string): Promise<void> {
  await tx`select 1 from public.whatsapp_claim_codes k join public.venue_claims vc on vc.id = k.claim_id
            where k.claim_id = ${claimId} and k.expected_hash = ${hash} and k.used_at is not null order by k.id for share of k, vc`;
}

/**
 * Does a used code from this number still say yes to booking requests? Not after the page switched them off (it takes the
 * yes from the codes, also of a venue that has no row yet), nor after the venue changed hands. A code says yes once: only
 * a new one can turn requests on again.
 */
export async function codeSaysYes(tx: Tx, claimId: string, hash: string): Promise<boolean> {
  const rows = await tx`
    select 1 from public.whatsapp_claim_codes k join public.venue_claims vc on vc.id = k.claim_id
      left join public.venue_messaging_optins o on o.place_id = k.place_id and o.channel = 'whatsapp'
     where k.claim_id = ${claimId} and k.expected_hash = ${hash} and k.used_at is not null and k.booking_optin and vc.status = 'verified'
       and (o.opted_out_at is null or o.off_reason is null or o.off_reason = 'stop' or (o.opted_out_at <= k.used_at and vc.verified_at <= k.used_at)) limit 1`;
  return rows.length > 0;
}
