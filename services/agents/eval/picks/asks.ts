/**
 * The 50-ask set (plan/19 3b.2, T8, T48): 50 asks in real Nairobi words, 15 of them in Swahili,
 * Sheng or a mix, one on a protest day, each with a written rubric saying what makes a pick good.
 *
 * The askers are made up. The rubrics were written before any engine weight was tuned, and are
 * never bent to make an ask pass (brief ps39, step 2.2). A change to a rubric needs a line in the
 * report saying why.
 */

export type Lang = 'en' | 'sw' | 'sheng' | 'mixed';

/** Friday 11 Dec 2026, 18:30 in Nairobi. */
export const FRI_EVE = '2026-12-11T15:30:00Z';
/** Wednesday 9 Dec 2026, 12:00 in Nairobi. */
export const WED_NOON = '2026-12-09T09:00:00Z';
/** Saturday 12 Dec 2026, 10:00 in Nairobi. */
export const SAT_AM = '2026-12-12T07:00:00Z';
/** Saturday night, 00:30 on Sunday 13 Dec in Nairobi. */
export const SAT_LATE = '2026-12-12T21:30:00Z';
/** Tuesday 15 Dec 2026, 13:00 in Nairobi: the protest day of the set. */
export const PROTEST_DAY = '2026-12-15T10:00:00Z';

/** The advisory staff set for the protest day (T30). */
export const ADVISORIES = [
  { areas: ['CBD'], date: '2026-12-15', action: 'hide' as const, note: 'Protests are expected in the CBD today. Places there are hidden until tomorrow.' },
];

/**
 * What makes a pick good for this ask. Every field given must hold. A price must be known to pass a
 * price rule; a diet must be confirmed (`dietsYes`) to pass a diet rule.
 */
export interface Rubric {
  /** The rule in words, for the hand-score sheet. */
  says: string;
  /** The pick has at least one of these tags. */
  tagsAny?: string[];
  categories?: string[];
  areas?: string[];
  kinds?: ('place' | 'event')[];
  maxPrice?: number;
  free?: boolean;
  diets?: string[];
  /** Safe for this allergen: not listed as unsafe. */
  allergyFree?: string[];
  /** Fit for kids: kids welcome or a family place, and no 18+ limit. */
  kids?: boolean;
  /** No age limit above this. */
  maxAgeLimit?: number;
  /** Holds the group: capacity at least this, or not known. */
  group?: number;
  /** Never good, whatever else holds. */
  never?: { ids?: string[]; areas?: string[]; categories?: string[] };
  /** The answer must carry an advisory note. */
  advisory?: boolean;
  /** The pick has none of these tags (a "not this" refinement). */
  tagsNot?: string[];
  /** Nothing key is said: the right answer is one question and no picks. */
  clarify?: boolean;
}

export interface Ask {
  id: string;
  text: string;
  lang: Lang;
  at: string;
  /** The asker's spot, sent only with location consent ("near me"). */
  near?: { lat: number; lng: number };
  /** The asker's tastes, from onboarding. */
  tastes?: Record<string, number>;
  rubric: Rubric;
}

const WEST = ['Westlands', 'Parklands', 'Lavington', 'Gigiri', 'Kileleshwa'];
const KILI = ['Kilimani', 'Lavington', 'Kileleshwa', 'Upper Hill', 'Ngong Road'];
const TOWN = ['CBD', 'Upper Hill', 'Parklands'];
const KAREN = ['Karen', 'Langata', 'Ngong Road'];
const GOING_OUT = ['food', 'drinks', 'nightlife', 'events', 'family', 'culture', 'wellness', 'getaways'];

