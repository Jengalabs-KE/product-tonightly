import { randomBytes } from 'node:crypto';
import type { PhoneHash } from '../privacy/hash.js';
import { normalisePhone } from '../privacy/redact.js';
import type { OutboundMessage } from '../send/messages.js';
import type { SendResult } from '../send/sender.js';
import { copy, NOTICE_VERSIONS } from '../templates/copy.js';
import { formatDay, formatTime, HOUR, localParts, MINUTE } from '../util/clock.js';
import type { InboundEvent } from '../webhook/parse.js';
import type { FlowContext } from './context.js';
import { notifyBookingConfirmed, notifyBookingDeclined, notifyCounterOffer } from './notify.js';
import { decodePayload, encodePayload, type Payload } from './payloads.js';
import { classifyText } from './scope-guard.js';
import { CONFIRM_THRESHOLD, parseVenueReply } from './venue-reply.js';
import type { BookingRequest, OptInMethod, VenueRecord } from '../store/state.js';

/**
 * Venue side of booking over WhatsApp (docs/product/07, booking agent, "WhatsApp request").
 * - Only venues with a recorded opt-in get messages from our number.
 * - The organiser's tap ("Book") must come before the first message.
 * - Follow-up once after 20 min (30 min outside peak); give up at 45 min; hard stop 2 hours
 *   before the booking time; at most 6 messages to the venue per booking; at most 3 booking
 *   attempts per plan before a human helps.
 * - Venues that have not opted in get nothing from us: the guest gets a wa.me link with the
 *   request pre-written and sends it from their own WhatsApp.
 */
export const BOOKING_RULES = {
  followUpPeakMs: 20 * MINUTE,
  followUpOffPeakMs: 30 * MINUTE,
  giveUpMs: 45 * MINUTE,
  stalledMs: 45 * MINUTE,
  hardStopBeforeSlotMs: 2 * HOUR,
  maxMessagesPerBooking: 6,
  maxAttemptsPerPlan: 3,
} as const;

/** Peak hours in Nairobi (assumption, see README): 11:30–14:30 and 17:30–22:30. */
export function isPeak(at: Date, tz: string): boolean {
  const { hour, minute } = localParts(at, tz);
  const m = hour * 60 + minute;
  return (m >= 690 && m < 870) || (m >= 1050 && m < 1350);
}

export interface VenueOptInInput {
  venueId: string;
  name: string;
  phone: string;
  method: OptInMethod;
  recordedBy: string;
  evidenceRef?: string;
}

export function registerVenueOptIn(ctx: FlowContext, input: VenueOptInInput): VenueRecord {
  const now = ctx.clock.now();
  const phoneHash = ctx.hasher.hash(input.phone);
  ctx.vault.put(phoneHash, normalisePhone(input.phone), now);
  const rec: VenueRecord = {
    venueId: input.venueId,
    name: input.name,
    phoneHash,
    optedIn: true,
    method: input.method,
    recordedAt: now,
    recordedBy: input.recordedBy,
    ...(input.evidenceRef ? { evidenceRef: input.evidenceRef } : {}),
  };
  ctx.venues.upsert(rec);
  ctx.optOut.remove(phoneHash);
  ctx.consent.record({
    subject: phoneHash,
    kind: 'venue_booking_requests',
    granted: true,
    source: input.method === 'venue_claim_flow' ? 'venue_claim_flow' : input.method === 'whatsapp_reply' ? 'whatsapp_reply' : input.method,
    noticeVersion: NOTICE_VERSIONS.venueOptIn,
    at: now,
    recordedBy: input.recordedBy,
    ...(input.evidenceRef ? { evidenceRef: input.evidenceRef } : {}),
  });
  return rec;
}

export interface BookingRequestInput {
  bookingId: string;
  planId: string;
  venueId: string;
  placeName: string;
  /** The venue's public number from place data, used only for the wa.me fallback. */
  venuePublicPhone?: string;
  partySize: number;
  slot: Date;
  windowStart: Date;
  windowEnd: Date;
  guestFirstName: string;
  organiserRef: string;
  /** When the organiser tapped "Book". Required. */
  approvedAt?: Date;
}

export type BookingRequestResult =
  | { route: 'whatsapp'; bookingId: string; messageId: string }
  | { route: 'deeplink'; url: string; text: string; reason: 'venue_not_opted_in' | 'send_failed' }
  | { route: 'refused'; reason: 'needs_organiser_tap' | 'slot_outside_window' | 'too_late' | 'already_open' | 'too_many_attempts' | 'bad_party_size' | 'no_route' };

