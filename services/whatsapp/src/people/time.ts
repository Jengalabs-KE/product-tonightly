import { localDay, localParts } from '../util/clock.js';

/**
 * Reads a day and a clock time out of a short message in English, Swahili and Sheng, by rules only
 * (no model). "Friday at 8", "kesho saa mbili usiku", "leo 7pm", "ijumaa saa 8", "tonight 20:00".
 *
 * Swahili counts hours from 6 o'clock: "saa moja" is 7:00, "saa mbili" is 8:00, "saa kumi na mbili"
 * is 6:00. Whether it is morning or evening comes from "asubuhi", "mchana", "jioni" or "usiku", or
 * from the occasion (a dinner is in the evening, a breakfast in the morning). Digits after "saa"
 * ("saa 8") are read as the clock on the wall, as people type them.
 */

export interface LocalDay {
  y: number;
  m: number;
  d: number;
}

export interface WhenReading {
  /** A day the message named (today, tomorrow, a weekday, a date). */
  day?: LocalDay;
  /** Minutes after midnight, if a clock time was named. */
  minutes?: number;
  /** The clock time was clear about morning or evening (am/pm, 24-hour, or a Swahili day word). */
  clear: boolean;
}

const DAY_WORDS: Array<[RegExp, number]> = [
  [/\b(sun|sunday|jumapili)\b/, 0],
  [/\b(mon|monday|jumatatu)\b/, 1],
  [/\b(tue|tues|tuesday|jumanne)\b/, 2],
  [/\b(wed|weds|wednesday|jumatano)\b/, 3],
  [/\b(thu|thur|thurs|thursday|alhamisi|alhamis)\b/, 4],
  [/\b(fri|friday|ijumaa|fryday)\b/, 5],
  [/\b(sat|saturday|jumamosi)\b/, 6],
];

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

const SW_HOURS: Record<string, number> = {
  moja: 1, mbili: 2, tatu: 3, nne: 4, tano: 5, sita: 6, saba: 7, nane: 8, tisa: 9, kumi: 10, 'kumi na moja': 11, 'kumi na mbili': 12,
};
const EN_HOURS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };

