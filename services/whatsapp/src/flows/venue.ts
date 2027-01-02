import { randomBytes } from 'node:crypto';
import { memberRefFor, type PhoneHash } from '../privacy/hash.js';
import { normalisePhone } from '../privacy/redact.js';
import type { OutboundMessage } from '../send/messages.js';
import { type SendResult, sentMessageId } from '../send/sender.js';
import { checkParam } from '../templates/catalogue.js';
import { copy, NOTICE_VERSIONS } from '../templates/copy.js';
import { formatDay, formatTime, HOUR, localDay, localParts, MINUTE } from '../util/clock.js';
import type { InboundEvent } from '../webhook/parse.js';
import type { FlowContext } from './context.js';
import { notifyBookingConfirmed, notifyBookingDeclined, notifyCounterOffer } from './notify.js';
import { decodePayload, encodePayload, type Payload } from './payloads.js';
import { classifyText } from './scope-guard.js';
import { sentNoEarlier } from '../privacy/optout.js';
import { CONFIRM_THRESHOLD, parseVenueReply } from './venue-reply.js';
import type { BookingRequest, OptInMethod, VenueRecord } from '../store/state.js';

/**
 * Venue side of booking over WhatsApp (docs/product/07, booking agent, "WhatsApp request").
 * - Only venues with a recorded opt-in get messages from our number.
 * - The organiser's tap ("Book") must come before the first message.
 * - Only a tap on Yes confirms. Typed replies are read to route no, other times and waits;
 *   a typed yes gets one message restating the booking with Yes / No / Another time buttons.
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
  tapValidMs: 15 * MINUTE,
} as const;

/** Plan 03, 8.1: requests and follow-ups go to venues only between 09:00 and 21:00 local time. */
export const SENDING_HOURS = { fromMinute: 9 * 60, toMinute: 21 * 60 } as const;

export function inSendingHours(at: Date, tz: string): boolean {
  const { hour, minute } = localParts(at, tz);
  const m = hour * 60 + minute;
  return m >= SENDING_HOURS.fromMinute && m < SENDING_HOURS.toMinute;
}

/** The next 09:00 local time at or after `at` (whole minutes; fixed-offset zones such as Nairobi). */
export function nextSendingStart(at: Date, tz: string): Date {
  const { hour, minute } = localParts(at, tz);
  const m = hour * 60 + minute;
  const wait = m < SENDING_HOURS.fromMinute ? SENDING_HOURS.fromMinute - m : 24 * 60 - m + SENDING_HOURS.fromMinute;
  const startOfMinute = at.getTime() - (at.getTime() % MINUTE);
  return new Date(startOfMinute + wait * MINUTE);
}

/** Thrown when a command is refused for a reason the caller must see (HTTP 409). */
export class RefusedError extends Error {}

/** States that end a booking. Nothing may move a booking out of these. */
const FINAL_STATES = ['confirmed', 'declined', 'no_reply', 'closed'] as const;
function isFinal(b: BookingRequest): boolean {
  return (FINAL_STATES as readonly string[]).includes(b.state);
}

/**
 * Peak for the reply timer (plan 03, 8.3): Thursday to Saturday 17:00–23:00, and any same-day
 * request made after 16:00.
 */