export async function requestBooking(ctx: FlowContext, input: BookingRequestInput): Promise<BookingRequestResult> {
  const now = ctx.clock.now();
  const tz = ctx.cfg.timeZone;
  if (!input.approvedAt) return { route: 'refused', reason: 'needs_organiser_tap' };
  if (!Number.isInteger(input.partySize) || input.partySize < 1 || input.partySize > 40) return { route: 'refused', reason: 'bad_party_size' };
  if (input.slot < input.windowStart || input.slot > input.windowEnd) return { route: 'refused', reason: 'slot_outside_window' };
  if (input.slot.getTime() - now.getTime() < BOOKING_RULES.hardStopBeforeSlotMs) return { route: 'refused', reason: 'too_late' };
  const forPlan = ctx.bookings.all().filter((b) => b.planId === input.planId);
  if (forPlan.some((b) => ['sent', 'followed_up', 'awaiting_time', 'awaiting_confirm', 'counter_offered', 'counter_accepted'].includes(b.state))) {
    return { route: 'refused', reason: 'already_open' };
  }
  if (forPlan.length >= BOOKING_RULES.maxAttemptsPerPlan) return { route: 'refused', reason: 'too_many_attempts' };

  const fallback = () => (input.venuePublicPhone ? deepLink(input) : null);
  const venue = ctx.venues.get(input.venueId);
  if (!venue || !ctx.venues.isOptedIn(input.venueId) || ctx.optOut.has(venue.phoneHash)) {
    const link = fallback();
    return link ? { route: 'deeplink', ...link, reason: 'venue_not_opted_in' } : { route: 'refused', reason: 'no_route' };
  }

  const msg: OutboundMessage = {
    type: 'template',
    name: 'venue_booking_request',
    vars: [String(input.partySize), formatDay(input.slot, tz), formatTime(input.slot, tz), `${formatTime(input.windowStart, tz)} to ${formatTime(input.windowEnd, tz)}`, input.guestFirstName],
    buttonPayloads: bookingButtons(input.bookingId),
  };
  const r = await ctx.sender.send(venue.phoneHash, msg, { purpose: 'booking_request', bookingId: input.bookingId, planId: input.planId, essential: true });
  if (!r.ok) {
    ctx.logger.warn('booking.request_failed', { bookingId: input.bookingId, reason: r.reason });
    const link = fallback();
    return link ? { route: 'deeplink', ...link, reason: 'send_failed' } : { route: 'refused', reason: 'no_route' };
  }
  const b: BookingRequest = {
    bookingId: input.bookingId,
    planId: input.planId,
    venueId: input.venueId,
    venueHash: venue.phoneHash,
    placeName: input.placeName,
    partySize: input.partySize,
    slot: input.slot,
    windowStart: input.windowStart,
    windowEnd: input.windowEnd,
    guestFirstName: input.guestFirstName,
    organiserRef: input.organiserRef,
    approvedAt: input.approvedAt,
    state: 'sent',
    sentAt: now,
    lastActivityAt: now,
    messagesToVenue: 1,
    unclearCount: 0,
    messageIds: [r.messageId],
  };
  ctx.bookings.put(b);
  await ctx.tilly.bookingEvent({ type: 'request_sent', bookingId: b.bookingId, at: now });
  return { route: 'whatsapp', bookingId: b.bookingId, messageId: r.messageId };
}

function bookingButtons(bookingId: string): string[] {
  return (['yes', 'no', 'alt'] as const).map((answer) => encodePayload({ action: 'bk', bookingId, answer }));
}

function bookingButtonMessage(body: string, bookingId: string): OutboundMessage {
  return {
    type: 'buttons',
    body,
    buttons: [
      { id: encodePayload({ action: 'bk', bookingId, answer: 'yes' }), title: 'Yes' },
      { id: encodePayload({ action: 'bk', bookingId, answer: 'no' }), title: 'No' },
      { id: encodePayload({ action: 'bk', bookingId, answer: 'alt' }), title: 'Another time' },
    ],
  };
}

