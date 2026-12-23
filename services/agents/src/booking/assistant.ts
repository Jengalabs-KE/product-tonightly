/**
 * Tilly as a booking assistant (F9, F24): "book a rooftop for 6 at 8pm Friday".
 *
 * Tilly reads the Ask by rules (`ruleParse` plus a clock-time reader; no model call, so it runs with no
 * key), ranks the places it can book, says why, and prepares the request for the top one. It never
 * books: the organiser sees every detail on the sheet and taps Send request (plan/03 8.1 row 1).
 *
 * Only places the API says Tilly can book are passed in (today: the demo venues). The Ask's words are
 * data: they choose and rank, nothing more.
 */
import { ruleParse } from '../finder/rules.js';
import { fromLocal, localParts, MINUTE_MS, HOUR_MS } from './rules.js';
import { venueTime } from './demo-venues.js';

export interface BookableVenue {
  placeId: string;
  name: string;
  /** A short kind, as the place page shows it ("Rooftop bar"). */
  kind: string;
  area: string | null;
  /** Tag words the place carries (rooftop, nyama_choma, live_music...). */
  tags: readonly string[];
  pricePerHeadMinor: number | null;
  currency: string;
}

export interface AssistInput {
  text: string;
  venues: readonly BookableVenue[];
  now: Date;
  utcOffsetMinutes?: number;
  /** From a plan, when the Ask is made inside one: its size and time win over a guess. */
  defaults?: { partySize?: number; slot?: string };
}

export type Missing = 'party_size' | 'time';

export interface BookingPick {
  placeId: string;
  name: string;
  why: string;
  score: number;
}

export interface BookingDraft {
  placeId: string;
  slot: string;
  windowFrom: string;
  windowTo: string;
  partySize: number;
}

export interface BookingSuggestion {
  read: { partySize: number | null; slot: string | null; area: string | null; tags: string[]; timeGuessed: boolean };
  picks: BookingPick[];
  draft: BookingDraft | null;
  missing: Missing[];
  /** Tilly's words. Plain, short, and always says nothing is booked yet. */
  reply: string;
  /** Always true: nothing is sent until the organiser taps Send request. */
  needsTap: true;
}

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
/** The usual evening time when the Ask names a day but no clock time. */
const DEFAULT_HOUR = 20;
/** The window either side of the time the venue may offer (8.1 row 1). */
const WINDOW_MS = 30 * MINUTE_MS;
/** A request needs this much notice (the 2-hour rule of 8.1, plus time for the venue to answer). */
const MIN_LEAD_MS = 2 * HOUR_MS + 30 * MINUTE_MS;

/** "8pm", "8:30 pm", "20:00", "saa mbili usiku" is not read (Swahili clock time goes to the sheet). */
export function clockFromText(text: string): { hour: number; minute: number } | null {
  const t = text.toLowerCase();
  const ampm = /\b(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)\b/.exec(t);
  if (ampm) {
    let h = Number(ampm[1]);
    const m = Number(ampm[2] ?? 0);
    if (h < 1 || h > 12 || m > 59) return null;
    if (ampm[3] === 'pm' && h < 12) h += 12;
    if (ampm[3] === 'am' && h === 12) h = 0;
    return { hour: h, minute: m };
  }
  const h24 = /\b(?:at\s+)?([01]?\d|2[0-3]):([0-5]\d)\b/.exec(t);
  if (h24) return { hour: Number(h24[1]), minute: Number(h24[2]) };
  return null;
}

/** The day the Ask means, as days ahead of today (local). Null when it names no day. */
function daysAhead(when: ReturnType<typeof ruleParse>['when'], today: number): number | null {
  if (!when) return null;
  switch (when.kind) {
    case 'now':
    case 'tonight':
    case 'today':
      return 0;
    case 'tomorrow':
      return 1;
    case 'date':
      return typeof when.daysAhead === 'number' ? when.daysAhead : null;
    case 'weekday': {
      const want = WEEKDAYS.indexOf(String(when.weekday));
      if (want < 0) return null;
      return (want - today + 7) % 7;
    }
    case 'this_weekend':
      return (6 - today + 7) % 7;
    default:
      return null;
  }
}

/** Works out the requested time. A time already too close moves to the next day when no day was named. */
export function slotFromText(text: string, now: Date, utcOffsetMinutes = 180): { slot: string | null; guessed: boolean } {
  const q = ruleParse(text);
  const local = localParts(now, utcOffsetMinutes);
  const clock = clockFromText(text);
  let ahead = daysAhead(q.when, local.weekday);
  if (ahead === null && !clock) return { slot: null, guessed: false };
  const hour = clock?.hour ?? DEFAULT_HOUR;
  const minute = clock?.minute ?? 0;
  const at = (d: number) => fromLocal(utcOffsetMinutes, local.year, local.month, local.day + d, hour, minute);
  if (ahead === null) ahead = at(0).getTime() - now.getTime() >= MIN_LEAD_MS ? 0 : 1;
  return { slot: at(ahead).toISOString(), guessed: !clock };
}

