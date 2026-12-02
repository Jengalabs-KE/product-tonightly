import type { FlowContext } from '../flows/context.js';
import type { PhoneHash } from '../privacy/hash.js';
import type { BookingRequest } from '../store/state.js';
import type { InboundEvent } from '../webhook/parse.js';
import { type BookingUpdate, applyVenueReply, isVenueCancelled, deskSummary, type GroupNotice, type VenueMessage, type VenueOutcome } from './apply.js';
import { type DeskItem, type DeskQueue } from './desk.js';
import { decodeVenueTap, type ReplyContext, type VenueTap } from './payload.js';
import { readVenueReply, type VenueReading } from './reader.js';

/**
 * Reads one inbound message from a venue and updates its booking. The only part of the venue side
 * that touches stores. Note what the context type leaves out: no sender, no Graph transport. This
 * code cannot send; it hands back the message to send (`venueMessage`) and the group notice owed
 * (`notify`), and the caller sends them through the sender.
 *
 * Who may answer: only the number recorded for the venue the booking is with. A reply from any
 * other number is ignored and logged (the log holds a hash of the number, never the number).
 */
export type VenueReplyContext = Pick<FlowContext, 'cfg' | 'clock' | 'logger' | 'hasher' | 'optOut' | 'venues' | 'bookings' | 'tilly'> & {
  desk: DeskQueue;
  /**
   * Which of our messages a typed reply answers, if the host knows (it knows which template each
   * message id was). Without it, a typed reply after a venue's yes is read as a reply to the reminder.
   */
  messageContext?: (bookingId: string, replyTo: string | undefined) => ReplyContext | undefined;
};

export type IgnoredReason =
  | 'not_a_venue_number' // the number is not in the venue directory
  | 'bad_number'
  | 'venue_opted_out' // the venue said STOP: it gets nothing until START
  | 'unknown_booking' // a tap for a booking we do not hold
  | 'booking_not_this_venues' // a tap or a reply-to for another venue's booking
  | 'no_booking'; // nothing open and nothing confirmed to attach a typed reply to

export type VenueReplyResult =
  | { handled: false; reason: IgnoredReason }
  | {
      handled: true;
      bookingId: string;
      reading: VenueReading;
      update: BookingUpdate;
      /** Send this to the venue (through the sender). Not sent here. */
      venueMessage?: VenueMessage;
      /** The message to the group the caller owes (flows/notify.ts). Not sent here. */
      notify?: GroupNotice;
      desk?: DeskItem;
    };

type MessageEvent = Extract<InboundEvent, { kind: 'message' }>;

function ignore(ctx: VenueReplyContext, ev: MessageEvent, reason: IgnoredReason, from: PhoneHash | undefined, level: 'warn' | 'info' = 'warn'): VenueReplyResult {
  ctx.logger[level]('venue.reply_ignored', { reason, from, messageId: ev.messageId, replyTo: ev.replyTo });
  return { handled: false, reason };
}

const ONE_DAY_MS = 24 * 60 * 60_000;