/** The wa.me link for venues that have not opted in. The guest sends it from their own WhatsApp. */
export function deepLink(input: Pick<BookingRequestInput, 'venuePublicPhone' | 'partySize' | 'slot' | 'windowStart' | 'windowEnd' | 'guestFirstName'>, tz = 'Africa/Nairobi'): { url: string; text: string } {
  const text =
    `Hi, I'd like to book a table for ${input.partySize} on ${formatDay(input.slot, tz)} at ${formatTime(input.slot, tz)} ` +
    `(${formatTime(input.windowStart, tz)} to ${formatTime(input.windowEnd, tz)} also works). Name: ${input.guestFirstName}. Found you on Tonightly.`;
  return { url: `https://wa.me/${normalisePhone(input.venuePublicPhone ?? '')}?text=${encodeURIComponent(text)}`, text };
}

async function sendToVenue(ctx: FlowContext, b: BookingRequest, msg: OutboundMessage, purpose: string): Promise<SendResult | null> {
  if (b.messagesToVenue >= BOOKING_RULES.maxMessagesPerBooking) {
    await handOver(ctx, b, 'message cap per booking reached');
    return null;
  }
  const r = await ctx.sender.send(b.venueHash, msg, { purpose, bookingId: b.bookingId, planId: b.planId, essential: true });
  if (r.ok) {
    b.messagesToVenue++;
    b.messageIds.push(r.messageId);
  }
  return r;
}

async function handOver(ctx: FlowContext, b: BookingRequest, reason: string): Promise<void> {
  if (b.state === 'needs_human') return;
  b.state = 'needs_human';
  b.lastActivityAt = ctx.clock.now();
  await ctx.tilly.bookingEvent({ type: 'needs_human', bookingId: b.bookingId, at: b.lastActivityAt, reason });
}

function bookingCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = randomBytes(4);
  return 'TNL-' + [...bytes].map((x) => alphabet[x % alphabet.length]).join('');
}

async function confirm(ctx: FlowContext, b: BookingRequest): Promise<void> {
  const tz = ctx.cfg.timeZone;
  const now = ctx.clock.now();
  if (b.state === 'counter_accepted' && b.counter) b.slot = b.counter;
  b.state = 'confirmed';
  b.code = bookingCode();
  b.lastActivityAt = now;
  await sendToVenue(ctx, b, { type: 'text', body: copy.venueThanksConfirmed(b.partySize, formatDay(b.slot, tz), formatTime(b.slot, tz), b.guestFirstName, b.code) }, 'booking_thanks');
  await ctx.tilly.bookingEvent({ type: 'venue_confirmed', bookingId: b.bookingId, at: now, slot: b.slot, code: b.code });
  await notifyBookingConfirmed(ctx, b.planId, b.placeName, b.slot, b.partySize, b.code, b.bookingId);
}

async function decline(ctx: FlowContext, b: BookingRequest): Promise<void> {
  const now = ctx.clock.now();
  b.state = 'declined';
  b.lastActivityAt = now;
  await sendToVenue(ctx, b, { type: 'text', body: copy.venueThanksDeclined }, 'booking_thanks');
  await ctx.tilly.bookingEvent({ type: 'venue_declined', bookingId: b.bookingId, at: now });
  await notifyBookingDeclined(ctx, b.planId, b.placeName, b.slot, b.bookingId);
}

async function counterOffer(ctx: FlowContext, b: BookingRequest, offered: Date, confidence: number): Promise<void> {
  const tz = ctx.cfg.timeZone;
  const now = ctx.clock.now();
  b.state = 'counter_offered';
  b.counter = offered;
  b.lastActivityAt = now;
  await sendToVenue(ctx, b, { type: 'text', body: copy.venueConfirmCounter(formatTime(offered, tz), formatDay(offered, tz)) }, 'booking_counter_ack');
  await ctx.tilly.bookingEvent({ type: 'venue_counter_offer', bookingId: b.bookingId, at: now, offered, confidence });
  const r = await notifyCounterOffer(ctx, b.organiserRef, b.placeName, b.slot, offered, b.bookingId, b.planId);
  if (!r.result.ok) ctx.logger.info('booking.counter_offer_not_on_whatsapp', { bookingId: b.bookingId });
}

