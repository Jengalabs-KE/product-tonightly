import { DEFAULT_TIME_ZONE, localParts } from '../util/clock.js';

/**
 * Reads a venue's free-text reply to a booking request. Taps on Yes / No / Suggest another
 * time are handled before this; this covers venues that type instead.
 *
 * A booking counts as confirmed only on a clear yes (confidence 0.9 or more, docs/product/07).
 * Anything else is a no, a counter-offer (another time the same day), a "wait", or unclear.
 */
export type VenueReply =
  | { kind: 'yes'; confidence: number }
  | { kind: 'no'; confidence: number }
  | { kind: 'counter'; time: Date; confidence: number }
  | { kind: 'wait' }
  | { kind: 'unclear'; reason: 'mixed' | 'no_signal' | 'other_day' };

export const CONFIRM_THRESHOLD = 0.9;

const YES = /\b(yes|yeah|yep|yup|sure|confirmed|confirm|booked|done|noted|ndio|ndiyo|sawa|poa|we have (a )?(space|table)|we can (take|host) (you|them|it)|no problem|no worries)\b/;
const WEAK_YES = /^(ok|okay|k|alright|fine|good)\b/;
const NO = /\b(no|nope|sorry|full|fully booked|booked out|booked up|can'?t|cannot|unavailable|not available|hapana|closed|no space|no tables?)\b/;
const WAIT = /\b(let me check|checking|will check|hold on|give me|one moment|a moment|wait|will confirm|get back|ngoja|nitaangalia)\b/;
const OTHER_DAY = /\b(tomorrow|kesho|monday|tuesday|wednesday|thursday|friday|saturday|sunday|next week|another day)\b/;

/** Times like "9pm", "9:30pm", "9.30 pm", "21:30", "2130hrs", "half past 8", "at 9". */
const TIME = /\b(?:(half past|quarter past|quarter to)\s+(\d{1,2})|(\d{1,2})(?:[:.h](\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)|([01]?\d|2[0-3])[:.h]([0-5]\d)(?:\s*hrs?)?|([01]\d|2[0-3])([0-5]\d)\s*hrs?|at\s+(\d{1,2}))\b/g;

interface Found {
  minutes: number; // minutes after local midnight
  explicit: boolean; // am/pm or 24h given
}

export function findTimes(text: string): Found[] {
  const out: Found[] = [];
  for (const m of text.matchAll(TIME)) {
    if (m[1]) {
      const h = Number(m[2]);
      const mins = m[1] === 'half past' ? 30 : m[1] === 'quarter past' ? 15 : -15;
      out.push({ minutes: h * 60 + mins, explicit: false });
    } else if (m[3]) {
      let h = Number(m[3]) % 12;
      if (m[5]!.startsWith('p')) h += 12;
      out.push({ minutes: h * 60 + Number(m[4] ?? 0), explicit: true });
    } else if (m[6]) {
      const h = Number(m[6]);
      out.push({ minutes: h * 60 + Number(m[7]), explicit: h >= 13 || m[6].length === 2 });
    } else if (m[8]) {
      out.push({ minutes: Number(m[8]) * 60 + Number(m[9]), explicit: true });
    } else if (m[10]) {
      out.push({ minutes: Number(m[10]) * 60, explicit: false });
    }
  }
  return out.filter((f) => f.minutes >= -15 && f.minutes < 24 * 60 + 60);
}

/** Picks am or pm for a bare hour: whichever is nearer the requested slot. */
function resolve(f: Found, slotMinutes: number): number {
  if (f.explicit) return f.minutes;
  const a = ((f.minutes % 720) + 720) % 720;
  const b = a + 720;
  return Math.abs(a - slotMinutes) <= Math.abs(b - slotMinutes) ? a : b;
}

export function parseVenueReply(raw: string, slot: Date, timeZone = DEFAULT_TIME_ZONE): VenueReply {
  const t = raw.toLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, ' ').trim();
  if (!t) return { kind: 'unclear', reason: 'no_signal' };
  const { hour, minute } = localParts(slot, timeZone);
  const slotMinutes = hour * 60 + minute;

  const yes = YES.test(t.replace(/\b(not available|fully booked|booked (out|up))\b/g, ''));
  const weakYes = WEAK_YES.test(t);
  const noHit = NO.test(t.replace(/\bno (problem|worries)\b/g, ''));
  const times = findTimes(t).map((f) => resolve(f, slotMinutes));
  const other = times.filter((m) => m !== slotMinutes);

  if (OTHER_DAY.test(t) && (other.length || noHit)) return { kind: 'unclear', reason: 'other_day' };

  if (other.length) {
    // "Full at 8, we can do 9:30" names the slot and the offer: the offer is the time that differs.
    const offered = other[other.length - 1]!;
    const time = atLocalMinutes(slot, offered);
    const confidence = noHit || yes || /\b(can do|instead|how about|what about|only|available at|from)\b/.test(t) ? 0.9 : 0.75;
    return { kind: 'counter', time, confidence };
  }
  if (WAIT.test(t) && !yes && !noHit) return { kind: 'wait' };
  if (yes && noHit) return { kind: 'unclear', reason: 'mixed' };
  if (yes) return { kind: 'yes', confidence: 0.95 };
  if (noHit) return { kind: 'no', confidence: 0.95 };
  if (weakYes) return { kind: 'yes', confidence: 0.8 }; // "ok" might only mean "seen": ask once
  return { kind: 'unclear', reason: 'no_signal' };
}

/** Same local day as `slot`, at the given minutes after local midnight. Kenya is UTC+3 all year. */
function atLocalMinutes(slot: Date, minutes: number): Date {
  const { hour, minute } = localParts(slot);
  const slotMinutes = hour * 60 + minute;
  return new Date(slot.getTime() + (minutes - slotMinutes) * 60_000);
}