export async function handleVenueReply(ctx: VenueReplyContext, ev: MessageEvent): Promise<VenueReplyResult> {
  let from: PhoneHash;
  try {
    from = ctx.hasher.hash(ev.from);
  } catch {
    return ignore(ctx, ev, 'bad_number', undefined);
  }
  const venue = ctx.venues.byPhone(from);
  if (!venue) return ignore(ctx, ev, 'not_a_venue_number', from);
  if (ctx.optOut.has(from)) return ignore(ctx, ev, 'venue_opted_out', from, 'info');

  const c = ev.content;
  const tap: VenueTap | null = c.type === 'button' || c.type === 'list' ? decodeVenueTap(c.id) : null;
  let booking: BookingRequest | undefined;
  let ambiguous = false;
  if (tap) {
    booking = ctx.bookings.get(tap.bookingId);
    if (!booking) return ignore(ctx, ev, 'unknown_booking', from, 'info');
    if (booking.venueHash !== from) return ignore(ctx, ev, 'booking_not_this_venues', from);
  } else {
    const found = findBookingForText(ctx, from, ev.replyTo);
    if (found === 'other_venue') return ignore(ctx, ev, 'booking_not_this_venues', from);
    if (!found) return ignore(ctx, ev, 'no_booking', from, 'info');
    booking = found.booking;
    ambiguous = found.ambiguous;
  }

  const now = ctx.clock.now();
  const context: ReplyContext = tap?.context ?? defaultContext(ctx, booking, ev.replyTo);
  const slot = booking.state === 'counter_accepted' && booking.counter ? booking.counter : booking.slot;
  const reading = readVenueReply({ content: c, context, slot, partySize: booking.partySize, timeZone: ctx.cfg.timeZone });
  // Several confirmed bookings and nothing says which one: a person looks. Nothing is changed on a guess.
  const outcome = ambiguous
    ? ambiguousOutcome(booking, reading, now)
    : applyVenueReply(booking, reading, { now, timeZone: ctx.cfg.timeZone, ...(ev.replyTo !== undefined ? { replyTo: ev.replyTo } : {}) });

  ctx.bookings.put(outcome.booking);
  for (const e of outcome.events) await ctx.tilly.bookingEvent(e);
  const desk = outcome.desk ? ctx.desk.push(outcome.desk) : undefined;
  ctx.logger.info('venue.reply_read', { bookingId: booking.bookingId, source: reading.source, answer: reading.answer, confidence: reading.confidence, update: outcome.update.kind, desk: desk?.id });

  return {
    handled: true,
    bookingId: booking.bookingId,
    reading,
    update: outcome.update,
    ...(outcome.venueMessage ? { venueMessage: outcome.venueMessage } : {}),
    ...(outcome.notify ? { notify: outcome.notify } : {}),
    ...(desk ? { desk } : {}),
  };
}

function defaultContext(ctx: VenueReplyContext, b: BookingRequest, replyTo: string | undefined): ReplyContext {
  const told = ctx.messageContext?.(b.bookingId, replyTo);
  if (told) return told;
  return b.state === 'confirmed' ? 'reminder' : 'request';
}

/**
 * The booking a typed reply most likely answers. The message it replies to, else the venue's open
 * booking, else one the desk is handling, else the one confirmed booking it can only be about.
 * Several candidates and no way to tell: the most recent goes to the desk, never a guess.
 */
function findBookingForText(ctx: VenueReplyContext, from: PhoneHash, replyTo: string | undefined): { booking: BookingRequest; ambiguous: boolean } | 'other_venue' | undefined {
  if (replyTo) {
    const hit = ctx.bookings.byMessage(replyTo);
    if (hit) return hit.venueHash === from ? { booking: hit, ambiguous: false } : 'other_venue';
  }
  const open = ctx.bookings.openForVenue(from, replyTo);
  if (open) return { booking: open, ambiguous: false };
  const mine = ctx.bookings.all().filter((b) => b.venueHash === from);
  const withDesk = mine.filter((b) => b.state === 'needs_human' || isVenueCancelled(b)).sort(byActivity)[0];
  if (withDesk) return { booking: withDesk, ambiguous: false };
  const now = ctx.clock.now().getTime();
  const confirmed = mine.filter((b) => b.state === 'confirmed' && b.slot.getTime() > now - 3 * 60 * 60_000 && b.slot.getTime() < now + 2 * ONE_DAY_MS).sort(byActivity);
  return confirmed[0] ? { booking: confirmed[0], ambiguous: confirmed.length > 1 } : undefined;
}

function ambiguousOutcome(b: BookingRequest, reading: VenueReading, now: Date): VenueOutcome {
  const reason = 'venue wrote with several confirmed bookings and nothing says which one';
  return {
    booking: b,
    update: { kind: 'sent_to_desk', reason },
    events: [],
    desk: { bookingId: b.bookingId, venueId: b.venueId, at: now, reason, priority: 'normal', reading: deskSummary(reading), quote: reading.quote },
  };
}

function byActivity(a: BookingRequest, b: BookingRequest): number {
  return b.lastActivityAt.getTime() - a.lastActivityAt.getTime();
}