export function isPeak(sentAt: Date, slot: Date, tz: string): boolean {
  const { hour, weekday } = localParts(sentAt, tz);
  if (weekday >= 4 && weekday <= 6 && hour >= 17 && hour < 23) return true;
  return localDay(sentAt, tz) === localDay(slot, tz) && hour >= 16;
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
  // An opt-in never lifts a STOP, whoever records it. Only a START does, and its handler lifts the STOP
  // (when the START was not sent before it) and then calls this.
  if (ctx.optOut.has(phoneHash)) {
    throw new RefusedError('this number sent STOP; only the venue can turn booking requests back on (START from its WhatsApp)');
  }
  ctx.vault.put(phoneHash, normalisePhone(input.phone), now);
  // An ops pause stays: only ops lift it (the venue's START or claim does not).
  const paused = ctx.venues.get(input.venueId)?.paused;
  const rec: VenueRecord = {
    venueId: input.venueId,
    name: input.name,
    phoneHash,
    optedIn: true,
    method: input.method,
    recordedAt: now,
    recordedBy: input.recordedBy,
    ...(input.evidenceRef ? { evidenceRef: input.evidenceRef } : {}),
    ...(paused ? { paused: true } : {}),
  };
  ctx.venues.upsert(rec);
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

/** When a STOP switched requests off: when it was sent, and never later than our own clock. */
function offSince(stopSentAt: Date | undefined, now: Date): Date {
  return stopSentAt && stopSentAt < now ? stopSentAt : now;
}

/**
 * The venue's booking number is one that sent STOP (a claim or booking-number code came from it, or
 * the venue page named it). The STOP stands, for booking
 * requests and plan messages alike, and no consent is recorded. The venue is kept as one that said
 * STOP, so its START turns booking requests on.
 */
export async function registerStoppedVenue(ctx: FlowContext, input: VenueOptInInput): Promise<VenueRecord> {
  const now = ctx.clock.now();
  const paused = ctx.venues.get(input.venueId)?.paused;
  const phoneHash = ctx.hasher.hash(input.phone);
  const rec: VenueRecord = {
    venueId: input.venueId,
    name: input.name,
    phoneHash,
    optedIn: false,
    revokedAt: offSince(ctx.optOut.since(phoneHash), now),
    revokedBy: 'stop',
    method: input.method,
    recordedAt: now,
    recordedBy: input.recordedBy,
    ...(input.evidenceRef ? { evidenceRef: input.evidenceRef } : {}),
    ...(paused ? { paused: true } : {}),
  };
  ctx.venues.upsert(rec);
  // It is off from here on, so a request that is still open at the number it leaves ends, too.
  await tellClosed(ctx, closeOpen(ctx, (b) => b.venueId === rec.venueId));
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
  | { route: 'queued'; bookingId: string; sendAt: Date }
  | { route: 'deeplink'; url: string; text: string; reason: 'venue_not_opted_in' | 'send_failed' }
  | { route: 'refused'; reason: 'needs_organiser_tap' | 'slot_outside_window' | 'too_late' | 'already_open' | 'too_many_attempts' | 'bad_party_size' | 'bad_details' | 'outside_sending_hours' | 'no_route' };

/** Requests being handled right now, so a repeated or parallel command never sends twice. */
const inFlight = new WeakMap<FlowContext, { byBooking: Map<string, Promise<BookingRequestResult>>; plans: Set<string> }>();

function existingResult(b: BookingRequest): BookingRequestResult {
  if (b.state === 'queued') return { route: 'queued', bookingId: b.bookingId, sendAt: b.sendAt ?? b.sentAt };
  return b.messageIds[0] ? { route: 'whatsapp', bookingId: b.bookingId, messageId: b.messageIds[0] } : { route: 'refused', reason: 'already_open' };
}

/**
 * Idempotent by booking id: the same request again (a retry, or two at once) returns the first
 * result and sends nothing more. Only one request per plan is handled at a time.
 */
export function requestBooking(ctx: FlowContext, input: BookingRequestInput): Promise<BookingRequestResult> {
  let state = inFlight.get(ctx);
  if (!state) inFlight.set(ctx, (state = { byBooking: new Map(), plans: new Set() }));
  const running = state.byBooking.get(input.bookingId);
  if (running) return running;
  const existing = ctx.bookings.get(input.bookingId);
  if (existing) return Promise.resolve(existingResult(existing));
  if (state.plans.has(input.planId)) return Promise.resolve({ route: 'refused', reason: 'already_open' });
  const s = state;
  s.plans.add(input.planId);
  const p = requestBookingOnce(ctx, input).finally(() => {
    s.byBooking.delete(input.bookingId);
    s.plans.delete(input.planId);
  });
  s.byBooking.set(input.bookingId, p);
  return p;
}

async function requestBookingOnce(ctx: FlowContext, input: BookingRequestInput): Promise<BookingRequestResult> {
  const now = ctx.clock.now();
  const tz = ctx.cfg.timeZone;
  if (!input.approvedAt || Number.isNaN(input.approvedAt.getTime())) return { route: 'refused', reason: 'needs_organiser_tap' };
  // The tap must be real and recent: not in the future, not older than 15 minutes.
  const tapAge = now.getTime() - input.approvedAt.getTime();
  if (tapAge < -MINUTE || tapAge > BOOKING_RULES.tapValidMs) return { route: 'refused', reason: 'needs_organiser_tap' };
  if (!Number.isInteger(input.partySize) || input.partySize < 1 || input.partySize > 40) return { route: 'refused', reason: 'bad_party_size' };
  // The guest name and place go into messages to the venue and the crew: they must be a plain name.
  if (typeof input.guestFirstName !== 'string' || checkParam('name', input.guestFirstName) || typeof input.placeName !== 'string' || checkParam('label', input.placeName)) {
    return { route: 'refused', reason: 'bad_details' };
  }
  if (input.slot < input.windowStart || input.slot > input.windowEnd) return { route: 'refused', reason: 'slot_outside_window' };
  if (input.slot.getTime() - now.getTime() < BOOKING_RULES.hardStopBeforeSlotMs) return { route: 'refused', reason: 'too_late' };
  const forPlan = ctx.bookings.all().filter((b) => b.planId === input.planId);
  if (forPlan.some((b) => ['queued', 'sent', 'followed_up', 'awaiting_time', 'awaiting_confirm', 'counter_offered', 'counter_accepted', 'needs_human'].includes(b.state))) {
    return { route: 'refused', reason: 'already_open' };
  }
  if (forPlan.length >= BOOKING_RULES.maxAttemptsPerPlan) return { route: 'refused', reason: 'too_many_attempts' };

  const fallback = () => (input.venuePublicPhone ? deepLink(input) : null);
  const venue = ctx.venues.get(input.venueId);
  if (!venue || !ctx.venues.isOptedIn(input.venueId) || ctx.optOut.has(venue.phoneHash)) {
    const link = fallback();
    return link ? { route: 'deeplink', ...link, reason: 'venue_not_opted_in' } : { route: 'refused', reason: 'no_route' };
  }

  if (!inSendingHours(now, tz)) {
    // Outside 09:00–21:00: queue for 9am if that still leaves 2 hours, else the organiser calls.
    const sendAt = nextSendingStart(now, tz);
    if (input.slot.getTime() - sendAt.getTime() < BOOKING_RULES.hardStopBeforeSlotMs) return { route: 'refused', reason: 'outside_sending_hours' };
    const q = newBooking(input, venue.phoneHash, now);
    q.state = 'queued';
    q.sendAt = sendAt;
    ctx.bookings.put(q);
    await ctx.tilly.bookingEvent({ type: 'request_queued', bookingId: q.bookingId, at: now, sendAt });
    return { route: 'queued', bookingId: q.bookingId, sendAt };
  }

  const b = newBooking(input, venue.phoneHash, now);
  const r = await sendRequestTemplate(ctx, b);
  // A retried unit of work finds the request already sent under its key: that counts as sent.
  const sentId = sentMessageId(r);
  if (!sentId && !r.ok && r.reason === 'duplicate') {
    // The key was claimed but its send was never confirmed (a crash mid-send): the venue may have the
    // request. Not a failure and not a second message: a person checks.
    b.state = 'needs_human';
    ctx.bookings.put(b);
    await ctx.tilly.bookingEvent({ type: 'needs_human', bookingId: b.bookingId, at: now, reason: 'request may have gone out before a restart; check with the venue' });
    return { route: 'refused', reason: 'already_open' };
  }
  if (!r.ok && r.reason === 'later') {
    // Another venue on this number just switched off. This one is still on: the request goes as soon as that is done.
    b.state = 'queued';
    b.sendAt = now;
    ctx.bookings.put(b);
    await ctx.tilly.bookingEvent({ type: 'request_queued', bookingId: b.bookingId, at: now, sendAt: now });
    return { route: 'queued', bookingId: b.bookingId, sendAt: now };
  }
  if (!sentId) {
    ctx.logger.warn('booking.request_failed', { bookingId: input.bookingId, reason: r.ok ? 'unknown' : r.reason });
    const link = fallback();
    return link ? { route: 'deeplink', ...link, reason: 'send_failed' } : { route: 'refused', reason: 'no_route' };
  }
  b.messageIds.push(sentId);
  b.asked[sentId] = input.slot.getTime();
  ctx.bookings.put(b);
  await ctx.tilly.bookingEvent({ type: 'request_sent', bookingId: b.bookingId, at: now });
  return { route: 'whatsapp', bookingId: b.bookingId, messageId: sentId };
}

function newBooking(input: BookingRequestInput, venueHash: PhoneHash, now: Date): BookingRequest {
  return {
    bookingId: input.bookingId,
    planId: input.planId,
    venueId: input.venueId,
    venueHash,
    placeName: input.placeName,
    partySize: input.partySize,
    slot: input.slot,
    windowStart: input.windowStart,
    windowEnd: input.windowEnd,
    guestFirstName: input.guestFirstName,
    organiserRef: input.organiserRef,
    approvedAt: input.approvedAt!,
    state: 'sent',
    sentAt: now,
    lastActivityAt: now,
    messagesToVenue: 1,
    unclearCount: 0,
    messageIds: [],
    asked: {},
    offeredToOrganiser: {},
  };
}

/** `before`: the number it would have gone to at an earlier try. */
async function sendRequestTemplate(ctx: FlowContext, b: BookingRequest, before: PhoneHash = b.venueHash): Promise<SendResult> {
  const tz = ctx.cfg.timeZone;
  const msg: OutboundMessage = {
    type: 'template',
    name: 'venue_booking_request',
    vars: [String(b.partySize), formatDay(b.slot, tz), formatTime(b.slot, tz), `${formatTime(b.windowStart, tz)} to ${formatTime(b.windowEnd, tz)}`, b.guestFirstName],
    buttonPayloads: bookingButtons(b.bookingId),
  };
  const r = await ctx.sender.send(b.venueHash, msg, { purpose: 'booking_request', bookingId: b.bookingId, planId: b.planId, venueId: b.venueId, essential: true, idempotencyKey: `bk:${b.bookingId}:request`, line: 'venue' });
  // It went out at an earlier try that was not saved: the number that has it stays, also when the venue has moved since.
  if (!r.ok && r.reason === 'duplicate') b.venueHash = (r.messageId ? ctx.statuses.get(r.messageId)?.to : undefined) ?? before;
  return r;
}

/** A queued request at or after 9am: send it if the venue is still opted in and there is time. */
async function sendQueued(ctx: FlowContext, b: BookingRequest, now: Date): Promise<void> {
  if (b.slot.getTime() - now.getTime() < BOOKING_RULES.hardStopBeforeSlotMs) {
    b.state = 'closed';
    b.lastActivityAt = now;
    await ctx.tilly.bookingEvent({ type: 'venue_no_reply', bookingId: b.bookingId, at: now, stage: 'hard_stop' });
    return;
  }
  if (!b.sendAt || now < b.sendAt || !inSendingHours(now, ctx.cfg.timeZone)) return;
  const venue = ctx.venues.get(b.venueId);
  // Nobody has it yet, so it goes to the number the venue has now. If somebody does after all, `sendRequestTemplate` finds out.
  const before = b.venueHash;
  if (venue) b.venueHash = venue.phoneHash;
  if (!venue || !ctx.venues.isOptedIn(b.venueId) || ctx.optOut.has(b.venueHash)) {
    b.state = 'closed';
    b.lastActivityAt = now;
    await ctx.tilly.bookingEvent({ type: 'needs_human', bookingId: b.bookingId, at: now, reason: 'venue is no longer opted in; queued request not sent' });
    return;
  }
  b.state = 'sent'; // claimed before the await, so a second tick cannot send it again
  const r = await sendRequestTemplate(ctx, b, before);
  const sentId = sentMessageId(r);
  if (!sentId && !r.ok && r.reason === 'duplicate') {
    b.lastActivityAt = now;
    await handOver(ctx, b, 'queued request may have gone out before a restart; check with the venue');
    return;
  }
  if (!r.ok && r.reason === 'later') {
    b.state = 'queued'; // held for another venue's off on this number: the next tick tries again
    return;
  }
  if (!sentId) {
    b.state = 'closed';
    b.lastActivityAt = now;
    await ctx.tilly.bookingEvent({ type: 'delivery_failed', bookingId: b.bookingId, at: now, errorCodes: !r.ok && r.errorCode !== undefined ? [r.errorCode] : [] });
    return;
  }
  b.sentAt = now;
  b.lastActivityAt = now;
  b.messageIds.push(sentId);
  b.asked[sentId] = b.slot.getTime();
  await ctx.tilly.bookingEvent({ type: 'request_sent', bookingId: b.bookingId, at: now });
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
    `(${formatTime(input.windowStart, tz)} to ${formatTime(input.windowEnd, tz)} also works). Name: ${input.guestFirstName}. Found you on Plansy.`;
  return { url: `https://wa.me/${normalisePhone(input.venuePublicPhone ?? '')}?text=${encodeURIComponent(text)}`, text };
}

/**
 * Every message to the venue for a booking goes through here, to keep the 6-message cap.
 * `closing` is the one thank-you that ends a booking (confirmed, declined, closed): it may go
 * out even at the cap, so the venue always gets the booking code.
 */
async function sendToVenue(ctx: FlowContext, b: BookingRequest, msg: OutboundMessage, purpose: string, closing = false, asks?: Date, again = false): Promise<SendResult | null> {
  if (!closing && b.messagesToVenue >= BOOKING_RULES.maxMessagesPerBooking) {
    await handOver(ctx, b, 'message cap per booking reached');
    return null;
  }
  // What already waits goes first.
  const wait = () => void (b.later ??= []).push({ msg, purpose, closing, ...(asks ? { asks: asks.getTime() } : {}) });
  if (b.later?.length && !again) {
    wait();
    return null;
  }
  const r = await ctx.sender.send(b.venueHash, msg, { purpose, bookingId: b.bookingId, planId: b.planId, venueId: b.venueId, essential: true, idempotencyKey: `bk:${b.bookingId}:${purpose}:${b.messagesToVenue}`, line: 'venue' });
  const sentId = sentMessageId(r);
  if (sentId) {
    b.messagesToVenue++;
    b.messageIds.push(sentId);
    if (asks) b.asked[sentId] = asks.getTime();
    // A message already sent by a unit of work that was retried counts as sent.
    if (!r.ok) return { ok: true, messageId: sentId, costUsd: 0, attempts: 0 };
  }
  // Held for another venue's off on this number: kept with the booking. The follow-up has a timer that tries again.
  if (!again && !r.ok && r.reason === 'later' && purpose !== 'booking_followup') wait();
  return r;
}

/** Sends what waited for another venue's off, in its order. Nothing goes to a venue that is off itself, or after the night. */
async function sendWaiting(ctx: FlowContext, b: BookingRequest, now: Date): Promise<void> {
  while (b.later?.length) {
    const { msg, purpose, closing, asks } = b.later[0]!;
    const over = b.slot < now || !ctx.venues.get(b.venueId)?.optedIn || ctx.optOut.has(b.venueHash);
    if (!over && msg.type === 'template' && !inSendingHours(now, ctx.cfg.timeZone)) return;
    if (!over && (closing || !isFinal(b))) {
      const r = await sendToVenue(ctx, b, msg, purpose, closing, asks !== undefined ? new Date(asks) : undefined, true);
      if (r && !r.ok && r.reason === 'later') return;
    }
    b.later.shift();
  }
  delete b.later;
}

async function handOver(ctx: FlowContext, b: BookingRequest, reason: string): Promise<void> {
  if (b.state === 'needs_human' || isFinal(b)) return;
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
  const at = currentProposal(b);
  if (at) b.slot = at;
  b.state = 'confirmed';
  b.code = bookingCode();
  b.lastActivityAt = now;
  await sendToVenue(ctx, b, { type: 'text', body: copy.venueThanksConfirmed(b.partySize, formatDay(b.slot, tz), formatTime(b.slot, tz), b.guestFirstName, b.code) }, 'booking_thanks', true);
  await ctx.tilly.bookingEvent({ type: 'venue_confirmed', bookingId: b.bookingId, at: now, slot: b.slot, code: b.code });
  await notifyBookingConfirmed(ctx, b.planId, b.placeName, b.slot, b.partySize, b.code, b.bookingId);
}

async function decline(ctx: FlowContext, b: BookingRequest): Promise<void> {
  const now = ctx.clock.now();
  b.state = 'declined';
  b.lastActivityAt = now;
  await sendToVenue(ctx, b, { type: 'text', body: copy.venueThanksDeclined }, 'booking_thanks', true);
  await ctx.tilly.bookingEvent({ type: 'venue_declined', bookingId: b.bookingId, at: now });
  await notifyBookingDeclined(ctx, b.planId, b.placeName, b.slot, b.bookingId);
}

async function counterOffer(ctx: FlowContext, b: BookingRequest, offered: Date, confidence: number): Promise<void> {
  const tz = ctx.cfg.timeZone;
  const now = ctx.clock.now();
  if (offered.getTime() - now.getTime() < BOOKING_RULES.hardStopBeforeSlotMs) {
    await handOver(ctx, b, 'venue offered a time that is past or less than 2 hours away');
    await sendToVenue(ctx, b, { type: 'text', body: copy.venueHandedToHuman }, 'booking_handover');
    return;
  }
  b.state = 'counter_offered';
  b.counter = offered;
  b.lastActivityAt = now;
  await sendToVenue(ctx, b, { type: 'text', body: copy.venueConfirmCounter(formatTime(offered, tz), formatDay(offered, tz)) }, 'booking_counter_ack');
  if (b.state !== 'counter_offered') return; // the cap handed it to a human
  await ctx.tilly.bookingEvent({ type: 'venue_counter_offer', bookingId: b.bookingId, at: now, offered, confidence });
  const r = await notifyCounterOffer(ctx, b.organiserRef, b.placeName, b.slot, offered, b.bookingId, b.planId);
  const offerId = 'messageId' in r.result ? sentMessageId(r.result as SendResult) : undefined;
  if (offerId) b.offeredToOrganiser[offerId] = offered.getTime();
  else ctx.logger.info('booking.counter_offer_not_on_whatsapp', { bookingId: b.bookingId });
}

/** A message from a number in the venue directory. */
export async function handleVenueMessage(ctx: FlowContext, ev: Extract<InboundEvent, { kind: 'message' }>, venue: VenueRecord): Promise<void> {
  const now = ctx.clock.now();
  const reply = (body: string) => ctx.sender.send(venue.phoneHash, { type: 'text', body }, { purpose: 'venue_reply', replyTo: ev.messageId, essential: true, allowOptedOut: true, idempotencyKey: `reply:${ev.messageId}`, line: 'venue' });

  if (ev.content.type === 'text') {
    const intent = classifyText(ev.content.text, { venue: true });
    if (intent.kind === 'stop') return venueStop(ctx, venue, ev.at, reply);
    if (intent.kind === 'start') {
      // START undoes the venue's own STOP. Booking requests switched off on the venue page stay off
      // until they are switched on there (the page is where the venue's owner decides).
      // A START that was sent before the STOP and delivered after it changes nothing, also when a later
      // START on the people number has lifted the STOP but not switched requests on.
      const stopped = !venue.optedIn && venue.revokedBy === 'stop';
      if (stopped && venue.revokedAt && !sentNoEarlier(ev.at, venue.revokedAt)) return;
      const offOnPage = !venue.optedIn && !stopped && (venue.revokedBy === 'page' || !ctx.optOut.has(venue.phoneHash));
      if (!ctx.optOut.lift(venue.phoneHash, ev.at)) return;
      if (offOnPage) {
        // The number's own STOP is lifted, but booking requests stay off until the page turns them on.
        await reply(copy.venueOffOnPage);
        return;
      }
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
    if (b && b.venueHash === venue.phoneHash && b.state === 'counter_offered') {
      // We are asking the guest about the venue's other time. A No withdraws it; anything else waits.
      b.lastActivityAt = now;
      if (payload.answer === 'no') return decline(ctx, b);
      if (payload.answer === 'alt') {
        await handOver(ctx, b, 'venue changed its offer while the guest was deciding');
        await sendToVenue(ctx, b, { type: 'text', body: copy.venueHandedToHuman }, 'booking_handover');
      }
      return;
    }
    if (!b || b.venueHash !== venue.phoneHash || !['sent', 'followed_up', 'awaiting_time', 'awaiting_confirm', 'counter_accepted'].includes(b.state)) {
      await reply(b && b.venueHash === venue.phoneHash ? copy.venueClosed : copy.venueNoBooking);
      return;
    }
    b.venueRepliedAt = now;
    b.lastActivityAt = now;
    if (payload.answer === 'yes') {
      // A Yes agrees to the time on the message it answers. It confirms only if that is the
      // time now on offer; otherwise the current time is restated (or, after the venue asked
      // for another time, a human takes over).
      const askedAt = ev.replyTo !== undefined ? b.asked[ev.replyTo] : undefined;
      const onOffer = currentProposal(b);
      if (askedAt !== undefined && onOffer !== undefined && askedAt === onOffer.getTime()) return confirm(ctx, b);
      if (b.state === 'awaiting_time' || !onOffer) {
        await handOver(ctx, b, 'venue tapped Yes on an older message after asking for another time');
        await sendToVenue(ctx, b, { type: 'text', body: copy.venueHandedToHuman }, 'booking_handover');
        return;
      }
      return askOnce(ctx, b);
    }
    if (payload.answer === 'no') return decline(ctx, b);
    b.state = 'awaiting_time';
    await sendToVenue(ctx, b, { type: 'text', body: copy.venueAskTime }, 'booking_ask_time');
    return;
  }

  const b = ctx.bookings.openForVenue(venue.phoneHash, ev.replyTo);
  if (!b) {
    // A booking staff are handling: stay silent and pass it on, never "no open booking".
    const withStaff = ctx.bookings.all().find((x) => x.venueHash === venue.phoneHash && x.state === 'needs_human');
    if (withStaff) {
      withStaff.lastActivityAt = now;
      ctx.logger.info('booking.venue_message_for_staff', { bookingId: withStaff.bookingId });
      await ctx.tilly.bookingEvent({ type: 'needs_human', bookingId: withStaff.bookingId, at: now, reason: 'venue wrote again while staff handle the booking' });
      return;
    }
    await reply(copy.venueNoBooking);
    return;
  }
  if (b.state === 'counter_offered') {
    // We are waiting on the guest. A thanks or "ok" needs nothing; a no withdraws the offer;
    // anything else goes to a human so wires do not cross.
    b.lastActivityAt = now;
    if (ev.content.type !== 'text') return;
    const r = parseVenueReply(ev.content.text, b.counter ?? b.slot, ctx.cfg.timeZone, b.partySize);
    if (r.kind === 'wait' || (r.kind === 'yes' && r.confidence < CONFIRM_THRESHOLD) || /^\s*(thanks|thank you|asante)\b/i.test(ev.content.text)) return;
    if (r.kind === 'no') return decline(ctx, b);
    await handOver(ctx, b, 'venue wrote again while the guest was deciding on the other time');
    await sendToVenue(ctx, b, { type: 'text', body: copy.venueHandedToHuman }, 'booking_handover');
    return;
  }
  if (ev.content.type !== 'text') {
    await handOver(ctx, b, `venue sent a ${ev.content.type} message`);
    await sendToVenue(ctx, b, { type: 'text', body: copy.venueHandedToHuman }, 'booking_handover');
    return;
  }

  b.venueRepliedAt = now;
  b.lastActivityAt = now;
  const parsed = parseVenueReply(ev.content.text, b.state === 'counter_accepted' && b.counter ? b.counter : b.slot, ctx.cfg.timeZone, b.partySize);
  switch (parsed.kind) {
    case 'yes':
      // Typed text never confirms on its own: the booking is restated and the venue taps Yes.
      return askOnce(ctx, b);
    case 'no':
      return decline(ctx, b);
    case 'counter':
      if (b.state === 'counter_accepted') {
        await handOver(ctx, b, 'venue named a new time after the guest accepted its offer');
        await sendToVenue(ctx, b, { type: 'text', body: copy.venueHandedToHuman }, 'booking_handover');
        return;
      }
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

/** The time we are currently asking the venue to agree to, if any. */
function currentProposal(b: BookingRequest): Date | undefined {
  if (b.state === 'counter_accepted') return b.counter;
  if (b.state === 'sent' || b.state === 'followed_up' || b.state === 'awaiting_confirm') return b.slot;
  return undefined;
}

/**
 * Ask the venue once to tap a clear answer, always restating size, day, time and name, so a
 * Yes on this message can only mean that exact booking. After that, a human takes over.
 */
async function askOnce(ctx: FlowContext, b: BookingRequest): Promise<void> {
  if (b.unclearCount >= 1) {
    await handOver(ctx, b, 'venue reply unclear twice');
    await sendToVenue(ctx, b, { type: 'text', body: copy.venueHandedToHuman }, 'booking_handover');
    return;
  }
  if (b.state === 'awaiting_time' && b.counter) {
    // The organiser last chose the venue's other time; never fall back to the first one without them.
    await handOver(ctx, b, 'venue moved away from an accepted counter-offer');
    await sendToVenue(ctx, b, { type: 'text', body: copy.venueHandedToHuman }, 'booking_handover');
    return;
  }
  b.unclearCount++;
  if (b.state === 'awaiting_time') b.state = 'awaiting_confirm';
  const at = currentProposal(b) ?? b.slot;
  if (b.state !== 'counter_accepted') b.state = 'awaiting_confirm';
  const tz = ctx.cfg.timeZone;
  await sendToVenue(ctx, b, bookingButtonMessage(copy.venueTapToConfirm(b.partySize, formatDay(at, tz), formatTime(at, tz), b.guestFirstName), b.bookingId), 'booking_clarify', false, at);
}

/** The latest STOP counts: one delivered late never moves the time back. */
function laterStop(venue: VenueRecord, at: Date): Date {
  return venue.revokedBy === 'stop' && venue.revokedAt && venue.revokedAt > at ? venue.revokedAt : at;
}

/** Ends the open requests a no is about: no reminder and no closing words go for them any more, nor what was held back, also after a START. */
function closeOpen(ctx: FlowContext, about: (b: BookingRequest) => boolean): BookingRequest[] {
  for (const b of ctx.bookings.all().filter(about)) delete b.later;
  const closed = ctx.bookings.open().filter(about);
  for (const b of closed) {
    b.state = 'closed';
    b.lastActivityAt = ctx.clock.now();
  }
  return closed;
}

/** Tilly hears of requests that ended although their venue was off, or has left the number. */
async function tellClosed(ctx: FlowContext, closed: BookingRequest[]): Promise<void> {
  for (const venueId of new Set(closed.map((b) => b.venueId))) {
    await ctx.tilly.bookingEvent({ type: 'venue_opted_out', venueId, at: ctx.clock.now(), closedBookings: closed.filter((b) => b.venueId === venueId).map((b) => b.bookingId) });
  }
}

/** A STOP ends every request that is open at the number it came from, also one of a venue that has left the number. */
export async function closeAtNumber(ctx: FlowContext, who: PhoneHash): Promise<void> {
  await tellClosed(ctx, closeOpen(ctx, (b) => b.venueHash === who));
}

async function venueStop(ctx: FlowContext, venue: VenueRecord, sentAt: Date, reply: (body: string) => Promise<SendResult>): Promise<void> {
  const now = ctx.clock.now();
  venue.optedIn = false;
  // A STOP after the page switched requests off leaves the page's word in charge.
  if (!venue.revokedAt || venue.revokedBy !== 'page') {
    venue.revokedAt = laterStop(venue, offSince(sentAt, now));
    venue.revokedBy = 'stop';
  }
  ctx.venues.upsert(venue);
  ctx.optOut.add(venue.phoneHash, sentAt);
  ctx.consent.record({ subject: venue.phoneHash, kind: 'venue_booking_requests', granted: false, source: 'whatsapp_reply', noticeVersion: NOTICE_VERSIONS.stop, at: now });
  // The venue's own requests as well as the number's: one may be open at a number the venue has left since.
  const closed = closeOpen(ctx, (b) => b.venueId === venue.venueId || b.venueHash === venue.phoneHash).map((b) => b.bookingId);
  await stopOthers(ctx, venue, sentAt);
  await reply(copy.venueStopped);
  await ctx.tilly.bookingEvent({ type: 'venue_opted_out', venueId: venue.venueId, at: now, closedBookings: closed });
}

/** A STOP is the number's: every other venue on it is marked as stopped, too. */
async function stopOthers(ctx: FlowContext, venue: VenueRecord, sentAt: Date): Promise<void> {
  for (const v of ctx.venues.all()) if (v.phoneHash === venue.phoneHash && v.venueId !== venue.venueId) await venueOptOut(ctx, v, 'whatsapp_stop', sentAt);
  ctx.venues.upsert(ctx.venues.get(venue.venueId) ?? venue); // it still speaks for the number
}

/** The number sent STOP, and not in a venue's booking talk: `venue`, which speaks for it, and every other venue on it stop. */
export async function stopVenues(ctx: FlowContext, venue: VenueRecord, sentAt: Date): Promise<void> {
  await venueOptOut(ctx, venue, 'whatsapp_stop', sentAt);
  await stopOthers(ctx, venue, sentAt);
}

/**
 * The venue turned booking requests off on the venue page (not a WhatsApp STOP: other messages to
 * the number are not blocked). Its open requests close and Tilly is told, as for a STOP.
 * Another venue may use the same number: the page's off is only this venue's, a STOP is the number's.
 */
export async function venueOptOut(ctx: FlowContext, venue: VenueRecord, how: 'venue_page' | 'whatsapp_stop' = 'venue_page', sentAt?: Date): Promise<void> {
  const now = ctx.clock.now();
  const by = how === 'venue_page' ? 'page' : 'stop';
  const closed = closeOpen(ctx, (b) => b.venueId === venue.venueId || (by === 'stop' && b.venueHash === venue.phoneHash));
  if (!venue.optedIn && venue.revokedAt) {
    // Already off: the page's word still replaces a STOP's, so the venue's START cannot undo it.
    if (by === 'page' && venue.revokedBy !== 'page') ctx.venues.upsert({ ...venue, revokedBy: 'page' });
    if (by === 'stop' && venue.revokedBy === 'stop') ctx.venues.upsert({ ...venue, revokedAt: laterStop(venue, offSince(sentAt, now)) });
    await tellClosed(ctx, closed);
    return;
  }
  ctx.venues.upsert({ ...venue, optedIn: false, revokedAt: offSince(sentAt, now), revokedBy: by });
  // The yes in the log is the number's. While another venue on it is on, it stays; this venue's off is in its own record.
  const shared = by === 'page' && ctx.venues.all().some((v) => v.venueId !== venue.venueId && v.phoneHash === venue.phoneHash && v.optedIn);
  if (!shared && (how === 'venue_page' || ctx.consent.has(venue.phoneHash, 'venue_booking_requests'))) {
    ctx.consent.record({ subject: venue.phoneHash, kind: 'venue_booking_requests', granted: false, source: how === 'venue_page' ? 'venue_claim_flow' : 'whatsapp_reply', noticeVersion: how === 'venue_page' ? NOTICE_VERSIONS.venueOptIn : NOTICE_VERSIONS.stop, at: now });
  }
  await ctx.tilly.bookingEvent({ type: 'venue_opted_out', venueId: venue.venueId, at: now, closedBookings: closed.map((b) => b.bookingId) });
}

export type CounterDecisionResult = 'accepted' | 'declined' | 'not_organiser' | 'gone' | 'stale';

/**
 * The organiser's answer to a counter-offer. Reached from the WhatsApp "Take it" / "Find
 * another" buttons, or from the app through the `counterDecision` command. Only the organiser
 * of that booking may decide.
 */
export async function decideCounter(ctx: FlowContext, byMemberRef: string, bookingId: string, answer: 'accept' | 'decline', offered: Date | undefined): Promise<CounterDecisionResult> {
  const now = ctx.clock.now();
  const tz = ctx.cfg.timeZone;
  const b = ctx.bookings.get(bookingId);
  if (!b) return 'gone';
  const organiser = ctx.contacts.resolve(b.organiserRef);
  const caller = ctx.contacts.resolve(byMemberRef);
  if (byMemberRef !== b.organiserRef && !(organiser && caller && organiser === caller)) return 'not_organiser';
  if (b.state !== 'counter_offered' || !b.counter) return 'gone';
  // The decision must be about the offer now on the table, not an older one.
  if (!offered || offered.getTime() !== b.counter.getTime()) return 'stale';
  if (answer === 'accept') {
    if (b.counter.getTime() - now.getTime() < BOOKING_RULES.hardStopBeforeSlotMs) {
      await handOver(ctx, b, 'counter-offer time is now less than 2 hours away');
      return 'gone';
    }
    b.state = 'counter_accepted';
    b.lastActivityAt = now;
    b.unclearCount = 0;
    await ctx.tilly.bookingEvent({ type: 'counter_accepted', bookingId, at: now, byMemberRef: b.organiserRef });
    await sendToVenue(ctx, b, bookingButtonMessage(copy.venueCounterAccepted(formatTime(b.counter, tz), formatDay(b.counter, tz), b.partySize, b.guestFirstName), bookingId), 'booking_counter_accept', false, b.counter);
    return 'accepted';
  }
  b.state = 'closed';
  b.lastActivityAt = now;
  await ctx.tilly.bookingEvent({ type: 'counter_declined', bookingId, at: now, byMemberRef: b.organiserRef });
  await sendToVenue(ctx, b, { type: 'text', body: copy.venueClosed }, 'booking_closed', true);
  return 'declined';
}

/** WhatsApp tap on "Take it" / "Find another". */
export async function handleCounterDecision(ctx: FlowContext, who: PhoneHash, bookingId: string, answer: 'accept' | 'decline', replyTo: string, tapMessageId: string): Promise<void> {
  const say = (body: string) => ctx.sender.send(who, { type: 'text', body }, { purpose: 'counter_reply', replyTo: tapMessageId, essential: true, idempotencyKey: `reply:${tapMessageId}:counter_reply` });
  const b = ctx.bookings.get(bookingId);
  const ref = b && ctx.contacts.resolve(b.organiserRef) === who ? b.organiserRef : memberRefFor(who);
  const offeredMs = b && replyTo ? b.offeredToOrganiser[replyTo] : undefined;
  const r = await decideCounter(ctx, ref, bookingId, answer, offeredMs !== undefined ? new Date(offeredMs) : undefined);
  await say(r === 'accepted' ? copy.counterAccepted : r === 'declined' ? copy.counterDeclined : r === 'not_organiser' ? copy.counterNotYours : r === 'stale' ? copy.counterStale : copy.counterGone);
}

/** Timers: follow-up, give up, stalled, hard stop. Call every minute. */
export async function bookingTick(ctx: FlowContext): Promise<void> {
  const now = ctx.clock.now();
  const tz = ctx.cfg.timeZone;
  for (const b of ctx.bookings.all()) if (b.later) await sendWaiting(ctx, b, now);
  for (const b of ctx.bookings.open()) {
    if (b.state === 'queued') {
      await sendQueued(ctx, b, now);
      continue;
    }
    const target = (b.state === 'counter_accepted' || b.state === 'counter_offered') && b.counter ? b.counter : b.slot;
    if (target.getTime() - now.getTime() <= BOOKING_RULES.hardStopBeforeSlotMs) {
      b.state = 'closed';
      b.lastActivityAt = now;
      // The venue hears the request has closed (if its window is open); Tilly tells the organiser.
      await sendToVenue(ctx, b, { type: 'text', body: copy.venueClosed }, 'booking_closed', true);
      await ctx.tilly.bookingEvent({ type: 'venue_no_reply', bookingId: b.bookingId, at: now, stage: 'hard_stop' });
      continue;
    }
    const noReplyYet = !b.venueRepliedAt && (b.state === 'sent' || b.state === 'followed_up');
    if (noReplyYet) {
      const elapsed = now.getTime() - b.sentAt.getTime();
      if (elapsed >= BOOKING_RULES.giveUpMs) {
        b.state = 'no_reply';
        b.lastActivityAt = now;
        // Plan 03, 8.3: a venue that never answered hears once that the table is no longer needed,
        // so it does not hold one. Its window is closed, so this is a template; never after 21:00.
        if (inSendingHours(now, tz)) {
          await sendToVenue(ctx, b, { type: 'template', name: 'venue_booking_closed', vars: [String(b.partySize), formatDay(b.slot, tz), formatTime(b.slot, tz)] }, 'booking_closed_no_reply', true);
        }
        await ctx.tilly.bookingEvent({ type: 'venue_no_reply', bookingId: b.bookingId, at: now, stage: 'gave_up' });
        continue;
      }
      const followAfter = isPeak(b.sentAt, b.slot, tz) ? BOOKING_RULES.followUpPeakMs : BOOKING_RULES.followUpOffPeakMs;
      if (b.state === 'sent' && elapsed >= followAfter && inSendingHours(now, tz)) {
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
          false,
          b.slot,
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
