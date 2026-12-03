import { expect } from 'vitest';
import type { BookingRequestInput } from '../../src/flows/venue.js';
import { createDemo, PEOPLE, PLAN, VENUES } from '../../src/sim/demo.js';
import { DeskQueue, handleVenueReply, type VenueReplyContext, type VenueReplyResult } from '../../src/venue/index.js';
import { parseWebhook, type InboundEvent } from '../../src/webhook/parse.js';
import { verifySignature } from '../../src/webhook/verify.js';

export const W = PEOPLE.wanjiru.phone;
export const V = VENUES.saffron.phone;
export const V2 = VENUES.mercato.phone;
export const STRANGER = '15550100777'; // a made-up number that is no venue's

export type Demo = ReturnType<typeof createDemo>;

/** A made-up Friday: Saffron Yard and Mercato Verde opted in, Wanjiru's crew joined and locked. */
export async function setup() {
  const d = createDemo();
  await d.say(W, `JOIN ${PLAN.code}`, 'Wanjiru Demo');
  await d.say(PEOPLE.amani.phone, `JOIN ${PLAN.code}`, 'Amani Demo');
  d.huddle.lock(PLAN.planId);
  for (const v of [VENUES.saffron, VENUES.mercato]) {
    d.gw.registerVenueOptIn({ venueId: v.venueId, name: v.name, phone: v.phone, method: 'venue_claim_flow', recordedBy: 'claim_demo', evidenceRef: 'claim_demo' });
  }
  const desk = new DeskQueue();
  // Built field by field: this is everything the venue code is given. No sender, no Graph transport.
  const c = d.gw.ctx;
  const ctx: VenueReplyContext = { cfg: c.cfg, clock: c.clock, logger: c.logger, hasher: c.hasher, optOut: c.optOut, venues: c.venues, bookings: c.bookings, tilly: c.tilly, desk };
  return { d, ctx, desk };
}

export function bookingInput(d: Demo, over: Partial<BookingRequestInput> = {}): BookingRequestInput {
  return {
    bookingId: 'bk_1',
    planId: PLAN.planId,
    venueId: VENUES.saffron.venueId,
    placeName: VENUES.saffron.name,
    venuePublicPhone: V,
    partySize: 6,
    slot: PLAN.slot,
    windowStart: PLAN.windowStart,
    windowEnd: PLAN.windowEnd,
    guestFirstName: 'Wanjiru',
    organiserRef: d.ref(W),
    approvedAt: d.clock.now(),
    ...over,
  };
}

/** Sends the request through the real flow (simulator Graph) and returns the booking id and the request message id. */
export async function openRequest(d: Demo, over: Partial<BookingRequestInput> = {}) {
  const r = await d.gw.requestBooking(bookingInput(d, over));
  expect(r.route).toBe('whatsapp');
  const bookingId = over.bookingId ?? 'bk_1';
  return { bookingId, requestId: d.graph.last(over.venuePublicPhone ?? V)!.messageId };
}

type Signed = { raw: string; signature: string };

/** A signed webhook body goes through the real signature check and parser before the venue code sees it. */
export async function receive(d: Demo, ctx: VenueReplyContext, signed: Signed): Promise<VenueReplyResult> {
  expect(verifySignature(signed.raw, signed.signature, d.cfg.appSecret)).toBe(true);
  const events = parseWebhook(JSON.parse(signed.raw));
  const ev = events.find((e): e is Extract<InboundEvent, { kind: 'message' }> => e.kind === 'message');
  if (!ev) throw new Error('no message in the webhook body');
  return handleVenueReply(ctx, ev);
}

export const typed = (d: Demo, ctx: VenueReplyContext, from: string, text: string, replyTo?: string) => receive(d, ctx, d.inbound.text(from, text, d.clock.now(), undefined, replyTo));
export const tapped = (d: Demo, ctx: VenueReplyContext, from: string, payload: string, text: string, replyTo?: string) => receive(d, ctx, d.inbound.templateButton(from, payload, text, d.clock.now(), undefined, replyTo));
