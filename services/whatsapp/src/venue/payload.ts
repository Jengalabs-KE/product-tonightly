import { decodePayload } from '../flows/payloads.js';
import type { VenueTemplateName } from './templates.js';

/**
 * What a venue's button tap means. A tap is a structured answer: no reading, no guessing.
 *
 * Two families of ids come back from WhatsApp:
 *  - `v1:bk:<booking>:<yes|no|alt>`  on the request and follow-up templates (B22, flows/payloads.ts)
 *  - `v1:vb:<booking>:<rem|chg|cnl>:<answer>`  on the three templates this part adds
 *
 * The context (`request`, `reminder`, `change`, `cancel`) comes from the payload, not from guessing
 * which message the venue meant.
 */
export type ReplyContext = 'request' | 'reminder' | 'change' | 'cancel';
export type TapAnswer = 'yes' | 'no' | 'alt' | 'ack';

export interface VenueTap {
  bookingId: string;
  context: ReplyContext;
  answer: TapAnswer;
}

const ID = /^[A-Za-z0-9_-]{1,64}$/;

const KIND_OF: Record<Exclude<ReplyContext, 'request'>, 'rem' | 'chg' | 'cnl'> = { reminder: 'rem', change: 'chg', cancel: 'cnl' };
const CONTEXT_OF = { rem: 'reminder', chg: 'change', cnl: 'cancel' } as const;

/** The answers each template's buttons can carry, in button order. */
const ANSWERS: Record<VenueTemplateName, TapAnswer[]> = {
  venue_booking_request: ['yes', 'no', 'alt'],
  venue_booking_reminder: ['yes', 'no', 'alt'], // "Still fine", "Can't host it", "Another time"
  venue_booking_change: ['yes', 'no', 'alt'],
  venue_booking_cancel: ['ack'], // "Got it"
};

const CONTEXT_OF_TEMPLATE: Record<VenueTemplateName, ReplyContext> = {
  venue_booking_request: 'request',
  venue_booking_reminder: 'reminder',
  venue_booking_change: 'change',
  venue_booking_cancel: 'cancel',
};

export function encodeVenueTap(t: VenueTap): string {
  if (t.context === 'request') {
    if (t.answer === 'ack') throw new Error('a request has no Got it button');
    return `v1:bk:${t.bookingId}:${t.answer}`;
  }
  return `v1:vb:${t.bookingId}:${KIND_OF[t.context]}:${t.answer}`;
}

/** One payload per quick-reply button of a template, in button order. */
export function venueButtonPayloads(template: VenueTemplateName, bookingId: string): string[] {
  return ANSWERS[template].map((answer) => encodeVenueTap({ bookingId, context: CONTEXT_OF_TEMPLATE[template], answer }));
}

/** null when the id is not one of ours or is malformed. Never throws. */
export function decodeVenueTap(id: string): VenueTap | null {
  const parts = id.split(':');
  if (parts[0] !== 'v1') return null;
  if (parts[1] === 'bk') {
    const p = decodePayload(id);
    return p && p.action === 'bk' ? { bookingId: p.bookingId, context: 'request', answer: p.answer } : null;
  }
  if (parts[1] === 'vb' && parts.length === 5) {
    const [, , bookingId, kind, answer] = parts;
    if (!bookingId || !ID.test(bookingId) || !kind || !(kind in CONTEXT_OF)) return null;
    const context = CONTEXT_OF[kind as keyof typeof CONTEXT_OF];
    const allowed: TapAnswer[] = context === 'cancel' ? ['ack'] : ['yes', 'no', 'alt'];
    if (!answer || !allowed.includes(answer as TapAnswer)) return null;
    return { bookingId, context, answer: answer as TapAnswer };
  }
  return null;
}