export function normalise(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’‘`´]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/** Day part words near a clock time, from the whole message. */
function dayPart(t: string): 'am' | 'pm' | undefined {
  if (/\b(usiku|jioni|alasiri|evening|night|tonight|tonite|pm|p\.m)\b/.test(t)) return 'pm';
  if (/\b(asubuhi|morning|am|a\.m)\b/.test(t)) return 'am';
  return undefined;
}

/** Hour 1-12 (or 0-23) to minutes after midnight, guessing am or pm from the occasion when the message does not say. */
export function hourToMinutes(hour: number, minute: number, part: 'am' | 'pm' | undefined, occasion: string): { minutes: number; clear: boolean } {
  if (hour >= 13 && hour <= 24) return { minutes: (hour % 24) * 60 + minute, clear: true };
  if (hour === 0) return { minutes: minute, clear: true };
  if (part === 'pm') return { minutes: ((hour % 12) + 12) * 60 + minute, clear: true };
  if (part === 'am') return { minutes: (hour % 12) * 60 + minute, clear: true };
  // No hint: a plan is usually in the evening, except for the morning occasions.
  const morning = /breakfast|brunch|coffee|kahawa|chai/.test(occasion);
  const lunch = /lunch/.test(occasion);
  let h24: number;
  if (hour === 12) h24 = 12;
  else if (morning) h24 = hour >= 6 && hour <= 11 ? hour : hour + 12;
  else if (lunch) h24 = hour >= 11 ? hour % 12 || 12 : hour + 12;
  else h24 = hour + 12;
  if (h24 >= 24) h24 -= 12;
  return { minutes: h24 * 60 + minute, clear: false };
}

function readClock(t: string, occasion: string): { minutes: number; clear: boolean } | undefined {
  const part = dayPart(t);
  let m: RegExpExecArray | null;

  // Swahili words: "saa mbili usiku", "saa tatu na nusu", "saa moja kasoro robo"
  m = /\bsaa (kumi na moja|kumi na mbili|moja|mbili|tatu|nne|tano|sita|saba|nane|tisa|kumi)( na nusu| na robo| kasoro robo| na dakika (\d{1,2}))?/.exec(t);
  if (m) {
    const n = SW_HOURS[m[1]!]!;
    let minute = 0;
    let hourShift = 0;
    if (m[2]?.includes('nusu')) minute = 30;
    else if (m[2]?.includes('kasoro robo')) {
      minute = 45;
      hourShift = -1;
    } else if (m[2]?.includes('robo')) minute = 15;
    else if (m[3]) minute = Number(m[3]);
    // Swahili hour n is clock hour n + 6 (saa moja = 7, saa sita = 12, saa saba = 1).
    const clock = ((n + 5 + hourShift) % 12) + 1;
    // Day part: the Swahili day words decide; otherwise the occasion.
    const sw = /\b(asubuhi)\b/.test(t) ? 'am' : /\b(mchana)\b/.test(t) ? 'pm-day' : /\b(jioni|usiku|alasiri)\b/.test(t) ? 'pm' : undefined;
    let h24: number;
    if (sw === 'am') h24 = clock === 12 ? 12 : clock;
    else if (sw === 'pm-day') h24 = clock === 12 ? 12 : clock + 12;
    else if (sw === 'pm') h24 = clock === 12 ? 24 : clock + 12;
    else {
      const r = hourToMinutes(clock, 0, undefined, occasion);
      h24 = Math.floor(r.minutes / 60);
    }
    if (sw === 'pm' && clock === 12) h24 = 0; // saa sita usiku: midnight
    return { minutes: (h24 % 24) * 60 + minute, clear: sw !== undefined };
  }

  // 24-hour and h:mm: "20:00", "8:30pm", "8.30 pm"
  m = /\b([01]?\d|2[0-3])[:.]([0-5]\d)\s*(am|pm|a\.m\.?|p\.m\.?)?/.exec(t);
  if (m) {
    const h = Number(m[1]);
    const mm = Number(m[2]);
    const suffix = m[3]?.startsWith('p') ? 'pm' : m[3]?.startsWith('a') ? 'am' : part;
    if (!m[3] && h >= 13) return { minutes: h * 60 + mm, clear: true };
    return hourToMinutes(h, mm, suffix, occasion);
  }

  // "8pm", "8 pm", "at 8", "@8", "saa 8", "around 8", "by 8"
  m = /\b(\d{1,2})\s*(am|pm|a\.m\.?|p\.m\.?)\b/.exec(t);
  if (m) return hourToMinutes(Number(m[1]), 0, m[2]!.startsWith('p') ? 'pm' : 'am', occasion);
  m = /(?:\bat|@|\bsaa|\bsa|\baround|\bby|\bkwa|\bkufikia|\bkama)\s*(\d{1,2})(?![\d:.]|\s*(?:people|ppl|watu|guys|of us|km|k\b))/.exec(t);
  if (m && Number(m[1]) >= 1 && Number(m[1]) <= 24) return hourToMinutes(Number(m[1]), 0, part, occasion);

  // Words: "eight pm", "eight o'clock", "noon", "midnight"
  if (/\bnoon\b|\bmchana kweupe\b/.test(t)) return { minutes: 12 * 60, clear: true };
  if (/\bmidnight\b|\busiku wa manane\b/.test(t)) return { minutes: 0, clear: true };
  m = /\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b\s*(?:(am|pm)|o'?clock|sharp)/.exec(t);
  if (m) return hourToMinutes(EN_HOURS[m[1]!]!, 0, m[2] ? (m[2] === 'pm' ? 'pm' : 'am') : part, occasion);
  return undefined;
}

function localToday(now: Date, tz: string): LocalDay {
  const [y, m, d] = localDay(now, tz).split('-').map(Number) as [number, number, number];
  return { y, m, d };
}

function addDays(day: LocalDay, n: number): LocalDay {
  const dt = new Date(Date.UTC(day.y, day.m - 1, day.d + n));
  return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
}

function weekdayOf(day: LocalDay): number {
  return new Date(Date.UTC(day.y, day.m - 1, day.d)).getUTCDay();
}

function readDay(t: string, now: Date, tz: string): LocalDay | undefined {
  const today = localToday(now, tz);
  // A day that has gone (so the plan can say "that day has passed" and ask again).
  if (/\b(juzi|day before yesterday)\b/.test(t)) return addDays(today, -2);
  if (/\b(yesterday|jana|last night)\b/.test(t)) return addDays(today, -1);
  if (/\b(kesho kutwa|day after tomorrow)\b/.test(t)) return addDays(today, 2);
  if (/\b(tomorrow|tmrw|tomorow|kesho)\b/.test(t)) return addDays(today, 1);
  if (/\b(today|tonight|tonite|leo|usiku wa leo|2day|2nite)\b/.test(t)) return today;
  // "5 dec", "5th december", "dec 5"
  const m = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s*(?:of\\s*)?(${MONTHS.join('|')})[a-z]*\\b`).exec(t);
  const m2 = m ? undefined : new RegExp(`\\b(${MONTHS.join('|')})[a-z]*\\s*(\\d{1,2})(?:st|nd|rd|th)?\\b`).exec(t);
  const dayNum = m ? Number(m[1]) : m2 ? Number(m2[2]) : undefined;
  const monName = m ? m[2] : m2 ? m2[1] : undefined;
  if (dayNum && monName) {
    const mon = MONTHS.indexOf(monName) + 1;
    let y = today.y;
    if (mon < today.m || (mon === today.m && dayNum < today.d)) y += 1;
    return { y, m: mon, d: dayNum };
  }
  // A weekday (this / next / plain): the next one, today included.
  for (const [re, wd] of DAY_WORDS) {
    if (re.test(t)) {
      const here = weekdayOf(today);
      let ahead = (wd - here + 7) % 7;
      if (/\bnext\b|\bijayo\b|\bwiki ijayo\b/.test(t) && ahead === 0) ahead = 7;
      return addDays(today, ahead);
    }
  }
  if (/\b(weekend|wikendi|wiki end|wikend)\b/.test(t)) return addDays(today, (6 - weekdayOf(today) + 7) % 7);
  return undefined;
}