/** A message from a number in the venue directory. */
export async function handleVenueMessage(ctx: FlowContext, ev: Extract<InboundEvent, { kind: 'message' }>, venue: VenueRecord): Promise<void> {
  const now = ctx.clock.now();
  const reply = (body: string) => ctx.sender.send(venue.phoneHash, { type: 'text', body }, { purpose: 'venue_reply', replyTo: ev.messageId, essential: true, allowOptedOut: true });

  if (ev.content.type === 'text') {
    const intent = classifyText(ev.content.text);
    if (intent.kind === 'stop') return venueStop(ctx, venue, reply);
    if (intent.kind === 'start') {
      registerVenueOptIn(ctx, { venueId: venue.venueId, name: venue.name, phone: ctx.vault.get(venue.phoneHash) ?? '', method: 'whatsapp_reply', recordedBy: 'venue' });
      await reply(copy.venueStarted);
      return;
    }
  }
  if (ctx.optOut.has(venue.phoneHash)) return; // a venue that said STOP gets nothing until START

  let payload: Payload | null = null;
  if (ev.content.type === 'button' || ev.content.type === 'list') payload = decodePayload(ev.content.id);

  if (payload?.action === 'bk') {
    const b = ctx.bookings.get(payload.bookingId);
    if (!b || b.venueHash !== venue.phoneHash || !['sent', 'followed_up', 'awaiting_time', 'awaiting_confirm', 'counter_accepted'].includes(b.state)) {
      await reply(b && b.venueHash === venue.phoneHash ? copy.venueClosed : copy.venueNoBooking);
      return;
    }
    b.venueRepliedAt = now;
    b.lastActivityAt = now;
    if (payload.answer === 'yes') return confirm(ctx, b);
    if (payload.answer === 'no') return decline(ctx, b);
    b.state = 'awaiting_time';
    await sendToVenue(ctx, b, { type: 'text', body: copy.venueAskTime }, 'booking_ask_time');
    return;
  }

  const b = ctx.bookings.openForVenue(venue.phoneHash, ev.replyTo);
  if (!b) {
    await reply(copy.venueNoBooking);
    return;
  }
  if (b.state === 'counter_offered') {
    // We are waiting on the guest; anything the venue adds goes to a human to avoid crossed wires.
    b.lastActivityAt = now;
    return;
  }
  if (ev.content.type !== 'text') {
    await handOver(ctx, b, `venue sent a ${ev.content.type} message`);
    await reply(copy.venueHandedToHuman);
    return;
  }

  b.venueRepliedAt = now;
  b.lastActivityAt = now;
  const parsed = parseVenueReply(ev.content.text, b.state === 'counter_accepted' && b.counter ? b.counter : b.slot, ctx.cfg.timeZone);
  switch (parsed.kind) {
    case 'yes':
      if (parsed.confidence >= CONFIRM_THRESHOLD && b.state !== 'awaiting_time') return confirm(ctx, b);
      return askOnce(ctx, b);
    case 'no':
      return decline(ctx, b);
    case 'counter':
      if (b.state === 'counter_accepted') return askOnce(ctx, b);
      return counterOffer(ctx, b, parsed.time, parsed.confidence);
    case 'wait':
      return;
    case 'unclear':
      if (parsed.reason === 'other_day') {
        await handOver(ctx, b, 'venue offered another day');
        await sendToVenue(ctx, b, { type: 'text', body: copy.venueHandedToHuman }, 'booking_handover');
        return;
      }
      return askOnce(ctx, b);
  }
}

/** Ask the venue once to tap a clear answer; after that, a human takes over. */
async function askOnce(ctx: FlowContext, b: BookingRequest): Promise<void> {
  if (b.unclearCount >= 1) {
    await handOver(ctx, b, 'venue reply unclear twice');
    await sendToVenue(ctx, b, { type: 'text', body: copy.venueHandedToHuman }, 'booking_handover');
    return;
  }
  b.unclearCount++;
  if (b.state !== 'counter_accepted') b.state = 'awaiting_confirm';
  await sendToVenue(ctx, b, bookingButtonMessage(copy.venueConfirmUnclear, b.bookingId), 'booking_clarify');
}

async function venueStop(ctx: FlowContext, venue: VenueRecord, reply: (body: string) => Promise<SendResult>): Promise<void> {
  const now = ctx.clock.now();
  venue.optedIn = false;
  venue.revokedAt = now;
  ctx.venues.upsert(venue);
  ctx.optOut.add(venue.phoneHash, now);
  ctx.consent.record({ subject: venue.phoneHash, kind: 'venue_booking_requests', granted: false, source: 'whatsapp_reply', noticeVersion: NOTICE_VERSIONS.stop, at: now });
  const closed: string[] = [];
  for (const b of ctx.bookings.open().filter((x) => x.venueHash === venue.phoneHash)) {
    b.state = 'closed';
    b.lastActivityAt = now;
    closed.push(b.bookingId);
  }
  await reply(copy.venueStopped);
  await ctx.tilly.bookingEvent({ type: 'venue_opted_out', venueId: venue.venueId, at: now, closedBookings: closed });
}