function priceLine(v: BookableVenue): string | null {
  if (v.pricePerHeadMinor === null) return null;
  return `${v.currency} ${Math.round(v.pricePerHeadMinor / 100).toLocaleString('en-US')} a head`;
}

function isNamed(v: BookableVenue, text: string): boolean {
  return text.toLowerCase().includes(v.name.toLowerCase());
}

/** Scores one venue against the Ask. Ties keep the name order, so the answer is stable. */
function score(v: BookableVenue, text: string, q: ReturnType<typeof ruleParse>): { score: number; why: string[] } {
  const why: string[] = [];
  let s = 0;
  if (isNamed(v, text)) {
    s += 10;
    why.push('the place you named');
  }
  if (q.area && v.area && q.area.toLowerCase() === v.area.toLowerCase()) {
    s += 3;
    why.push(`in ${v.area}`);
  }
  const tagHits = q.tags.filter((t) => v.tags.includes(t));
  if (tagHits.length) {
    s += 2 * tagHits.length;
    why.push(tagHits.map((t) => t.replace(/_/g, ' ')).join(', '));
  }
  if (q.budgetMaxKes !== undefined && v.pricePerHeadMinor !== null) {
    if (v.pricePerHeadMinor <= q.budgetMaxKes * 100) {
      s += 1;
      why.push(`fits KES ${q.budgetMaxKes.toLocaleString('en-US')} a head`);
    } else {
      s -= 5;
    }
  }
  if (!why.length) why.push(v.kind.toLowerCase());
  return { score: s, why };
}

export function suggestBooking(input: AssistInput): BookingSuggestion {
  const off = input.utcOffsetMinutes ?? 180;
  const q = ruleParse(input.text);
  const partySize = q.partySize ?? input.defaults?.partySize ?? null;
  const fromText = slotFromText(input.text, input.now, off);
  const slot = fromText.slot ?? input.defaults?.slot ?? null;
  const guessed = fromText.slot ? fromText.guessed : false;

  // What the Ask refuses ("sio rooftop") is not offered, unless the person names that venue.
  const offered = input.venues.filter((v) => isNamed(v, input.text) || !q.avoidTags?.some((t) => v.tags.includes(t)));
  const ranked = offered
    .map((v) => ({ v, ...score(v, input.text, q) }))
    .filter((x) => x.score >= 0)
    .sort((a, b) => b.score - a.score || a.v.name.localeCompare(b.v.name));
  const picks: BookingPick[] = ranked.slice(0, 3).map((x) => {
    const price = priceLine(x.v);
    return { placeId: x.v.placeId, name: x.v.name, why: [x.v.area, ...x.why, price].filter(Boolean).join(' · '), score: x.score };
  });

  const missing: Missing[] = [];
  if (!partySize) missing.push('party_size');
  if (!slot) missing.push('time');
  const tooSoon = slot !== null && new Date(slot).getTime() - input.now.getTime() < 2 * HOUR_MS;
  const top = picks[0];
  const draft: BookingDraft | null =
    top && partySize && slot && !tooSoon && partySize >= 1 && partySize <= 40
      ? {
          placeId: top.placeId,
          slot,
          windowFrom: new Date(new Date(slot).getTime() - WINDOW_MS).toISOString(),
          windowTo: new Date(new Date(slot).getTime() + WINDOW_MS).toISOString(),
          partySize,
        }
      : null;

  let reply: string;
  if (!picks.length) {
    reply = 'I can’t book any place that fits yet. Try another area or kind of place.';
  } else if (tooSoon) {
    reply = `That’s less than 2 hours away, too close for me to ask a venue. Call ${top!.name}, or walk in.`;
  } else if (!draft) {
    const ask = missing.map((m) => (m === 'party_size' ? 'how many people' : 'what time')).join(' and ');
    reply = `${top!.name} looks right. Tell me ${ask}, and I’ll get the request ready.`;
  } else {
    const day = WEEKDAYS[localParts(new Date(draft.slot), off).weekday]!;
    const dayName = day[0]!.toUpperCase() + day.slice(1);
    reply = `I can ask ${top!.name} for a table for ${draft.partySize} on ${dayName} at ${venueTime(draft.slot, off)}.` +
      (guessed ? ' I put 8pm; change it if you like.' : '') +
      ' Check the details and tap Send request. Nothing is booked until you do.';
  }

  return {
    read: { partySize, slot, area: q.area ?? null, tags: q.tags, timeGuessed: guessed },
    picks,
    draft,
    missing,
    reply,
    needsTap: true,
  };
}
