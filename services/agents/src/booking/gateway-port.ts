/**
 * The port the booking executor sends through, and the events it gets back (B29 part 2, DESIGN.md).
 *
 * The WhatsApp gateway (`services/whatsapp`, B22) is only the transport: it sends a template or a free-form message
 * under a key, says whether it took it, and hands over statuses and the venue's messages. It never decides anything
 * about a booking. This file has no WhatsApp code: an adapter (the simulator's in `tests/fake-venues/`, the API's in
 * part 3) turns these shapes into gateway calls.
 *
 * It also writes the messages to the venue. Every word comes from the booking (what the organiser approved) or from
 * the organiser's own answer. The venue's words are never copied into a message.
 */
import type { Booking, InfoField, SendAction, SendStep } from './state-machine.js';
import { localParts } from './rules.js';

// ---------- what goes out ----------

/** The templates the machine uses. `venue_hold_request` is not in the gateway's catalogue yet (see DESIGN.md, part 2). */
export type VenueTemplate = NonNullable<SendAction['template']>;

/** The same shape as the gateway's outbound message, kept here so this package does not depend on the gateway. */
export type VenueMessage =
  | { type: 'template'; name: VenueTemplate; vars: string[]; buttonPayloads?: string[] }
  | { type: 'text'; body: string };

export interface OutboundRequest {
  bookingId: string;
  /** The venue: the gateway adapter finds its number. Never a number here. */
  placeId: string;
  /** The action's key (`booking:step:sequence`). The gateway refuses a second message under the same key. */
  key: string;
  step: SendStep;
  message: VenueMessage;
  /** Our message the venue last wrote about, shown as a quote. Optional. */
  replyTo?: string;
}

/**
 * What the gateway said about one send.
 * - `accepted`: it went out (now, or under the same key before: `repeat`).
 * - `in_flight`: the same key is being sent right now; its result will come with that send.
 * - `failed_temp`: try again later (8.4: 10 s, 60 s, 5 min).
 * - `failed_perm`: it will not go (STOP on the gateway, no consent, a bad template, a refused number).
 */
export type GatewaySendResult =
  | { status: 'accepted'; messageId: string; repeat?: boolean }
  | { status: 'in_flight' }
  | { status: 'failed_temp'; detail: string }
  | { status: 'failed_perm'; reason: string };

export interface GatewayPort {
  send(req: OutboundRequest): Promise<GatewaySendResult>;
}

// ---------- what comes back ----------

/** What a venue's message holds, as the gateway's webhook parser gives it. */
export type InboundContent = { type: 'text'; text: string } | { type: 'button'; id: string; title: string } | { type: 'other'; waType: string };

export type GatewayEvent =
  | { kind: 'status'; messageId: string; status: 'sent' | 'delivered' | 'read' | 'failed' | 'deleted' }
  | {
      kind: 'message';
      messageId: string;
      /** The place the sending number belongs to, as the adapter's venue directory says; null if unknown. */
      placeId: string | null;
      /** Our message this replies to, if WhatsApp says. */
      replyTo?: string;
      content: InboundContent;
    };

// ---------- button payloads ----------

/** The gateway's button id format (`services/whatsapp/src/flows/payloads.ts`): `v1:bk:<booking>:yes|no|alt`. */
export type ButtonAnswer = 'yes' | 'no' | 'alt';

export function buttonPayload(bookingId: string, answer: ButtonAnswer): string {
  return `v1:bk:${bookingId}:${answer}`;
}

export function readButtonPayload(id: string): { bookingId: string; answer: ButtonAnswer } | null {
  const m = /^v1:bk:([A-Za-z0-9_-]{1,64}):(yes|no|alt)$/.exec(id);
  return m ? { bookingId: m[1]!, answer: m[2] as ButtonAnswer } : null;
}

// ---------- the words ----------