/** Organiser's answer to a counter-offer (tap on "Take it" / "Find another"). */
export async function handleCounterDecision(ctx: FlowContext, who: PhoneHash, bookingId: string, answer: 'accept' | 'decline', replyTo: string): Promise<void> {
  const now = ctx.clock.now();
  const tz = ctx.cfg.timeZone;
  const b = ctx.bookings.get(bookingId);
  const say = (body: string) => ctx.sender.send(who, { type: 'text', body }, { purpose: 'counter_reply', replyTo, essential: true });
  if (!b || ctx.contacts.resolve(b.organiserRef) !== who) {
    await say(copy.counterNotYours);
    return;
  }
  if (b.state !== 'counter_offered' || !b.counter) {
    await say(copy.counterGone);
    return;
  }
  const byMemberRef = b.organiserRef;
  if (answer === 'accept') {
    b.state = 'counter_accepted';
    b.lastActivityAt = now;
    b.unclearCount = 0;
    await say(copy.counterAccepted);
    await ctx.tilly.bookingEvent({ type: 'counter_accepted', bookingId, at: now, byMemberRef });
    await sendToVenue(ctx, b, bookingButtonMessage(copy.venueCounterAccepted(formatTime(b.counter, tz), formatDay(b.counter, tz), b.partySize, b.guestFirstName), bookingId), 'booking_counter_accept');
    return;
  }
  b.state = 'closed';
  b.lastActivityAt = now;
  await say(copy.counterDeclined);
  await ctx.tilly.bookingEvent({ type: 'counter_declined', bookingId, at: now, byMemberRef });
  await sendToVenue(ctx, b, { type: 'text', body: copy.venueClosed }, 'booking_closed');
}

/** Timers: follow-up, give up, stalled, hard stop. Call every minute. */
export async function bookingTick(ctx: FlowContext): Promise<void> {
  const now = ctx.clock.now();
  const tz = ctx.cfg.timeZone;
  for (const b of ctx.bookings.open()) {
    if (b.slot.getTime() - now.getTime() <= BOOKING_RULES.hardStopBeforeSlotMs) {
      b.state = 'closed';
      b.lastActivityAt = now;
      await ctx.tilly.bookingEvent({ type: 'venue_no_reply', bookingId: b.bookingId, at: now, stage: 'hard_stop' });
      continue;
    }
    const noReplyYet = !b.venueRepliedAt && (b.state === 'sent' || b.state === 'followed_up');
    if (noReplyYet) {
      const elapsed = now.getTime() - b.sentAt.getTime();
      if (elapsed >= BOOKING_RULES.giveUpMs) {
        b.state = 'no_reply';
        b.lastActivityAt = now;
        await ctx.tilly.bookingEvent({ type: 'venue_no_reply', bookingId: b.bookingId, at: now, stage: 'gave_up' });
        continue;
      }
      const followAfter = isPeak(b.sentAt, tz) ? BOOKING_RULES.followUpPeakMs : BOOKING_RULES.followUpOffPeakMs;
      if (b.state === 'sent' && elapsed >= followAfter) {
        const r = await sendToVenue(
          ctx,
          b,
          {
            type: 'template',
            name: 'venue_booking_followup',
            vars: [String(b.partySize), formatDay(b.slot, tz), formatTime(b.slot, tz), b.guestFirstName],
            buttonPayloads: bookingButtons(b.bookingId),
          },
          'booking_followup',
        );
        if (r?.ok) {
          b.state = 'followed_up';
          b.followedUpAt = now;
          await ctx.tilly.bookingEvent({ type: 'venue_followed_up', bookingId: b.bookingId, at: now });
        }
      }
      continue;
    }
    if (now.getTime() - b.lastActivityAt.getTime() >= BOOKING_RULES.stalledMs) {
      await handOver(ctx, b, `no progress for 45 minutes (${b.state})`);
    }
  }
}

/** A booking message failed to deliver (status webhook). */
export async function bookingDeliveryFailed(ctx: FlowContext, messageId: string, errorCodes: number[]): Promise<void> {
  const b = ctx.bookings.byMessage(messageId);
  if (!b || !['sent', 'followed_up', 'awaiting_time', 'awaiting_confirm', 'counter_accepted'].includes(b.state)) return;
  await ctx.tilly.bookingEvent({ type: 'delivery_failed', bookingId: b.bookingId, at: ctx.clock.now(), errorCodes });
  await handOver(ctx, b, `message to venue failed (${errorCodes.join(', ') || 'no code'})`);
}
