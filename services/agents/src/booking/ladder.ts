/**
 * ps34 T43: the venue request and the time-out ladder, as one plain view over the state machine's own windows
 * (LIMITS, 8.3). The state machine moves the booking; this says which rung the organiser is on and what comes next.
 *
 *   L1  The request is one line: "Table for 6, Fri 8pm, Amani. Reply 1 = yes, 2 = other time, 3 = full".
 *   L2  The ladder: WhatsApp the venue, wait (the reply window: 20 min at peak, 30 otherwise), nudge once,
 *       then at the final window (45 min from the send) the organiser calls, then the next best place.
 *   L3  A venue that is not bookable (its reply record, @tonightly/huddle-engine booking-trust) skips the
 *       WhatsApp rungs: the organiser calls, then the next best.
 *   L4  Nothing is ever "booked" without the venue's reply (or the organiser's own word on the self route).
 *       A venue's "no" or "full" goes straight to the next best. The hard stop (2 hours before) ends the ladder.
 */
import { MINUTE_MS, localParts } from './rules.js';
import { LIMITS } from './state-machine.js';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function clock(hour: number, minute: number): string {
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  const ampm = hour < 12 ? 'am' : 'pm';
  return minute === 0 ? `${h12}${ampm}` : `${h12}:${String(minute).padStart(2, '0')}${ampm}`;
}

/** L1. `name` is the first name for the table; `utcOffsetMinutes` is the venue's (Nairobi: 180). */
export function requestText(r: { partySize: number; slot: Date; name: string; utcOffsetMinutes: number }): string {
  const p = localParts(r.slot, r.utcOffsetMinutes);
  const name = r.name.trim().split(/\s+/)[0] ?? '';
  return `Table for ${r.partySize}, ${DAYS[p.weekday]} ${clock(p.hour, p.minute)}, ${name}. Reply 1 = yes, 2 = other time, 3 = full`;
}

export type Rung = 'whatsapp' | 'wait' | 'nudge' | 'call' | 'next_best' | 'booked' | 'stopped';

export interface LadderFacts {
  /** When the request went (null: not yet). */
  sentAt: Date | null;
  /** The reply window for this send (replyWindowMinutes: 20 at peak, 30 otherwise). */
  replyWindowMin: number;
  /** The venue's answer so far. 'other_time' is handled by the counter-offer sheet, not the ladder. */
  venue: 'none' | 'yes' | 'no' | 'full' | 'other_time';
  /** The organiser said they called and the venue confirmed / could not be reached / said no. */
  call: 'not_yet' | 'confirmed' | 'no_answer' | 'refused';
  /** L3. */
  venueBookable: boolean;
  /** The table time; the hard stop is 2 hours before. */
  slot: Date;
}

export interface LadderView {
  rung: Rung;
  /** When the next rung starts if nothing happens (null: it waits on a person, or the ladder is over). */
  nextAt: Date | null;
  /** The line on the booking sheet. */
  line: string;
}

/** L2 to L4. */
export function ladder(f: LadderFacts, now: Date): LadderView {
  if (f.venue === 'yes') return { rung: 'booked', nextAt: null, line: 'Confirmed by the venue.' };
  if (f.call === 'confirmed') return { rung: 'booked', nextAt: null, line: 'Confirmed by you on the phone.' };
  if (f.venue === 'other_time') return { rung: 'wait', nextAt: null, line: 'The venue offered another time. Take it or try the next best.' };
  const hardStop = new Date(f.slot.getTime() - LIMITS.hardStopBeforeMs);
  if (f.venue === 'no' || f.venue === 'full' || f.call === 'refused' || f.call === 'no_answer')
    return { rung: 'next_best', nextAt: null, line: 'No table here. Plansy brings up the next best place.' };
  if (now >= hardStop) return { rung: 'stopped', nextAt: null, line: 'Too close to the time to wait. Walk in or pick another place.' };
  if (!f.venueBookable) return { rung: 'call', nextAt: null, line: 'This venue rarely answers messages. Call them, or try the next best.' };
  if (!f.sentAt) return { rung: 'whatsapp', nextAt: null, line: 'Plansy is about to message the venue.' };
  const sent = f.sentAt.getTime();
  const nudgeAt = sent + f.replyWindowMin * MINUTE_MS;
  const callAt = sent + LIMITS.finalWindowMin * MINUTE_MS;
  const cap = (t: number) => new Date(Math.min(t, hardStop.getTime()));
  if (now.getTime() < nudgeAt) return { rung: 'wait', nextAt: cap(nudgeAt), line: 'Asked the venue. Waiting for their reply.' };
  if (now.getTime() < callAt) return { rung: 'nudge', nextAt: cap(callAt), line: 'Nudged the venue. Still waiting.' };
  return { rung: 'call', nextAt: null, line: 'No reply yet. Call them, or try the next best.' };
}

/** L4 as a check the server and tests can share: only a reply makes a table. */
export function isBooked(v: LadderView): boolean {
  return v.rung === 'booked';
}