export function readWhen(text: string, now: Date, tz: string, occasion = ''): WhenReading {
  const t = normalise(text);
  const day = readDay(t, now, tz);
  const clock = readClock(t, occasion);
  return { ...(day ? { day } : {}), ...(clock ? { minutes: clock.minutes } : {}), clear: clock?.clear ?? false };
}

/** Offset of a zone from UTC at an instant, in minutes. Kenya has none of the daylight-saving trouble. */
function offsetMinutes(at: Date, tz: string): number {
  const p = localParts(at, tz);
  const [y, m, d] = localDay(at, tz).split('-').map(Number) as [number, number, number];
  const asUtc = Date.UTC(y, m - 1, d, p.hour, p.minute);
  return Math.round((asUtc - Math.floor(at.getTime() / 60000) * 60000) / 60000);
}

/** The instant for a wall-clock day and minutes in a zone. */
export function zoned(day: LocalDay, minutes: number, tz: string): Date {
  const guessUtc = Date.UTC(day.y, day.m - 1, day.d, 0, minutes);
  let t = guessUtc - offsetMinutes(new Date(guessUtc), tz) * 60000;
  t = guessUtc - offsetMinutes(new Date(t), tz) * 60000;
  return new Date(t);
}

export function localDayOf(at: Date, tz: string): LocalDay {
  return localToday(at, tz);
}

export function dayKey(d: LocalDay): string {
  return `${d.y}-${String(d.m).padStart(2, '0')}-${String(d.d).padStart(2, '0')}`;
}

export function parseDayKey(k: string): LocalDay | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(k);
  return m ? { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) } : undefined;
}

export type WhenResult =
  | { ok: true; at: Date; day: LocalDay }
  | { ok: false; reason: 'needs_time' | 'needs_day_or_time' | 'past'; day?: LocalDay };

/**
 * Puts a day and a clock time together. `baseDay` is a day named earlier in the chat ("dinner Friday"
 * asked for the time). A clock time with no day is today if it is still at least `minLeadMin` away,
 * otherwise tomorrow.
 */
export function resolveWhen(r: WhenReading, now: Date, tz: string, baseDay?: LocalDay, minLeadMin = 45): WhenResult {
  const day = r.day ?? baseDay;
  if (r.minutes === undefined) return day ? { ok: false, reason: 'needs_time', day } : { ok: false, reason: 'needs_day_or_time' };
  if (day) {
    const at = zoned(day, r.minutes, tz);
    // Named a day and a clock that has already passed today with no day word of its own: later today does not exist.
    if (at.getTime() < now.getTime() + minLeadMin * 60000) return { ok: false, reason: 'past', day };
    return { ok: true, at, day };
  }
  const today = localToday(now, tz);
  let at = zoned(today, r.minutes, tz);
  let used = today;
  if (at.getTime() < now.getTime() + minLeadMin * 60000) {
    used = addDays(today, 1);
    at = zoned(used, r.minutes, tz);
  }
  return { ok: true, at, day: used };
}
