import { randomBytes } from 'node:crypto';
import type { BookingEvent } from '../clients/tilly.js';
import type { OutboundMessage } from '../send/messages.js';
import type { BookingRequest } from '../store/state.js';
import { copy } from '../templates/copy.js';
import { formatDay, formatTime, HOUR } from '../util/clock.js';
import type { DeskItem } from './desk.js';
import { encodeVenueTap } from './payload.js';
import type { VenueReading } from './reader.js';

/**
 * Turns a reading into a booking update. Pure: it takes a booking and a reading and returns the
 * updated booking, what to tell Tilly, what the desk must look at and what to say to the venue.
 * It sends nothing and calls nothing. The caller saves the booking and sends the message.
 *
 * Rules that hold here (docs/product/07, plan 03 8.5, B22 flows/venue.ts):
 *  - Only a tap on Yes confirms, and only the Yes on the message that asked for the time now on
 *    offer. Typed text, even a clear yes, restates the booking with buttons once.
 *  - A reply that cannot be read with confidence goes to the desk. It never confirms.
 *  - Another time is always a counter-offer for the organiser's tap, never accepted here.
 *  - The agent never agrees to a deposit or any money ask.
 *  - After a venue's yes, a typed reply never changes the booking: a person looks.
 *  - At most 6 messages to a venue per booking; a seventh needs the desk.
 */

/** Mirrors BOOKING_RULES in flows/venue.ts (a test keeps them equal; importing it would pull in the sender). */
export const HARD_STOP_BEFORE_SLOT_MS = 2 * HOUR;
export const MAX_MESSAGES_PER_BOOKING = 6;
/** At most 2 rounds of questions answered from the approved details, then a person (plan 03, 8.5). */
export const MAX_ANSWER_ROUNDS = 2;

const AI = "Tilly (Tonightly's AI booking assistant)";

export type BookingUpdate =
  | { kind: 'confirmed'; slot: Date; code: string }
  | { kind: 'declined' }
  | { kind: 'counter_offered'; time: Date; confidence: number }
  | { kind: 'asked_for_time' }
  | { kind: 'asked_to_tap' }
  | { kind: 'answered_from_details'; topic: 'party_size' | 'time' | 'name' }
  | { kind: 'waiting' }
  | { kind: 'sent_to_desk'; reason: string }
  | { kind: 'deposit_asked' }
  | { kind: 'stop' }
  | { kind: 'late_reply'; reason: 'booking_ended' | 'not_requested_yet' }
  | { kind: 'still_on' }
  | { kind: 'venue_cancelled' }
  | { kind: 'venue_wants_other_time'; time?: Date }
  | { kind: 'change_accepted' }
  | { kind: 'change_declined' }
  | { kind: 'cancel_acknowledged' };

export interface VenueMessage {
  /** Caller sends this through the sender, to the booking's venue number. Never sent from here. */
  message: OutboundMessage;
  purpose: string;
  /** The one thank-you that ends a booking may go out even at the 6-message cap. */
  closing: boolean;
  /** For a message with a Yes button: the booking time it asks about. The sender records `asked[messageId]`. */
  asks?: Date;
}

/** Which message to the group the caller owes (flows/notify.ts), if any. */
export type GroupNotice = { kind: 'confirmed' } | { kind: 'declined' } | { kind: 'counter_offer'; offered: Date } | { kind: 'venue_cancelled' } | { kind: 'change_declined' };

export interface VenueOutcome {
  booking: BookingRequest;
  update: BookingUpdate;
  events: BookingEvent[];
  desk?: Omit<DeskItem, 'id'>;
  venueMessage?: VenueMessage;
  notify?: GroupNotice;
}

export interface ApplyOptions {
  now: Date;
  timeZone: string;
  /** The id of the message of ours the venue answered (WhatsApp's context id), if it said. */
  replyTo?: string;
  /** Booking codes, injectable for tests. */
  newCode?: () => string;
}

const OPEN_STATES = ['sent', 'followed_up', 'awaiting_time', 'awaiting_confirm', 'counter_accepted'] as const;
const ENDED_STATES = ['confirmed', 'declined', 'no_reply', 'closed'] as const;

export function bookingCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return 'TNL-' + [...randomBytes(4)].map((x) => alphabet[x % alphabet.length]).join('');
}

