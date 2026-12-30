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

/**
 * The jobs that are still to make the gateway forget this number, because its account is gone. `digits`: the
 * number itself; the job of an account that only knew its own number names it by the account's hash.
 */
export async function waitingForgets(tx: Tx, hash: string, digits: string | undefined): Promise<{ id: number; name: string; at: Date }[]> {
  const rows = await tx<{ id: number; name: string; at: string }[]>`
    select j.id, j.payload ->> 'name' as name, coalesce(j.payload ->> 'at', to_json(j.created_at) #>> '{}') as at from public.jobs j
     where j.kind = 'whatsapp.command' and j.state in ('queued', 'running')
       and case j.payload ->> 'name'
             when 'forget_hash' then j.payload ->> 'phoneHash' = ${hash}
             when 'forget_number' then j.payload ->> 'contactHash' = (select private.contact_hash(${digits ? `+${digits}` : null}))
             when 'forget' then j.payload ->> 'userId' in (select member_ref from public.whatsapp_member_links where phone_hash = ${hash})
             else false end
     order by j.id`;
  return rows.map((r) => ({ ...r, at: new Date(r.at) }));
}

/** Since when is every venue on this number off, by its page or a change of owner? Null: one is on, or it is no venue's. */
async function venueOffSince(tx: Tx, hash: string): Promise<Date | null> {
  const [r] = await tx<{ off: boolean | null; at: Date | null }[]>`
    select bool_and(opted_out_at is not null) as off, max(opted_out_at) as at from public.venue_messaging_optins
     where channel = 'whatsapp' and phone_hash = ${hash}`;
  return r?.off && r.at ? new Date(r.at) : null;
}

/**
 * The gateway's question before every message (Sender.noWaits). `said`: what they wrote that is being answered now.
 * What they wrote after their account went is a new start, and a venue that wrote after it switched off is answered.
 * Nobody is answered over a STOP that waits.
 */
export function noWaits(db: Db, hash: string, digits: string | undefined, line: "people" | "venue", plain: boolean, said: Said | null): Promise<boolean> {
  return db.service(null, async function noWaits(tx) {
    if (await stopWaits(tx, hash)) return true;
    const answered = said && said.hash === hash ? said.at : null;
    if (line === "venue") {
      const off = await venueOffSince(tx, hash);
      return off !== null && !(plain && answered && answered > off);
    }
    return (await waitingForgets(tx, hash, digits)).some((f) => !(answered && answered > f.at));
  });
}
