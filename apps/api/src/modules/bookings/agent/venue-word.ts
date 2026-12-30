/**
 * What a venue last told us about messages, asked right before anything goes to it (pxagent3-fix1).
 *
 * - A stop holds for the venue, whichever group's request it was said in, and for every place with the same number.
 *   It is read from the venue's own words (`booking_messages`), and from its WhatsApp opt-in row, if it has one. A START
 *   is known only there: an opt-in made after the stop frees the venue again.
 * - Words nobody has read yet may be a stop. They have no `parsed_answer`. Until they are read, nothing goes.
 */
import type { Tx } from "../../../lib/db";
import { tillyBooking as TB, type ModelProvider } from "../../ask/agents";
import { askDeskFor } from "../handoff";

export interface VenueWord {
  stopped: boolean;
  /** It said stop once and switched messages on again after it. */
  freed: boolean;
  unread: boolean;
}

/** The number a place is written to: digits only, without the 00 of an international call. */
const digits = (tx: Tx, col: ReturnType<Tx>) => tx`regexp_replace(regexp_replace(coalesce(${col}, ''), '\\D', '', 'g'), '^00', '')`;

/**
 * The place, and every place written to on the same number that matters here: it wrote a stop or something unread, or it
 * has an opt-in row. "0712..." and "+254712..." are one number.
 */
function sameVenue(tx: Tx, placeId: string) {
  const places = tx`select id, ${digits(tx, tx`coalesce(nullif(whatsapp, ''), phone)`)} as n from public.places
    where id = ${placeId} or id in (select b.place_id from public.booking_messages m join public.bookings b on b.id = m.booking_id
      where m.direction = 'inbound' and coalesce(m.parsed_answer, 'stop') = 'stop')`;
  const optins = tx`select place_id as id, ${digits(tx, tx`whatsapp_number`)} as n from public.venue_messaging_optins`;
  return tx`
    mine as (select n from (${places} union all ${optins}) x where id = ${placeId} and length(n) >= 7),
    same as (select ${placeId}::uuid as id
             union select x.id from (${places} union all ${optins}) x join mine on x.n = mine.n
                or (length(x.n) >= 9 and (left(x.n, 1) = '0' or left(mine.n, 1) = '0') and right(x.n, 9) = right(mine.n, 9)))`;
}

export async function venueWord(tx: Tx, placeId: string): Promise<VenueWord> {
  const [w] = await tx<VenueWord[]>`
    with ${sameVenue(tx, placeId)},
    optin as (select o.opted_in_at, o.opted_out_at is not null
                     or exists (select 1 from public.whatsapp_optouts x where x.phone_hash = o.phone_hash) as off
                from public.venue_messaging_optins o where o.place_id in (select id from same)),
    word as (select m.parsed_answer, exists (select 1 from optin where not off and opted_in_at > m.created_at) as lifted
               from public.booking_messages m join public.bookings b on b.id = m.booking_id
              where b.place_id in (select id from same) and m.direction = 'inbound' and coalesce(m.parsed_answer, 'stop') = 'stop')
    select exists (select 1 from optin where off) or exists (select 1 from word where parsed_answer = 'stop' and not lifted) as stopped,
           exists (select 1 from word where parsed_answer = 'stop' and lifted) as freed,
           exists (select 1 from word where parsed_answer is null and not lifted) as unread`;
  return { stopped: w!.stopped, freed: w!.freed && !w!.stopped, unread: w!.unread };
}

/**
 * Reads a venue's words. Null: the reader is down or no host may read them, so nobody knows what they say.
 * `askIfNoHost`: with no host allowed, a new reply to an open request counts as unclear, and the venue is asked for YES or NO.
 */
export async function readWords(model: ModelProvider, m: TB.Booking, messageId: string, text: string, at: Date, askIfNoHost = false) {
  let down = false;
  const watched: ModelProvider = {
    name: model.name,
    complete: async (r) => {
      try {
        return await model.complete(r);
      } catch (e) {
        down = true;
        throw e;
      }
    },
  };
  try {
    const read = await TB.readVenueReply(watched, m, messageId, text, at);
    return down && !askIfNoHost ? null : read;
  } catch (e) {
    if (down) return null;
    throw e;
  }
}

export async function keepReading(tx: Tx, messageId: string, event: { answer: string; confidence: number }): Promise<void> {
  await tx`update public.booking_messages set parsed_answer = ${event.answer.toLowerCase()}, parse_confidence = ${event.confidence},
            updated_at = now() where wa_message_id = ${messageId}`;
}

/**
 * Reads everything this venue wrote that nobody has read. Only the reading is kept, so a stop counts at once; each booking
 * acts on its own reply when that reply's timer runs. False: some words could not be read, so nothing may go, and the desk
 * is asked about the booking at hand (the one that wrote them was handed over when the reply was kept).
 * Never call it while the agent is paused.
 */
export async function readKeptReplies(tx: Tx, model: ModelProvider, row: { id: string; placeId: string }, now: Date): Promise<boolean> {
  if (!(await venueWord(tx, row.placeId)).unread) return true;
  const kept = await tx<{ messageId: string | null; body: string | null; memory: TB.Booking | null }[]>`
    with ${sameVenue(tx, row.placeId)}
    select m.wa_message_id as message_id, m.body, b.agent_memory as memory
      from public.booking_messages m join public.bookings b on b.id = m.booking_id
     where b.place_id in (select id from same) and m.direction = 'inbound' and m.parsed_answer is null
     order by m.id`;
  for (const k of kept) {
    const read = k.body !== null && k.messageId !== null && k.memory ? await readWords(model, k.memory, k.messageId, k.body, now) : null;
    if (read) await keepReading(tx, k.messageId!, read.event);
  }
  if (!(await venueWord(tx, row.placeId)).unread) return true;
  await askDeskFor(tx, row.id);
  return false;
}

/**
 * A plan that closes stops every timer of its bookings, also one that waits to read a venue's words. The words still count
 * for the venue, so they get a timer again. Without it nobody could ever be asked for at that venue again.
 */
export async function keepReadingAfterClose(tx: Tx, planId: string): Promise<void> {
  await tx`
    insert into public.job_timers (kind, target_id, due_at, payload)
    select 'demo_venue_delivery', m.booking_id, now(), jsonb_build_object('held', true, 'delivery',
             jsonb_build_object('kind', 'reply', 'messageId', m.wa_message_id, 'text', m.body, 'at', m.created_at))
      from public.booking_messages m join public.bookings b on b.id = m.booking_id
     where b.plan_id = ${planId} and b.agent_memory is not null and m.direction = 'inbound' and m.parsed_answer is null
       and m.wa_message_id is not null and m.body is not null
       and not exists (select 1 from public.job_timers t where t.target_id = m.booking_id and t.fired_at is null
                          and t.payload -> 'delivery' ->> 'messageId' = m.wa_message_id)`;
}
