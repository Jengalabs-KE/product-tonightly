import type { Tx } from "../../lib/db";
import type { Deps } from "../../deps";
import { type BookingPort, type HandoffRequest, type HandoffResult } from "../../../../../services/whatsapp/src/people/index";

/**
 * The 1:1 plan flow (WG2, services/whatsapp/src/people) inside the API's WhatsApp worker.
 *
 * - Plans live in `whatsapp_state` as rows of kind `peopleSession` (one JSON row per plan, key = plan id),
 *   loaded with the rest of the gateway and written with it, in the same transaction and under the same
 *   lease. They hold who is in and what they picked, never a phone number (hashes) and never message text.
 *   The kind needs one line in the table's check: `people.migration.sql`, to move into supabase/migrations.
 * - "Book" hands a plan to the booking agent as one row in `whatsapp_agent_events` (stream `booking`, type
 *   `book_requested`). That row is the whole hand-off: nothing here writes to a venue, and the booking agent
 *   (B29) still asks the organiser to approve the request before anything is sent to a venue.
 */

export const PEOPLE_KIND = "peopleSession";

export type PeopleChange = { key: string; value: unknown | null };

/** The plans the gateway holds now, from the database. */
export async function loadPeople(tx: Tx): Promise<Map<string, unknown>> {
  const out = new Map<string, unknown>();
  for (const r of await tx<{ key: string; value: unknown }[]>`select key, value from public.whatsapp_state where kind = ${PEOPLE_KIND}`) out.set(r.key, r.value);
  return out;
}

/** Plans that were added, changed or removed between two copies (compared as JSON text). */
export function diffPeople(prev: Map<string, unknown>, next: Map<string, unknown>): PeopleChange[] {
  const out: PeopleChange[] = [];
  for (const [key, value] of next) {
    const old = prev.get(key);
    if (old === undefined || JSON.stringify(old) !== JSON.stringify(value)) out.push({ key, value });
  }
  for (const key of prev.keys()) if (!next.has(key)) out.push({ key, value: null });
  return out;
}

export async function writePeople(tx: Tx, changes: PeopleChange[]): Promise<void> {
  for (const c of changes) {
    if (c.value === null) await tx`delete from public.whatsapp_state where kind = ${PEOPLE_KIND} and key = ${c.key}`;
    else
      await tx`insert into public.whatsapp_state (kind, key, value) values (${PEOPLE_KIND}, ${c.key}, ${tx.json(c.value as never)})
               on conflict (kind, key) do update set value = excluded.value, updated_at = now()`;
  }
}

/**
 * Hands a plan to the booking agent: one row, with the place, the time and the head count, and the
 * organiser's WhatsApp reference (`wa:ph_...`, a hash). It sends nothing to a venue and takes no venue number.
 */
export class DbBookingPort implements BookingPort {
  constructor(private readonly deps: Deps) {}
  async handOff(req: HandoffRequest): Promise<HandoffResult> {
    try {
      const [row] = await this.deps.db.service(null, (tx) => tx<{ id: string }[]>`
        insert into public.whatsapp_agent_events (stream, type, plan_ref, payload)
        values ('booking', 'book_requested', ${req.sessionId},
                ${tx.json({ code: req.code, organiserRef: req.organiserRef, placeName: req.placeName, slot: req.slot.toISOString(), partySize: req.partySize, occasion: req.occasion, requestedAt: req.requestedAt.toISOString() } as never)})
        returning id::text as id`);
      return { ok: true, ref: `agent_event_${row!.id}` };
    } catch (e) {
      this.deps.log.warn("whatsapp people hand-off failed", { error: e instanceof Error ? e.message.slice(0, 120) : "unknown" });
      return { ok: false, reason: "agent_outbox_unavailable" };
    }
  }
}