/** "Fri 4 Dec", in the booking's own time zone. */
export function dayLabel(iso: string, utcOffsetMinutes: number): string {
  const p = localParts(new Date(iso), utcOffsetMinutes);
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${days[p.weekday]} ${p.day} ${months[p.month]}`;
}

/** "8pm" or "8:30pm". */
export function timeLabel(iso: string, utcOffsetMinutes: number): string {
  const { hour, minute } = localParts(new Date(iso), utcOffsetMinutes);
  const suffix = hour >= 12 ? 'pm' : 'am';
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return minute === 0 ? `${h12}${suffix}` : `${h12}:${String(minute).padStart(2, '0')}${suffix}`;
}

/** Every free-form message says who is writing: an AI assistant, for a guest. */
const SIGN = "Tilly, Tonightly's booking assistant (AI)";

/** What the executor knows when it writes a message: the event that caused it. */
export interface ComposeContext {
  /** The fields the venue asked about (for an `answer`). */
  asks?: InfoField[];
  /** The organiser's own words (for an `organiser_answer`). */
  organiserText?: string;
  /** Minutes late (for `running_late`). */
  minutes?: number;
}

/**
 * Writes the message for one `send` action. `b` is the booking after the step, so a change, a counter or a hold
 * reads the values the step just set. Template values follow the gateway's catalogue rules (day "Fri 4 Dec", time
 * "8pm", a plain first name).
 */
export function composeVenueMessage(b: Booking, a: SendAction, ctx: ComposeContext = {}): VenueMessage {
  const off = b.utcOffsetMinutes;
  const d = b.details;
  const size = String(d.partySize);
  const day = dayLabel(d.slot, off);
  const time = timeLabel(d.slot, off);
  const name = d.tableName;
  const buttons = [buttonPayload(b.id, 'yes'), buttonPayload(b.id, 'no'), buttonPayload(b.id, 'alt')];
  const table = (slot: string, n: number) => `the table for ${n} on ${dayLabel(slot, off)} at ${timeLabel(slot, off)}`;
  const text = (body: string): VenueMessage => ({ type: 'text', body: `${body}\n${SIGN}` });

  if (a.mode === 'template') {
    switch (a.template) {
      case 'venue_booking_request':
        return { type: 'template', name: 'venue_booking_request', vars: [size, day, time, `${timeLabel(d.windowFrom, off)} to ${timeLabel(d.windowTo, off)}`, name], buttonPayloads: buttons };
      case 'venue_hold_request':
        return { type: 'template', name: 'venue_hold_request', vars: [size, day, time, timeLabel(b.hold?.confirmBy ?? d.slot, off), name], buttonPayloads: buttons };
      case 'venue_booking_followup':
        return { type: 'template', name: 'venue_booking_followup', vars: [size, day, time, name], buttonPayloads: buttons };
      case 'venue_booking_closed': {
        const c = b.confirmed ?? { slot: d.slot, partySize: d.partySize };
        return { type: 'template', name: 'venue_booking_closed', vars: [String(c.partySize), dayLabel(c.slot, off), timeLabel(c.slot, off)] };
      }
      default:
        throw new Error(`invariant: a template send without a template (${a.step})`);
    }
  }

  const confirmed = b.confirmed ?? { slot: d.slot, partySize: d.partySize };
  switch (a.step) {
    case 'clarify':
      return text(`Just to be sure: can you take ${table(d.slot, d.partySize)}, name ${name}? Please reply Yes or No.`);
    case 'answer':
      return text(answerText(b, ctx.asks ?? []));
    case 'organiser_answer':
      return text(`The guest says: ${(ctx.organiserText ?? '').trim()}`);
    case 'counter_accept': {
      const c = b.counter!;
      return text(`Yes please: ${table(c.slot, c.partySize)} works for the guest. Name: ${name}. Please confirm.`);
    }
    case 'counter_decline':
      return text(`Thank you. The other time does not work for the guest, so no table is needed.`);
    case 'counter_release':
      return text(`The guest could not confirm the other time in time, so please release it. Thank you.`);
    case 'closing':
      return text(`The guest no longer needs ${table(d.slot, d.partySize)}. Thank you, no reply is needed.`);
    case 'cancel':
      return text(`Sorry, the guest has to cancel ${table(confirmed.slot, confirmed.partySize)}, name ${name}. Thank you.`);
    case 'hold_release':
      return text(`Please release ${table(d.slot, d.partySize)} you held for ${name}. Thank you for holding it.`);
    case 'hold_confirm':
      return text(`The guest confirms ${table(d.slot, d.partySize)} you are holding, name ${name}. See you then.`);
    case 'change': {
      const ask = b.openAsk?.key === a.key ? b.openAsk : null;
      const slot = ask?.slot ?? confirmed.slot;
      const n = ask?.partySize ?? confirmed.partySize;
      return text(`Could you change the booking for ${name} to ${n} people at ${timeLabel(slot, off)} on ${dayLabel(slot, off)}? Please reply Yes or No.`);
    }
    case 'running_late':
      return text(`The guest is running about ${ctx.minutes ?? 30} minutes late for ${table(confirmed.slot, confirmed.partySize)}, name ${name}. Can you keep the table? Please reply Yes or No.`);
    case 'size_change_small':
      // plan/12 1.4: never produced by the machine any more.
      throw new Error('invariant: a head-count change of 1 is never sent');
    case 'request':
    case 'followup':
      throw new Error(`invariant: ${a.step} is a template`);
  }
}

/** Answers a venue's question from the approved details only (8.5 NEEDS_INFO). */
function answerText(b: Booking, asks: InfoField[]): string {
  const d = b.details;
  const off = b.utcOffsetMinutes;
  const parts: string[] = [];
  for (const f of asks.length ? asks : (['name'] as InfoField[])) {
    if (f === 'name') parts.push(`The name is ${d.tableName}.`);
    if (f === 'party_size') parts.push(`We are ${d.partySize} people.`);
    if (f === 'time') parts.push(`The time is ${timeLabel(d.slot, off)}.`);
    if (f === 'date') parts.push(`The day is ${dayLabel(d.slot, off)}.`);
    if (f === 'occasion') parts.push(d.notes ? `The guest's note: ${d.notes}` : 'No special occasion.');
    // The note itself, not a pointer to a note that may not have been sent (r1 finding 11). The same line for an
    // occasion and a diet question is said once.
    if (f === 'diet_counts') parts.push(d.notes ? `The guest's note: ${d.notes}` : 'No special diet needs.');
  }
  return `Thank you for asking. ${[...new Set(parts)].join(' ')} The table is for ${d.partySize} on ${dayLabel(d.slot, off)} at ${timeLabel(d.slot, off)}.`;
}