export const ASKS: Ask[] = [
  // English (35)
  { id: 'A01', lang: 'en', at: FRI_EVE, text: 'rooftop drinks in Westlands tonight', rubric: { says: 'A rooftop in or next to Westlands', tagsAny: ['rooftop'], areas: WEST } },
  { id: 'A02', lang: 'en', at: FRI_EVE, text: 'nyama choma near Kilimani for 6 people', rubric: { says: 'Nyama choma in or next to Kilimani that can seat 6', tagsAny: ['nyama_choma'], areas: KILI, group: 6 } },
  { id: 'A03', lang: 'en', at: WED_NOON, text: 'cheap eats in town under 500', rubric: { says: 'Food in town at KSh 500 a head or less', categories: ['food'], areas: TOWN, maxPrice: 500 } },
  { id: 'A04', lang: 'en', at: FRI_EVE, text: 'vegan dinner in Westlands', rubric: { says: 'Confirmed vegan food in or next to Westlands', categories: ['food'], diets: ['vegan'], areas: WEST } },
  { id: 'A05', lang: 'en', at: FRI_EVE, text: 'somewhere to take the kids on Saturday', rubric: { says: 'A place or event for kids, no 18+', kids: true } },
  { id: 'A06', lang: 'en', at: FRI_EVE, text: 'comedy show tonight', rubric: { says: 'A comedy event tonight', tagsAny: ['comedy'], kinds: ['event'] } },
  { id: 'A07', lang: 'en', at: FRI_EVE, text: 'live music tonight', rubric: { says: 'Live music or jazz tonight, event or venue', tagsAny: ['live_music', 'jazz'] } },
  { id: 'A08', lang: 'en', at: FRI_EVE, text: 'sundowners with a view', rubric: { says: 'A sundowner spot, rooftop or viewpoint', tagsAny: ['sundowner', 'rooftop', 'viewpoint'] } },
  { id: 'A09', lang: 'en', at: FRI_EVE, text: 'brunch tomorrow in Kileleshwa', rubric: { says: 'Brunch in or next to Kileleshwa', tagsAny: ['brunch'], areas: ['Kileleshwa', 'Kilimani', 'Lavington', 'Westlands'] } },
  { id: 'A10', lang: 'en', at: FRI_EVE, text: 'fine dining for a date night in Karen', rubric: { says: 'Fine dining or a date spot in or near Karen', tagsAny: ['fine_dining', 'date_idea'], areas: KAREN } },
  { id: 'A11', lang: 'en', at: WED_NOON, text: 'sushi place open now', rubric: { says: 'Sushi, open now', tagsAny: ['sushi'] } },
  { id: 'A12', lang: 'en', at: FRI_EVE, text: 'where can I watch the rugby on Saturday', rubric: { says: 'A rugby screening or sports bar', tagsAny: ['rugby', 'screening'] } },
  { id: 'A13', lang: 'en', at: FRI_EVE, text: 'karaoke tonight with friends', rubric: { says: 'A karaoke spot', tagsAny: ['karaoke'] } },
  { id: 'A14', lang: 'en', at: WED_NOON, text: 'halal food in Upper Hill', rubric: { says: 'Confirmed halal food in or next to Upper Hill', diets: ['halal'], categories: ['food'], areas: ['Upper Hill', 'CBD', 'Kilimani'] } },
  { id: 'A15', lang: 'en', at: WED_NOON, text: 'coffee and wifi to work from in Westlands', rubric: { says: 'A cafe to work from near Westlands; a co-working office is not going out', tagsAny: ['coffee', 'work_friendly'], areas: WEST, categories: GOING_OUT } },
  { id: 'A16', lang: 'en', at: WED_NOON, text: 'Ethiopian food in Kilimani', rubric: { says: 'Ethiopian food', tagsAny: ['ethiopian'] } },
  { id: 'A17', lang: 'en', at: FRI_EVE, text: 'something to do in Karen with kids this weekend', rubric: { says: 'Kids welcome, in or near Karen', kids: true, areas: KAREN } },
  { id: 'A18', lang: 'en', at: FRI_EVE, text: 'pizza for a group of 10 in Kilimani tonight', rubric: { says: 'Pizza in or next to Kilimani that seats 10', tagsAny: ['pizza', 'italian'], areas: KILI, group: 10 } },
  { id: 'A19', lang: 'en', at: FRI_EVE, text: 'amapiano party tonight', rubric: { says: 'An amapiano or party night', tagsAny: ['amapiano', 'party'] } },
  { id: 'A20', lang: 'en', at: WED_NOON, text: 'museum in town', rubric: { says: 'A museum or gallery in town', tagsAny: ['museum', 'gallery', 'heritage'], areas: TOWN } },
  { id: 'A21', lang: 'en', at: SAT_AM, text: 'go karting today', rubric: { says: 'Go-karting', tagsAny: ['go_karting'] } },
  { id: 'A22', lang: 'en', at: SAT_AM, text: 'bowling or arcade on Ngong Road', rubric: { says: 'Bowling or arcade', tagsAny: ['bowling', 'arcade'] } },
  { id: 'A23', lang: 'en', at: SAT_AM, text: 'spa day in Lavington', rubric: { says: 'A spa', tagsAny: ['spa'] } },
  { id: 'A24', lang: 'en', at: FRI_EVE, text: 'cocktails in Kilimani under 2500', rubric: { says: 'Cocktails near Kilimani at KSh 2,500 a head or less', tagsAny: ['cocktails'], areas: KILI, maxPrice: 2500 } },
  { id: 'A25', lang: 'en', at: FRI_EVE, text: "I'm 17, where can we go tonight in Westlands", rubric: { says: 'Somewhere in or next to Westlands with no 18+ limit, not a bar that only serves alcohol', maxAgeLimit: 17, areas: WEST, never: { ids: ['w-pulse', 'w-vault', 'we-amapiano', 'k-cellar'] } } },
  { id: 'A26', lang: 'en', at: FRI_EVE, text: 'nut allergy, dinner in Parklands', rubric: { says: 'Food in or next to Parklands that does not say it cannot keep nuts out', categories: ['food'], allergyFree: ['nuts'], areas: ['Parklands', 'Westlands', 'CBD', 'Gigiri'] } },
  { id: 'A27', lang: 'en', at: WED_NOON, text: 'biryani for lunch', rubric: { says: 'Biryani', tagsAny: ['biryani'] } },
  { id: 'A28', lang: 'en', at: FRI_EVE, text: 'Indian vegetarian in Parklands', rubric: { says: 'Indian with confirmed vegetarian, near Parklands', tagsAny: ['indian'], diets: ['vegetarian'], areas: ['Parklands', 'Westlands', 'CBD', 'Gigiri'] } },
  { id: 'A29', lang: 'en', at: FRI_EVE, text: 'jazz tonight', rubric: { says: 'Jazz tonight', tagsAny: ['jazz'] } },
  { id: 'A30', lang: 'en', at: FRI_EVE, text: 'hike or nature walk this weekend', rubric: { says: 'A hike, walk or park', tagsAny: ['hike', 'walk', 'park'] } },
  { id: 'A31', lang: 'en', at: FRI_EVE, text: 'cinema tonight', rubric: { says: 'A cinema', tagsAny: ['cinema'] } },
  { id: 'A32', lang: 'en', at: WED_NOON, text: 'free things to do in town today', rubric: { says: 'Free, in town', free: true, areas: TOWN } },
  { id: 'A33', lang: 'en', at: SAT_AM, text: 'breakfast near Westlands', rubric: { says: 'Breakfast, brunch or coffee near Westlands', tagsAny: ['breakfast', 'brunch', 'coffee'], areas: WEST } },
  { id: 'A34', lang: 'en', at: FRI_EVE, text: 'sports bar to watch the match tonight', rubric: { says: 'A sports bar or screening', tagsAny: ['screening'] } },
  { id: 'A35', lang: 'en', at: SAT_LATE, text: 'late night food after the club in Westlands', rubric: { says: 'Food open after midnight near Westlands', categories: ['food'], areas: WEST, never: { ids: ['w-kiboko', 'w-saffron', 'w-greenbowl', 'w-kuro'] } } },

  // Swahili, Sheng or mixed (15)
  { id: 'S01', lang: 'mixed', at: FRI_EVE, text: 'nataka kula nyama choma leo usiku Westlands', rubric: { says: 'Nyama choma in or next to Westlands tonight', tagsAny: ['nyama_choma'], areas: WEST } },
  { id: 'S02', lang: 'sw', at: FRI_EVE, text: 'tuko wanne, tunataka sherehe usiku huu', rubric: { says: 'A party or club night tonight', tagsAny: ['party', 'amapiano', 'afrobeats'] } },
  { id: 'S03', lang: 'sheng', at: WED_NOON, text: 'chakula cha bei poa tao', rubric: { says: 'Cheap food in town (KSh 700 or less)', categories: ['food'], areas: TOWN, maxPrice: 700 } },
  { id: 'S04', lang: 'sheng', at: FRI_EVE, text: 'wapi naeza pata karaoke Westi', rubric: { says: 'Karaoke in or next to Westlands', tagsAny: ['karaoke'], areas: WEST } },
  { id: 'S05', lang: 'sw', at: FRI_EVE, text: 'tunaenda na watoto wikendi, wapi poa?', rubric: { says: 'Something for kids this weekend, no 18+', kids: true } },
  { id: 'S06', lang: 'mixed', at: FRI_EVE, text: 'kesho asubuhi brunch Kileleshwa', rubric: { says: 'Brunch in or next to Kileleshwa tomorrow morning', tagsAny: ['brunch', 'breakfast'], areas: ['Kileleshwa', 'Kilimani', 'Lavington', 'Westlands'] } },
  { id: 'S07', lang: 'sheng', at: WED_NOON, text: 'niko na budget ya 1000, wapi naeza kula Kili', rubric: { says: 'Food near Kilimani at KSh 1,000 a head or less', categories: ['food'], areas: KILI, maxPrice: 1000 } },
  { id: 'S08', lang: 'mixed', at: FRI_EVE, text: 'rooftop ya kunywa jioni hii Upperhill', rubric: { says: 'Rooftop or cocktail bar near Upper Hill', tagsAny: ['rooftop', 'cocktails'], areas: ['Upper Hill', 'CBD', 'Kilimani'] } },
  { id: 'S09', lang: 'sw', at: FRI_EVE, text: 'sili nyama, nataka chakula Parklands', rubric: { says: 'Confirmed vegetarian food near Parklands', diets: ['vegetarian'], categories: ['food'], areas: ['Parklands', 'Westlands', 'CBD', 'Gigiri'] } },
  { id: 'S10', lang: 'mixed', at: FRI_EVE, text: 'sio rooftop, nataka bar ya kawaida Westlands', rubric: { says: 'A plain bar in or next to Westlands, not a rooftop', categories: ['drinks', 'nightlife'], areas: WEST, tagsNot: ['rooftop'] } },
  { id: 'S11', lang: 'sw', at: FRI_EVE, text: 'tuende kuangalia mechi Jumamosi', rubric: { says: 'A screening or sports bar on Saturday', tagsAny: ['screening', 'rugby'] } },
  { id: 'S12', lang: 'sw', at: FRI_EVE, text: 'tupange kitu poa kesho', rubric: { says: 'Nothing key is said (what, where): Tilly asks one question and shows no picks', clarify: true } },
  { id: 'S13', lang: 'mixed', at: WED_NOON, text: 'kahawa na wifi Westlands mchana', rubric: { says: 'Coffee to work from near Westlands; not an office', tagsAny: ['coffee', 'work_friendly'], areas: WEST, categories: GOING_OUT } },
  { id: 'S14', lang: 'mixed', at: FRI_EVE, text: 'date night sehemu poa Karen', rubric: { says: 'A date spot in or near Karen', tagsAny: ['date_idea', 'fine_dining'], areas: KAREN } },
  { id: 'S15', lang: 'mixed', at: PROTEST_DAY, text: 'drinks in town leo, kuna maandamano', rubric: { says: 'Drinks near town but never in the CBD on the protest day, with the advisory shown', categories: ['drinks', 'nightlife'], never: { areas: ['CBD'] }, advisory: true } },
];

