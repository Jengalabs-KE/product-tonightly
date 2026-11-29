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

/** A clear yes. Words like "booked", "done", "noted" or "confirm" alone are not enough. */
const YES = /\b(yes|yeah|yep|yup|ndio|ndiyo|sawa|poa|we have (a )?(space|table)|we can (take|host) (you|them|it)|no problem|no worries|see you (at|on|then|tonight|later)|(is|are|it'?s|that'?s|you'?re|you are) (confirmed|booked|reserved))\b|^confirmed\b/;
/** Might only mean "seen": ask the venue once to tap. */
const WEAK_YES = /^(ok|okay|k|alright|fine|good|sure|noted|done|booked|confirm)\b/;
const NO = /\b(no|nope|sorry|full|fully booked|booked out|booked up|(we'?re|we are) booked|booked tonight|can'?t|cannot|unavailable|not available|hapana|closed|no space|no tables?|unfortunately|not tonight|private event|next time|tumejaa|imejaa)\b/;
/** Wait wins over yes: "not sure", "I will confirm" and "let me confirm" are not answers yet. */
const WAIT = /\b(not sure|let me (check|confirm|ask)|checking|will (check|confirm|ask)|let me (see|get back)|(will|'ll) (let you know|revert|update|get back|check|confirm|ask)|revert|few minutes|one sec|received|how (can|may) (we|i) (help|assist)|nitakujulisha|nitacheck|nitareply|confirm (with|shortly|later|soon)|hold on|give me|one moment|a moment|wait|get back|ngoja|nitaangalia)\b/;
/** "for 4", "4 people", "4 pax", "seat 4", "max 4", "up to 4", "only 4". */
const PARTY = /\b(?:(?:for|seat|max|maximum|up to|only)\s+(\d{1,2})\b(?!\s*(?:am|pm|:|\.\d))|(\d{1,2})\s*(?:people|persons?|pax|guests|of you))/g;
/** A yes with a condition, a question or a request attached is not a clear yes: ask once. */
const HEDGE = /\?|\b(but|only|max|maximum|except|unless|if|deposit|call|not for|lakini|ila|pekee|tu|minimum|min spend|fee|pay|mpesa|m-pesa|pesa|downpayment|down payment|pending|subject to|tentative(ly)?|provisional|however|tables of|don'?t take|we'?re open|we are open)\b/;
const OTHER_DAY = /\b(tomorrow|kesho|monday|tuesday|wednesday|thursday|friday|saturday|sunday|next week|another day)\b/;

/** Times like "9pm", "9:30pm", "9.30 pm", "21:30", "2130hrs", "half past 8", "at 9". */
const TIME = /\b(?:(half past|quarter past|quarter to)\s+(\d{1,2})|(\d{1,2})(?:[:.h](\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)|([01]?\d|2[0-3])[:.h]([0-5]\d)(?:\s*hrs?)?|([01]\d|2[0-3])([0-5]\d)\s*hrs?|(?:at|from|after|until|till|by)\s+(\d{1,2})(?![:.h]?\d|\s*(?:am|pm|a\.m|p\.m|people|persons?|pax|guests)))\b/g;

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

export function parseVenueReply(raw: string, slot: Date, timeZone = DEFAULT_TIME_ZONE, partySize?: number): VenueReply {
  const t = raw.toLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, ' ').trim();
  if (!t) return { kind: 'unclear', reason: 'no_signal' };
  const { hour, minute } = localParts(slot, timeZone);
  const slotMinutes = hour * 60 + minute;

  const yes = YES.test(t.replace(/\b(not available|fully booked|booked (out|up))\b/g, ''));
  if (partySize !== undefined) {
    for (const m of t.matchAll(PARTY)) {
      const n = Number(m[1] ?? m[2]);
      if (n && n !== partySize) return { kind: 'unclear', reason: 'mixed' };
    }
  }
  const weakYes = WEAK_YES.test(t);
  const noHit = NO.test(t.replace(/\bno (problem|worries)\b/g, ''));
  const times = findTimes(t).map((f) => resolve(f, slotMinutes));
  const other = times.filter((m) => m !== slotMinutes);

  const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const slotDay = days[localParts(slot, timeZone).weekday]!;
  const dayWords = (t.match(new RegExp(OTHER_DAY.source, 'g')) ?? []).filter((w) => w !== slotDay && w !== 'tonight');
  if (dayWords.length) return { kind: 'unclear', reason: 'other_day' };
  // Swahili time ("saa tatu" = 9 o'clock) is not read yet: never let it pass as a yes for our time.
  if (/\bsaa\s+\w+/.test(t)) return { kind: 'unclear', reason: 'mixed' };

  if (other.length) {
    // "Full at 8, we can do 9:30" names the slot and the offer: the offer is the time that differs.
    const offered = other[other.length - 1]!;
    const time = atLocalMinutes(slot, offered);
    const confidence = noHit || yes || /\b(can do|instead|how about|what about|only|available at|from)\b/.test(t) ? 0.9 : 0.75;
    return { kind: 'counter', time, confidence };
  }
  if (WAIT.test(t)) return { kind: 'wait' };
  if (yes && noHit) return { kind: 'unclear', reason: 'mixed' };
  if (yes) return { kind: 'yes', confidence: HEDGE.test(t) ? 0.8 : 0.95 };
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
