/** Formatting helpers for cards and messages. */
import { WEEKDAYS, localParts, type CityTime } from '../util/clock.js';
import { formatKes } from '../util/text.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function fmtLocal(iso: string, tz: CityTime): string {
  const p = localParts(new Date(iso), tz);
  const wd = WEEKDAYS[p.weekday]!;
  const h12 = p.hour % 12 === 0 ? 12 : p.hour % 12;
  const ampm = p.hour < 12 ? 'am' : 'pm';
  return `${wd[0]!.toUpperCase()}${wd.slice(1, 3)} ${p.day} ${MONTHS[p.month]}, ${h12}:${String(p.minute).padStart(2, '0')}${ampm}`;
}

export function fmtClock(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  const hh = h ?? 0;
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${h12}${m ? `:${String(m).padStart(2, '0')}` : ''}${hh < 12 ? 'am' : 'pm'}`;
}

const TAG_LABELS: Record<string, string> = {
  nyama_choma: 'Nyama choma',
  open_mic: 'Open mic',
  work_friendly: 'Good for working',
  hotel_brunch: 'Hotel brunch',
  day_pass: 'Day pass',
  happy_hour: 'Happy hour',
  craft_beer: 'Craft beer',
  party_venue: 'Party venue',
  private_hire: 'Private hire',
  live_music: 'Live music',
  fine_dining: 'Fine dining',
  cheap_eats: 'Cheap eats',
  pop_up: 'Pop-up',
};

export function tagLabel(t: string): string {
  return TAG_LABELS[t] ?? `${t[0]!.toUpperCase()}${t.slice(1).replace(/_/g, ' ')}`;
}

export function priceText(kes: number | undefined, kind: 'place' | 'event'): string | undefined {
  if (kes === undefined) return undefined;
  if (kes === 0) return kind === 'event' ? 'free entry' : undefined;
  return kind === 'event' ? `from ${formatKes(kes)}` : `about ${formatKes(kes)} a person`;
}