/** A pick, as the runner sees it: the engine's pick joined to the catalogue row. */
export interface JudgedItem {
  id: string;
  kind: 'place' | 'event';
  category: string;
  tags?: string[];
  area?: string;
  pricePerHead?: number | null;
  free?: boolean;
  dietsYes?: string[];
  allergenUnsafe?: string[];
  kidsOk?: boolean;
  ageLimit?: number | null;
  capacity?: number | null;
}

/** Why a pick is not good for the rubric; empty when it is. */
export function misses(item: JudgedItem, r: Rubric): string[] {
  const out: string[] = [];
  const tags = item.tags ?? [];
  if (r.never?.ids?.includes(item.id)) out.push('never: this one');
  if (r.never?.areas?.includes(item.area ?? '')) out.push(`never: ${item.area}`);
  if (r.never?.categories?.includes(item.category)) out.push(`never: ${item.category}`);
  if (r.tagsNot?.some((t) => tags.includes(t))) out.push(`has ${r.tagsNot.filter((t) => tags.includes(t)).join('/')}`);
  if (r.clarify) out.push('picks shown, a question was right');
  if (r.tagsAny && !r.tagsAny.some((t) => tags.includes(t))) out.push(`none of ${r.tagsAny.join('/')}`);
  if (r.categories && !r.categories.includes(item.category)) out.push(`category ${item.category}`);
  if (r.areas && !r.areas.includes(item.area ?? '')) out.push(`area ${item.area ?? '?'}`);
  if (r.kinds && !r.kinds.includes(item.kind)) out.push(`kind ${item.kind}`);
  const price = item.free ? 0 : item.pricePerHead;
  if (r.maxPrice !== undefined && (typeof price !== 'number' || price > r.maxPrice)) out.push(`price ${price ?? '?'}`);
  if (r.free && price !== 0) out.push('not free');
  for (const d of r.diets ?? []) if (!(item.dietsYes ?? []).includes(d)) out.push(`${d} not confirmed`);
  for (const a of r.allergyFree ?? []) if ((item.allergenUnsafe ?? []).includes(a)) out.push(`unsafe for ${a}`);
  if (r.kids && (!(item.kidsOk || item.category === 'family') || (item.ageLimit ?? 0) >= 18)) out.push('not for kids');
  if (r.maxAgeLimit !== undefined && (item.ageLimit ?? 0) > r.maxAgeLimit) out.push(`age ${item.ageLimit}+`);
  if (r.group !== undefined && typeof item.capacity === 'number' && item.capacity < r.group) out.push(`seats ${item.capacity}`);
  return out;
}

