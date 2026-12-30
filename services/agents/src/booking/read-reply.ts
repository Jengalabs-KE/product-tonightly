/**
 * Turns a venue's WhatsApp reply into the booking machine's `venue_reply` event (DESIGN.md, part 2).
 *
 * The words are read by `reply.ts` (rules first, then the small model; on keys-free runs the model is the
 * recorded stand-in). Only the reading enters the machine: never the words (plan/03 section 4, layer 4).
 */
import type { ModelProvider } from '../model/provider.js';
import { localParts, fromLocal } from './rules.js';
import { LIMITS, type Booking, type InfoField, type VenueReply as ReplyEvent } from './state-machine.js';
import { readReply, type ReadReplyOptions, type VenueReply as Reading } from './reply.js';

const ASKS: Record<NonNullable<Reading['asks']>, InfoField> = { name: 'name', time: 'time', party_size: 'party_size', other: 'other' };

/** "HH:MM" on the request's local day, as an ISO time. A time already past on that day is null (read as Unclear). */
export function offerSlot(b: Booking, hhmm: string): string | null {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm);
  if (!m) return null;
  const day = localParts(new Date(b.details.slot), b.utcOffsetMinutes);
  const at = fromLocal(b.utcOffsetMinutes, day.year, day.month, day.day, Number(m[1]), Number(m[2]));
  return Number.isFinite(at.getTime()) ? at.toISOString() : null;
}

/** Maps one reading onto the eight answers of plan/03 8.5. Pure. */
export function toReplyEvent(b: Booking, messageId: string, r: Reading, now: Date): ReplyEvent {
  const base = { type: 'venue_reply' as const, messageId, confidence: r.confidence };
  switch (r.kind) {
    case 'yes':
      return { ...base, answer: r.confidence >= LIMITS.confirmConfidence ? 'YES' : 'YES_UNSURE' };
    case 'no':
    case 'full':
    case 'waitlist':
      return { ...base, answer: 'NO' };
    case 'counter': {
      const slot = r.time ? offerSlot(b, r.time) : null;
      if (!slot || new Date(slot).getTime() <= now.getTime()) return { ...base, answer: 'UNCLEAR', confidence: 0 };
      return { ...base, answer: 'OTHER_TIME', offer: { slot }, changesDetails: true };
    }
    case 'deposit':
      return {
        ...base,
        answer: 'DEPOSIT',
        ...(r.amountKes ? { deposit: { amountMinor: Math.round(r.amountKes * 100), currency: 'KES' } } : {}),
      };
    case 'question':
      return { ...base, answer: 'NEEDS_INFO', asks: [ASKS[r.asks ?? 'other']] };
    case 'stop':
      return { ...base, answer: 'STOP', confidence: 1 };
    default:
      return { ...base, answer: 'UNCLEAR', confidence: 0 };
  }
}

/** A short summary of the request, for the model's context. IDs and numbers only: no name. */
export function requestSummary(b: Booking): string {
  const p = localParts(new Date(b.details.slot), b.utcOffsetMinutes);
  const hh = String(p.hour).padStart(2, '0');
  const mm = String(p.minute).padStart(2, '0');
  return `A table for ${b.details.partySize} at ${hh}:${mm} on ${p.year}-${String(p.month + 1).padStart(2, '0')}-${String(p.day).padStart(2, '0')}.`;
}

/** Reads the words and returns the event. The table name is scrubbed before any model sees the text. */
export async function readVenueReply(
  model: ModelProvider,
  b: Booking,
  messageId: string,
  text: string,
  now: Date,
  opts: ReadReplyOptions = {},
): Promise<{ event: ReplyEvent; by: 'rules' | 'model'; unread?: true; forDesk?: true }> {
  const names = [...(opts.names ?? []), ...(b.details.tableName ? [b.details.tableName] : [])];
  const r = await readReply(model, text, requestSummary(b), { ...opts, names });
  return { event: toReplyEvent(b, messageId, r.reply, now), by: r.by, ...(r.unread ? { unread: true as const } : {}), ...(r.forDesk ? { forDesk: true as const } : {}) };
}