/** The time we are currently asking the venue to agree to, if any. */
function currentProposal(b: BookingRequest): Date | undefined {
  if (b.state === 'counter_accepted') return b.counter;
  if (b.state === 'sent' || b.state === 'followed_up' || b.state === 'awaiting_confirm') return b.slot;
  return undefined;
}

/**
 * Set when the venue has cancelled a confirmed booking and the desk has it. The booking stays `confirmed`
 * (not `needs_human`) so the plan guard in flows/venue.ts does not count it as open: the organiser can book
 * the next place at once (plan 03, 8.6). Later taps and words check this marker and go to the desk.
 */
export type VenueCancelMarker = { venueCancelled?: boolean };
export function isVenueCancelled(b: BookingRequest): boolean {
  return b.state === 'confirmed' && (b as BookingRequest & VenueCancelMarker).venueCancelled === true;
}

function clone(b: BookingRequest): BookingRequest {
  return { ...b, messageIds: [...b.messageIds], asked: { ...b.asked }, offeredToOrganiser: { ...b.offeredToOrganiser } };
}

function text(body: string): OutboundMessage {
  return { type: 'text', body };
}

function tapButtons(body: string, bookingId: string): OutboundMessage {
  return {
    type: 'buttons',
    body,
    buttons: [
      { id: encodeVenueTap({ bookingId, context: 'request', answer: 'yes' }), title: 'Yes' },
      { id: encodeVenueTap({ bookingId, context: 'request', answer: 'no' }), title: 'No' },
      { id: encodeVenueTap({ bookingId, context: 'request', answer: 'alt' }), title: 'Another time' },
    ],
  };
}

export function deskSummary(r: VenueReading): DeskItem['reading'] {
  return {
    source: r.source,
    context: r.context,
    answer: r.answer,
    confidence: r.confidence,
    ...(r.topic ? { topic: r.topic } : {}),
    ...(r.reason ? { reason: r.reason } : {}),
    ...(r.time ? { time: r.time.toISOString() } : {}),
  };
}

/** What we say from the approved details only: size, day, time and the guest's first name. */
function detailsAnswer(b: BookingRequest, tz: string): string {
  return `${AI}: the table is for ${b.partySize} on ${formatDay(b.slot, tz)} at ${formatTime(b.slot, tz)}, guest name ${b.guestFirstName}. Anything else, a Tonightly team member will pick up.`;
}