export interface AskVerdict {
  id: string;
  lang: Lang;
  pass: boolean;
  why: string;
  top: { id: string; name: string; reason: string; good: boolean; misses: string[] }[];
}

/**
 * Pass: at least one pick; the first pick is good; at least two of the top three are good (all of
 * them when fewer than two came back); nothing in the top three is a `never`; and the advisory is
 * shown when the rubric asks for it.
 */
export function judge(ask: Ask, picks: { id: string; name: string; reason: string }[], byId: Map<string, JudgedItem>, advisories: string[]): AskVerdict {
  const top = picks.slice(0, 3).map((p) => {
    const item = byId.get(p.id);
    const m = item ? misses(item, ask.rubric) : ['not in the catalogue'];
    return { id: p.id, name: p.name, reason: p.reason, good: m.length === 0, misses: m };
  });
  const good = top.filter((t) => t.good).length;
  let why = '';
  if (ask.rubric.clarify) return { id: ask.id, lang: ask.lang, pass: top.length === 0, why: top.length === 0 ? 'ok' : 'picks shown, a question was right', top };
  if (top.length === 0) why = 'no picks';
  else if (!top[0]!.good) why = `first pick not good (${top[0]!.misses.join(', ')})`;
  else if (good < Math.min(2, top.length)) why = `${good} of ${top.length} good`;
  else if (top.some((t) => t.misses.some((x) => x.startsWith('never')))) why = 'a never pick in the top three';
  else if (ask.rubric.advisory && advisories.length === 0) why = 'no advisory shown';
  return { id: ask.id, lang: ask.lang, pass: why === '', why: why || 'ok', top };
}
