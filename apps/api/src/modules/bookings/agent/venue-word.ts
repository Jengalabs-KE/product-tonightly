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

type Reading = Extract<TB.BookingEvent, { type: "venue_reply" }>;

export interface VenueWord {
  stopped: boolean;
  /** It said stop once and switched messages on again after it. */
  freed: boolean;
  unread: boolean;
  /** Unread, but only words that came in the last minute and that no one has given up on: a reader has them now. */
  reading: boolean;
}

/** The number a place is written to: digits only, without the 00 of an international call or the 0 that follows a country code. */
const digits = (tx: Tx, col: ReturnType<Tx>) => tx`regexp_replace(regexp_replace(regexp_replace(regexp_replace(
  coalesce(${col}, ''), '\\(\\s*0\\s*\\)', '', 'g'), '\\D', '', 'g'), '^00', ''), '^2540', '254')`;
/** Written without a country code: "0712..." or the nine digits alone. */
const local = (tx: Tx, n: ReturnType<Tx>) => tx`(left(${n}, 1) = '0' or length(${n}) = 9)`;

/**
 * The place, and every place written to on the same number that matters here: it wrote a stop or something unread, or it
 * has an opt-in row. "0712...", "712...", "+254712..." and "+254 (0)712..." are one number.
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
                or (length(x.n) >= 9 and (${local(tx, tx`x.n`)} or ${local(tx, tx`mine.n`)}) and right(x.n, 9) = right(mine.n, 9)))`;
}

export async function venueWord(tx: Tx, placeId: string): Promise<VenueWord> {
  const [w] = await tx<(VenueWord & { waits: boolean })[]>`
    with ${sameVenue(tx, placeId)},
    optin as (select o.opted_in_at, o.opted_out_at is not null
                     or exists (select 1 from public.whatsapp_optouts x where x.phone_hash = o.phone_hash) as off
                from public.venue_messaging_optins o where o.place_id in (select id from same)),
    word as (select m.parsed_answer, m.created_at < now() - interval '1 minute' or m.parse_confidence is not null or exists (select 1 from public.job_timers t
                      where t.target_id = m.booking_id and t.payload -> 'held' = 'true' and t.payload -> 'delivery' ->> 'messageId' = m.wa_message_id) as waits, exists (select 1 from optin where not off and opted_in_at > m.created_at) as lifted
               from public.booking_messages m join public.bookings b on b.id = m.booking_id
              where b.place_id in (select id from same) and m.direction = 'inbound' and coalesce(m.parsed_answer, 'stop') = 'stop')
    select exists (select 1 from optin where off) or exists (select 1 from word where parsed_answer = 'stop' and not lifted) as stopped,
           exists (select 1 from word where parsed_answer = 'stop' and lifted) as freed,
           exists (select 1 from word where parsed_answer is null and not lifted) as unread,
           exists (select 1 from word where parsed_answer is null and not lifted and waits) as waits`;
  return { stopped: w!.stopped, freed: w!.freed && !w!.stopped, unread: w!.unread, reading: w!.unread && !w!.waits };
}

/** No reader can see all of these words, so asking again would tell no more: they stay unread, and a person looks. */
export const FOR_DESK = "for_desk";

/**
 * Reads a venue's words. Null: the reader is down, no host may read them or its answer can not be used, so nobody knows what
 * they say, and it is tried again. `FOR_DESK`: nobody knows either, and it is not tried again.
 */
export async function readWords(model: ModelProvider, m: TB.Booking, messageId: string, text: string, at: Date) {
  try {
    const read = await TB.readVenueReply(model, m, messageId, text, at);
    return read.unread ? (read.forDesk ? FOR_DESK : null) : read;
  } catch {
    // Only the reader can fail here. Whatever the reason, the words are unread, and nothing goes until they are read.
    return null;
  }
}

/** Marks unread words as left to a person: no answer, and a confidence of 0. They still count as unread. */
export async function leaveToDesk(tx: Tx, messageId: string): Promise<void> {
  await tx`update public.booking_messages set parse_confidence = 0, updated_at = now()
            where wa_message_id = ${messageId} and parsed_answer is null and parse_confidence is null`;
}

/** Whether words wait for a reader ("waits"), are left to a person (`FOR_DESK`), or were read. */
export async function wordsNow(tx: Tx, messageId: string): Promise<"waits" | typeof FOR_DESK | "read"> {
  const [m] = await tx<{ answer: string | null; left: boolean }[]>`select parsed_answer as answer, parse_confidence is not null as left
    from public.booking_messages where wa_message_id = ${messageId}`;
  if (!m || m.answer !== null) return "read";
  return m.left ? FOR_DESK : "waits";
}

/**
 * Keeps a reading. Two jobs may read one reply and differ: a stop that was found is never replaced, whichever came first.
 * Returns the reading that stands.
 */
export async function keepReading(tx: Tx, messageId: string, event: Reading): Promise<Reading> {
  const kept = await tx`update public.booking_messages set parsed_answer = ${event.answer.toLowerCase()}, parse_confidence = ${event.confidence},
            updated_at = now() where wa_message_id = ${messageId} and parsed_answer is distinct from 'stop' returning id`;
  return kept.length ? event : { type: "venue_reply", messageId, answer: "STOP", confidence: 1 };
}

/**
 * Reads everything this venue wrote that nobody has read. Only the reading is kept, so a stop counts at once; each booking
 * acts on its own reply when that reply's timer runs. False: some words could not be read, so nothing may go, and the desk
 * is asked about the booking at hand (the one that wrote them was handed over when the reply was kept).
 * All are read first and saved after that, always in one order, so two replies of one venue at the same moment do not lock
 * each other out. `own`: the caller's reading of its own reply, not saved yet; it is saved here with the others.
 * Never call it while the agent is paused.
 */
export async function readKeptReplies(tx: Tx, model: ModelProvider, row: { id: string; placeId: string }, now: Date, own?: Reading): Promise<boolean> {
  if (!(await venueWord(tx, row.placeId)).unread) return true;
  const kept = await tx<{ messageId: string | null; body: string | null; memory: TB.Booking | null }[]>`
    with ${sameVenue(tx, row.placeId)}
    select m.wa_message_id as message_id, m.body, b.agent_memory as memory
      from public.booking_messages m join public.bookings b on b.id = m.booking_id
     where b.place_id in (select id from same) and m.direction = 'inbound' and m.parsed_answer is null
       and m.parse_confidence is null
     order by m.id`;
  const readings: [string, Reading | typeof FOR_DESK][] = [];
  for (const k of kept) {
    if (k.body === null || k.messageId === null || !k.memory) continue;
    const read = k.messageId === own?.messageId ? { event: own } : await readWords(model, k.memory, k.messageId, k.body, now);
    if (read) readings.push([k.messageId, read === FOR_DESK ? read : read.event]);
  }
  for (const [messageId, r] of readings) await (r === FOR_DESK ? leaveToDesk(tx, messageId) : keepReading(tx, messageId, r));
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
       and m.parse_confidence is null and m.wa_message_id is not null and m.body is not null
       and not exists (select 1 from public.job_timers t where t.target_id = m.booking_id and t.fired_at is null
                          and t.payload -> 'delivery' ->> 'messageId' = m.wa_message_id)`;
}