export function applyVenueReply(booking: BookingRequest, reading: VenueReading, opts: ApplyOptions): VenueOutcome {
  const b = clone(booking);
  const { now } = opts;
  const tz = opts.timeZone;
  const events: BookingEvent[] = [];
  const out = (update: BookingUpdate, extra: Partial<Omit<VenueOutcome, 'booking' | 'update' | 'events'>> = {}): VenueOutcome => ({ booking: b, update, events, ...extra });

  const deskItem = (reason: string, priority: DeskItem['priority'] = 'normal'): Omit<DeskItem, 'id'> => ({
    bookingId: b.bookingId,
    venueId: b.venueId,
    at: now,
    reason,
    priority,
    reading: deskSummary(reading),
    quote: reading.quote,
  });

  /** A message to the venue, unless the cap is reached (then a person takes over instead). */
  const capped = (closing: boolean) => !closing && b.messagesToVenue >= MAX_MESSAGES_PER_BOOKING;
  const say = (message: OutboundMessage, purpose: string, closing = false, asks?: Date): VenueMessage => ({ message, purpose, closing, ...(asks ? { asks } : {}) });
  const handed = () => say(text(copy.venueHandedToHuman), 'booking_handover');

  const touch = () => {
    b.lastActivityAt = now;
    b.venueRepliedAt = now;
  };

  /** Send the booking to the desk. Moves an open booking to `needs_human`; a confirmed one stays confirmed. */
  const toDesk = (reason: string, priority: DeskItem['priority'] = 'normal', update?: BookingUpdate): VenueOutcome => {
    const ended = (ENDED_STATES as readonly string[]).includes(b.state);
    if (b.state === 'confirmed') {
      events.push({ type: 'needs_human', bookingId: b.bookingId, at: now, reason }); // stays confirmed until a person decides
    } else if (!ended && b.state !== 'needs_human') {
      b.state = 'needs_human';
      events.push({ type: 'needs_human', bookingId: b.bookingId, at: now, reason });
    }
    const message = capped(false) ? undefined : handed();
    return out(update ?? { kind: 'sent_to_desk', reason }, { desk: deskItem(reason, priority), ...(message ? { venueMessage: message } : {}) });
  };

  if (reading.answer === 'stop') {
    // The STOP itself (opt-out record, consent, closing every open booking) is flows/venue.ts's job.
    return out({ kind: 'stop' });
  }

  // A venue cancel is with the desk already: any later tap or word goes there, with no second notice.
  if (isVenueCancelled(b) && reading.context !== 'cancel') return withDeskAlready();

  switch (reading.context) {
    case 'request':
      return applyRequest();
    case 'reminder':
      return applyReminder();
    case 'change':
      return applyChange();
    case 'cancel':
      return applyCancel();
  }

  // ---------------------------------------------------------------------------------------
  function applyRequest(): VenueOutcome {
    // An older request button tapped after the venue's yes: No and Another time are handled as on a reminder.
    if (b.state === 'confirmed' && reading.source === 'button' && (reading.answer === 'no' || reading.answer === 'other_time')) return applyReminder();
    if ((ENDED_STATES as readonly string[]).includes(b.state)) {
      return out({ kind: 'late_reply', reason: 'booking_ended' }, { venueMessage: say(text(copy.venueClosed), 'venue_reply', true) });
    }
    if (b.state === 'queued') {
      return out({ kind: 'late_reply', reason: 'not_requested_yet' }, { venueMessage: say(text(copy.venueNoBooking), 'venue_reply', true) });
    }
    if (b.state === 'needs_human') {
      // The desk already has it: pass the new words on, say nothing.
      touch();
      return out({ kind: 'sent_to_desk', reason: 'venue wrote again while the desk handles the booking' }, { desk: deskItem('venue wrote again while the desk handles the booking') });
    }
    if (b.state === 'counter_offered') return applyWhileGuestDecides();
    if (!(OPEN_STATES as readonly string[]).includes(b.state)) return toDesk(`booking is in state ${b.state}`);

    touch();
    switch (reading.answer) {
      case 'yes':
        return reading.source === 'button' ? confirmFromTap() : askToTap();
      case 'yes_unsure':
      case 'ack':
        return askToTap();
      case 'no':
        return decline();
      case 'other_time':
        return reading.needsTime ? askForTime() : counterOffer();
      case 'question':
        return answerOrDesk();
      case 'deposit':
        return toDesk('venue asked for money or a pre-order; the agent never agrees to that', 'urgent', { kind: 'deposit_asked' });
      case 'wait':
        return out({ kind: 'waiting' });
      case 'unclear':
        return toDesk(unclearWhy());
      case 'stop':
        return out({ kind: 'stop' });
    }
  }

  function unclearWhy(): string {
    switch (reading.reason) {
      case 'other_day':
        return 'venue named another day';
      case 'condition':
        return 'venue said yes with a condition attached';
      case 'mixed':
        return 'reply says yes and no, or a different size, or a time we cannot read';
      case 'not_text':
        return 'venue sent something that is not text';
      case 'bad_button':
        return 'a button tap we could not match to this booking';
      default:
        return 'reply could not be read with confidence';
    }
  }

  /** A Yes tap confirms only if it answers the message that asked for the time now on offer. */
  function confirmFromTap(): VenueOutcome {
    const askedAt = opts.replyTo !== undefined ? b.asked[opts.replyTo] : undefined;
    const onOffer = currentProposal(b);
    if (askedAt !== undefined && onOffer !== undefined && askedAt === onOffer.getTime()) {
      b.slot = onOffer;
      b.state = 'confirmed';
      b.code = (opts.newCode ?? bookingCode)();
      events.push({ type: 'venue_confirmed', bookingId: b.bookingId, at: now, slot: b.slot, code: b.code });
      return out(
        { kind: 'confirmed', slot: b.slot, code: b.code },
        { venueMessage: say(text(copy.venueThanksConfirmed(b.partySize, formatDay(b.slot, tz), formatTime(b.slot, tz), b.guestFirstName, b.code)), 'booking_thanks', true), notify: { kind: 'confirmed' } },
      );
    }
    // A Yes on an older message, or after the venue asked for another time: restate once, then a person.
    if (b.state === 'awaiting_time' || !onOffer) return toDesk('venue tapped Yes on an older message after asking for another time');
    return askToTap();
  }

  /** Typed text never confirms: restate the exact booking with buttons, once. Then a person. */
  function askToTap(): VenueOutcome {
    // One restate with buttons per booking; a second typed reply instead of a tap goes to a person.
    if (b.state === 'awaiting_confirm' && b.unclearCount >= 1) return toDesk('venue reply unclear twice');
    if (b.state === 'awaiting_time' && b.counter) return toDesk('venue moved away from an accepted counter-offer');
    if (capped(false)) return toDesk('message cap per booking reached');
    b.unclearCount++;
    if (b.state === 'awaiting_time') b.state = 'awaiting_confirm';
    const at = currentProposal(b) ?? b.slot;
    if (b.state !== 'counter_accepted') b.state = 'awaiting_confirm';
    return out(
      { kind: 'asked_to_tap' },
      { venueMessage: say(tapButtons(copy.venueTapToConfirm(b.partySize, formatDay(at, tz), formatTime(at, tz), b.guestFirstName), b.bookingId), 'booking_clarify', false, at) },
    );
  }

  function decline(): VenueOutcome {
    b.state = 'declined';
    events.push({ type: 'venue_declined', bookingId: b.bookingId, at: now });
    return out({ kind: 'declined' }, { venueMessage: say(text(copy.venueThanksDeclined), 'booking_thanks', true), notify: { kind: 'declined' } });
  }

  function askForTime(): VenueOutcome {
    if (capped(false)) return toDesk('message cap per booking reached');
    b.state = 'awaiting_time';
    return out({ kind: 'asked_for_time' }, { venueMessage: say(text(copy.venueAskTime), 'booking_ask_time') });
  }

  function counterOffer(): VenueOutcome {
    const offered = reading.time;
    if (!offered) return toDesk('another time, but no time could be read');
    if (b.state === 'counter_accepted') return toDesk('venue named a new time after the guest accepted its offer');
    if (offered.getTime() - now.getTime() < HARD_STOP_BEFORE_SLOT_MS) return toDesk('venue offered a time that is past or less than 2 hours away');
    if (capped(false)) return toDesk('message cap per booking reached');
    b.state = 'counter_offered';
    b.counter = offered;
    events.push({ type: 'venue_counter_offer', bookingId: b.bookingId, at: now, offered, confidence: reading.confidence });
    return out(
      { kind: 'counter_offered', time: offered, confidence: reading.confidence },
      { venueMessage: say(text(copy.venueConfirmCounter(formatTime(offered, tz), formatDay(offered, tz))), 'booking_counter_ack'), notify: { kind: 'counter_offer', offered } },
    );
  }

  /** A question about size, time or name is answered from the approved details; anything else goes to a person. */
  function answerOrDesk(): VenueOutcome {
    const topic = reading.topic;
    if ((topic === 'party_size' || topic === 'time' || topic === 'name') && b.unclearCount < MAX_ANSWER_ROUNDS && b.state !== 'awaiting_time' && !capped(false)) {
      b.unclearCount++;
      return out({ kind: 'answered_from_details', topic }, { venueMessage: say(text(detailsAnswer(b, tz)), 'booking_answer') });
    }
    return toDesk('venue asked a question we may not answer alone');
  }

  /** The venue's other time is with the guest. A thanks or "ok" needs nothing; a no withdraws it; the rest goes to a person. */
  function applyWhileGuestDecides(): VenueOutcome {
    touch();
    if (reading.answer === 'no') return decline();
    if (reading.answer === 'wait' || reading.answer === 'yes_unsure' || reading.answer === 'ack' || (reading.answer === 'yes' && reading.source === 'text' && reading.confidence < 0.9)) return out({ kind: 'waiting' });
    if (reading.source === 'button' && reading.answer === 'yes') return out({ kind: 'waiting' });
    return toDesk('venue wrote again while the guest was deciding on the other time', reading.answer === 'deposit' ? 'urgent' : 'normal');
  }

  // ---------------------------------------------------------------------------------------
  // After a venue's yes: reminder, change and cancel. A typed reply never changes the booking here.

  /** A venue cancel (or other desk case) is already with the desk: pass the new words on, say nothing, notify no one. */
  function withDeskAlready(): VenueOutcome {
    touch();
    return out({ kind: 'sent_to_desk', reason: 'venue wrote again while the desk handles the booking' }, { desk: deskItem('venue wrote again while the desk handles the booking', 'urgent') });
  }

  function applyReminder(): VenueOutcome {
    if (b.state === 'needs_human') return withDeskAlready();
    if (b.state !== 'confirmed') return toDesk(`reply to a reminder, but the booking is ${b.state}`);
    b.lastActivityAt = now;
    switch (reading.answer) {
      case 'yes':
      case 'yes_unsure':
      case 'ack':
        return out({ kind: 'still_on' });
      case 'wait':
        return out({ kind: 'waiting' });
      case 'no':
        // A typed "no" may be a friendly phrase we misread: the desk looks first, the organiser is told only
        // once a person or a tap confirms it.
        if (reading.source !== 'button') return toDesk('typed "no" after confirming; a person confirms before the organiser is told', 'urgent');
        // A tap on No after its yes: the organiser and the desk hear at once (plan 03, 8.6).
        events.push({ type: 'needs_human', bookingId: b.bookingId, at: now, reason: 'venue cancelled after confirming' });
        // The cancel is with the desk now: later taps and typed words go to the desk, with no second notice. The booking stays confirmed so the plan can book another place.
        (b as BookingRequest & VenueCancelMarker).venueCancelled = true;
        return out(
          { kind: 'venue_cancelled' },
          { desk: deskItem('venue cancelled after confirming', 'urgent'), notify: { kind: 'venue_cancelled' }, ...(capped(false) ? {} : { venueMessage: handed() }) },
        );
      case 'other_time':
        if (reading.needsTime) {
          return out({ kind: 'venue_wants_other_time' }, { desk: deskItem('venue wants another time after confirming; asked which'), ...(capped(false) ? {} : { venueMessage: say(text(copy.venueAskTime), 'booking_ask_time') }) });
        }
        return out({ kind: 'venue_wants_other_time', ...(reading.time ? { time: reading.time } : {}) }, { desk: deskItem('venue wants another time after confirming') });
      case 'question': {
        const topic = reading.topic;
        if ((topic === 'party_size' || topic === 'time' || topic === 'name') && b.unclearCount < MAX_ANSWER_ROUNDS && !capped(false)) {
          b.unclearCount++;
          return out({ kind: 'answered_from_details', topic }, { venueMessage: say(text(detailsAnswer(b, tz)), 'booking_answer') });
        }
        return toDesk('venue asked a question after confirming');
      }
      case 'deposit':
        return toDesk('venue asked for money or a pre-order; the agent never agrees to that', 'urgent', { kind: 'deposit_asked' });
      default:
        return toDesk(unclearWhy());
    }
  }

  function applyChange(): VenueOutcome {
    if (b.state === 'needs_human') return withDeskAlready();
    if (b.state !== 'confirmed') return toDesk(`reply to a change request, but the booking is ${b.state}`);
    b.lastActivityAt = now;
    if (reading.answer === 'wait') return out({ kind: 'waiting' });
    if (reading.source === 'button') {
      if (reading.answer === 'yes') return out({ kind: 'change_accepted' });
      if (reading.answer === 'no') return out({ kind: 'change_declined' }, { notify: { kind: 'change_declined' } });
      if (reading.needsTime) {
        return out({ kind: 'venue_wants_other_time' }, { desk: deskItem('venue wants another time for the change; asked which'), ...(capped(false) ? {} : { venueMessage: say(text(copy.venueAskTime), 'booking_ask_time') }) });
      }
    }
    // Typed replies to a change are read by a person: "no" could mean no to the change or to everything.
    return toDesk(reading.answer === 'deposit' ? 'venue asked for money or a pre-order; the agent never agrees to that' : 'typed reply to a change request', reading.answer === 'deposit' ? 'urgent' : 'normal', reading.answer === 'deposit' ? { kind: 'deposit_asked' } : undefined);
  }

  function applyCancel(): VenueOutcome {
    b.lastActivityAt = now;
    if (reading.answer === 'ack' || reading.answer === 'yes' || reading.answer === 'yes_unsure') return out({ kind: 'cancel_acknowledged' });
    if (reading.answer === 'wait') return out({ kind: 'waiting' });
    return toDesk('venue replied to a cancellation with something other than thanks');
  }
}
