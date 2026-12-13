/**
 * A fixed, made-up Nairobi catalogue for the 50-ask set (plan/19 3b.2, T8).
 *
 * Every venue and event name is invented. Areas, prices and hours are realistic for Nairobi, but no
 * row is a real business and no row holds anyone's data. Friends' saves are counts for a made-up
 * asker. The shape is the engine's `EngineItem` (packages/ranking/src/engine/types.ts), written
 * out here so this package does not depend on the ranking package.
 */

export type Hours = Partial<Record<0 | 1 | 2 | 3 | 4 | 5 | 6, [string, string][]>>;
export interface Counts { saves: number; pitches: number; takes: number }

export interface CatalogueItem {
  id: string;
  kind: 'place' | 'event';
  name: string;
  category: string;
  tags?: string[];
  area?: string;
  lat?: number;
  lng?: number;
  pricePerHead?: number | null;
  free?: boolean;
  status?: string;
  hours?: Hours | null;
  startsAt?: string;
  endsAt?: string;
  capacity?: number | null;
  ageLimit?: number | null;
  dietsYes?: string[];
  allergenSafe?: string[];
  allergenUnsafe?: string[];
  alcoholOnly?: boolean;
  kidsOk?: boolean;
  setting?: 'indoor' | 'outdoor' | 'both';
  rating?: number;
  ratingCount?: number;
  friendsSaved?: number;
  activity?: { recent: Counts; baseline: Counts; categoryBaseline?: Counts };
  listedWeeks?: number;
  promoted?: boolean;
}

/** Rough neighbourhood centres (public geography), the same as fixtures/areas.ts. */
export const CENTRES: Record<string, { lat: number; lng: number }> = {
  Westlands: { lat: -1.2676, lng: 36.8108 },
  Parklands: { lat: -1.2615, lng: 36.8237 },
  Kilimani: { lat: -1.2921, lng: 36.7856 },
  Kileleshwa: { lat: -1.2806, lng: 36.7838 },
  Lavington: { lat: -1.2777, lng: 36.7684 },
  Karen: { lat: -1.3197, lng: 36.7073 },
  Langata: { lat: -1.3389, lng: 36.7617 },
  CBD: { lat: -1.2864, lng: 36.8172 },
  'Upper Hill': { lat: -1.2995, lng: 36.8155 },
  'Ngong Road': { lat: -1.3, lng: 36.77 },
  Gigiri: { lat: -1.2335, lng: 36.8028 },
  'South B': { lat: -1.3105, lng: 36.835 },
  'Thika Road': { lat: -1.2195, lng: 36.888 },
};

const ALL = [0, 1, 2, 3, 4, 5, 6] as const;
function daily(from: string, to: string, days: readonly number[] = ALL): Hours {
  const h: Hours = {};
  for (const d of days) h[d as 0] = [[from, to]];
  return h;
}
const RESTO = daily('11:00', '23:00');
const GRILL = daily('12:00', '00:00');
const CAFE = daily('07:00', '18:00');
const BRUNCH = daily('08:00', '16:00');
const BAR: Hours = { ...daily('16:00', '02:00', [0, 1, 2, 3, 4]), ...daily('16:00', '04:00', [5, 6]) };
const CLUB = daily('21:00', '05:00', [3, 4, 5, 6]);
const DAYTIME = daily('09:00', '17:00');
const LATE_FOOD = daily('18:00', '05:00');

const c = (n: number): Counts => ({ saves: n, pitches: Math.round(n / 4), takes: Math.round(n / 5) });
const FLAT_BIG = { recent: c(120), baseline: c(118), categoryBaseline: c(10) };
const RISING = { recent: c(14), baseline: c(3), categoryBaseline: c(8) };

let n = 0;
/** A small offset per row so places in one area are not on one point. */
function at(area: string): { lat: number; lng: number } {
  const ctr = CENTRES[area]!;
  n += 1;
  return { lat: ctr.lat + ((n % 5) - 2) * 0.002, lng: ctr.lng + ((n % 7) - 3) * 0.002 };
}

function place(id: string, name: string, area: string, category: string, tags: string[], price: number | null, hours: Hours | null, extra: Partial<CatalogueItem> = {}): CatalogueItem {
  return { id, kind: 'place', name, category, tags, area, ...at(area), pricePerHead: price, hours, ...extra };
}

function event(id: string, name: string, area: string, category: string, tags: string[], price: number, startsAt: string, extra: Partial<CatalogueItem> = {}): CatalogueItem {
  return { id, kind: 'event', name, category, tags, area, ...at(area), pricePerHead: price, free: price === 0, startsAt, ...extra };
}

export const CATALOGUE: CatalogueItem[] = [
  // Westlands
  place('w-anga', 'Anga Rooftop', 'Westlands', 'drinks', ['rooftop', 'cocktails', 'sundowner'], 2500, BAR, { rating: 4.4, ratingCount: 80, friendsSaved: 3, activity: RISING, capacity: 80 }),
  place('w-kiboko', 'Kiboko Grill House', 'Westlands', 'food', ['nyama_choma'], 1200, GRILL, { dietsYes: [], capacity: 60, rating: 4.1, ratingCount: 40 }),
  place('w-saffron', 'Saffron Lane', 'Westlands', 'food', ['indian', 'biryani', 'curry'], 1800, RESTO, { dietsYes: ['vegetarian', 'vegan', 'halal'], allergenUnsafe: ['nuts'], capacity: 70 }),
  place('w-pulse', 'Pulse Lounge', 'Westlands', 'nightlife', ['afrobeats', 'amapiano', 'party'], 1500, CLUB, { ageLimit: 18, alcoholOnly: true, friendsSaved: 5 }),
  place('w-mtaa', 'Mtaa Coffee Lab', 'Westlands', 'food', ['coffee', 'work_friendly', 'breakfast'], 600, CAFE, { dietsYes: ['vegetarian', 'vegan'], kidsOk: true }),
  place('w-kuro', 'Sushi Kuro', 'Westlands', 'food', ['sushi', 'seafood', 'date_idea'], 3500, RESTO, { dietsYes: [], allergenUnsafe: ['fish', 'shellfish'], rating: 4.6, ratingCount: 55 }),
  place('w-karaoke', 'Westi Karaoke Box', 'Westlands', 'nightlife', ['karaoke'], 1200, BAR, { capacity: 30 }),
  place('w-tap', 'Tap and Barrel', 'Westlands', 'drinks', ['happy_hour', 'screening', 'rugby'], 1000, BAR, { capacity: 200, activity: FLAT_BIG, rating: 4.0, ratingCount: 300 }),
  place('w-greenbowl', 'Green Bowl', 'Westlands', 'food', ['healthy'], 900, RESTO, { dietsYes: ['vegetarian', 'vegan', 'gluten_free'], allergenSafe: ['nuts', 'gluten'], kidsOk: true }),
  place('w-vault', 'The Vault Club', 'Westlands', 'nightlife', ['party', 'amapiano'], 2000, CLUB, { ageLimit: 18, promoted: true }),
  place('w-nightowl', 'Night Owl Kibanda', 'Westlands', 'food', ['cheap_eats', 'nyama_choma'], 400, LATE_FOOD, { dietsYes: [] }),
  place('w-cowork', 'Westlands Desk Hub', 'Westlands', 'business', ['work_friendly', 'coffee'], 800, CAFE),
  place('w-suites', 'Mlima Suites', 'Westlands', 'hospitality', ['staycation', 'day_pass', 'swimming'], 6000, daily('06:00', '22:00')),
  place('w-oldtavern', 'Old Tavern', 'Westlands', 'drinks', ['happy_hour'], 800, BAR, { status: 'closed_permanently', friendsSaved: 6 }),
  place('w-pharmacy', 'Westlands Late Chemist', 'Westlands', 'other', [], null, daily('08:00', '23:00')),
  event('we-amapiano', 'Amapiano Friday', 'Westlands', 'nightlife', ['amapiano', 'party'], 1000, '2026-12-11T19:00:00Z', { ageLimit: 18 }),
  event('we-comedy', 'Comedy Night Westi', 'Westlands', 'events', ['comedy'], 800, '2026-12-11T17:00:00Z', { friendsSaved: 2 }),
  event('we-jazz', 'Jazz on the Terrace', 'Westlands', 'events', ['jazz', 'live_music'], 1500, '2026-12-11T16:30:00Z'),
  event('we-quiz', 'Early Quiz Hour', 'Westlands', 'events', ['quiz'], 0, '2026-12-11T14:00:00Z'),

  // Kilimani
  place('k-mama', 'Mama Mboga Kitchen', 'Kilimani', 'food', ['cheap_eats'], 500, RESTO, { dietsYes: ['vegetarian'], kidsOk: true, capacity: 40 }),
  place('k-ethio', 'Ethio Corner', 'Kilimani', 'food', ['ethiopian'], 1100, RESTO, { dietsYes: ['vegetarian', 'vegan'], capacity: 50, rating: 4.5, ratingCount: 70 }),
  place('k-fuoco', 'Pizza Fuoco', 'Kilimani', 'food', ['pizza', 'italian'], 1400, RESTO, { dietsYes: ['vegetarian'], kidsOk: true, capacity: 50, friendsSaved: 1 }),
  place('k-brew', 'Kili Brew Garden', 'Kilimani', 'drinks', ['live_music', 'beer'], 1300, BAR, { setting: 'outdoor', friendsSaved: 2, capacity: 120 }),
  place('k-curry', 'Curry Leaf', 'Kilimani', 'food', ['indian', 'curry', 'biryani'], 1300, RESTO, { dietsYes: ['vegetarian', 'vegan', 'halal'], capacity: 45 }),
  place('k-yaya', 'Yaya Skyline Bar', 'Kilimani', 'drinks', ['rooftop', 'cocktails'], 2200, BAR, { rating: 4.3, ratingCount: 35 }),
  place('k-board', 'Board Room Games Cafe', 'Kilimani', 'family', ['board_games', 'kids'], 800, daily('10:00', '22:00'), { kidsOk: true, setting: 'indoor' }),
  place('k-cellar', 'Kili Wine Cellar', 'Kilimani', 'drinks', ['wine', 'date_idea'], 3000, BAR, { alcoholOnly: true }),
  place('k-choma', 'Choma Base Kilimani', 'Kilimani', 'food', ['nyama_choma'], 1000, null, { dietsYes: [] }),
  event('ke-openmic', 'Open Mic Poetry', 'Kilimani', 'events', ['open_mic'], 0, '2026-12-11T16:00:00Z'),
  event('ke-salsa', 'Salsa Social', 'Kilimani', 'events', ['salsa', 'dance'], 700, '2026-12-12T16:00:00Z'),

  // Kileleshwa and Lavington
  place('kl-brunch', 'Leshwa Brunch Club', 'Kileleshwa', 'food', ['brunch', 'breakfast'], 1500, BRUNCH, { dietsYes: ['vegetarian'], kidsOk: true, rating: 4.4, ratingCount: 60 }),
  place('kl-deck', 'Sundowner Deck', 'Kileleshwa', 'drinks', ['sundowner', 'viewpoint', 'cocktails'], 1800, BAR, { setting: 'outdoor' }),
  place('l-garden', 'Lavi Garden Cafe', 'Lavington', 'food', ['brunch', 'kids', 'playground'], 1200, BRUNCH, { kidsOk: true, setting: 'outdoor', dietsYes: ['vegetarian'] }),
  place('l-sports', 'Valley Sports Bar', 'Lavington', 'drinks', ['screening', 'rugby'], 900, BAR, { capacity: 150 }),
  place('l-spa', 'Spa Haven', 'Lavington', 'wellness', ['spa'], 4000, daily('10:00', '20:00')),

  // Karen and Langata
  place('ka-twiga', 'Twiga Lookout Centre', 'Karen', 'family', ['wildlife', 'kids'], 1500, DAYTIME, { kidsOk: true, setting: 'outdoor' }),
  place('ka-garden', 'Karen Garden Grill', 'Karen', 'food', ['nyama_choma', 'kids'], 1800, GRILL, { kidsOk: true, setting: 'outdoor', capacity: 150, dietsYes: [] }),
  place('ka-ndege', 'Ndege Bistro', 'Karen', 'food', ['fine_dining', 'date_idea', 'italian'], 4500, RESTO, { dietsYes: ['vegetarian'], rating: 4.7, ratingCount: 45 }),
  place('ka-horse', 'Karen Horse Trails', 'Karen', 'family', ['horse_riding'], 3000, daily('08:00', '17:00'), { kidsOk: true, setting: 'outdoor' }),
  place('ka-udongo', 'Udongo Pottery Studio', 'Karen', 'culture', ['pottery', 'workshop'], 2500, daily('10:00', '17:00'), { kidsOk: true }),
  place('la-walk', 'Langata Forest Walk', 'Langata', 'family', ['park', 'walk', 'hike'], 0, daily('06:00', '18:00'), { free: true, kidsOk: true, setting: 'outdoor' }),
  place('la-moto', 'Moto Grill Langata', 'Langata', 'food', ['nyama_choma'], 2500, GRILL, { capacity: 300, activity: FLAT_BIG, rating: 4.3, ratingCount: 200, dietsYes: [] }),

  // CBD and Upper Hill
  place('c-biryani', 'Tao Biryani House', 'CBD', 'food', ['biryani', 'cheap_eats'], 450, RESTO, { dietsYes: ['halal'] }),
  place('c-jazz', 'City Jazz Cellar', 'CBD', 'drinks', ['jazz', 'live_music'], 1200, BAR),
  place('c-gallery', 'Uhuru Lane Gallery', 'CBD', 'culture', ['gallery'], 0, daily('09:00', '18:00'), { free: true, kidsOk: true }),
  place('c-kibanda', 'Mjini Kibanda', 'CBD', 'food', ['cheap_eats', 'nyama_choma'], 300, daily('06:00', '22:00'), { dietsYes: [] }),
  place('c-museum', 'Heritage House Museum', 'CBD', 'culture', ['museum', 'heritage'], 500, daily('09:30', '17:30'), { kidsOk: true }),
  place('c-rooftop', 'Tao Rooftop', 'CBD', 'drinks', ['rooftop', 'cocktails'], 1500, BAR),
  event('ce-afro', 'Afrobeats Live Tao', 'CBD', 'nightlife', ['afrobeats', 'live_music', 'party'], 800, '2026-12-11T18:00:00Z', { ageLimit: 18 }),
  place('u-hilltop', 'Hill Top Lounge', 'Upper Hill', 'drinks', ['cocktails', 'rooftop'], 2000, BAR),
  place('u-halal', 'Hill Halal Grill', 'Upper Hill', 'food', ['nyama_choma'], 1300, GRILL, { dietsYes: ['halal'] }),

  // Parklands, Gigiri
  place('p-chaat', 'Parklands Chaat House', 'Parklands', 'food', ['indian', 'cheap_eats'], 700, RESTO, { dietsYes: ['vegetarian', 'vegan', 'halal'], allergenUnsafe: ['nuts'] }),
  place('p-dosa', 'Dosa Junction', 'Parklands', 'food', ['indian'], 900, RESTO, { dietsYes: ['vegetarian', 'vegan'], allergenSafe: ['nuts'] }),
  place('p-sports', 'Parklands Sports Bar', 'Parklands', 'drinks', ['screening', 'rugby'], 900, BAR, { capacity: 100 }),
  place('g-terrace', 'Gigiri Garden Terrace', 'Gigiri', 'food', ['brunch', 'date_idea'], 2500, BRUNCH, { setting: 'outdoor', dietsYes: ['vegetarian'] }),
  place('g-bluedoor', 'Blue Door Bistro', 'Gigiri', 'food', ['fine_dining', 'italian'], 3800, RESTO, { dietsYes: ['vegetarian'] }),

  // Ngong Road, South B, Thika Road
  place('n-bowl', 'Junction Bowling and Arcade', 'Ngong Road', 'family', ['bowling', 'arcade'], 1000, daily('10:00', '23:00'), { kidsOk: true, setting: 'indoor' }),
  place('n-cinema', 'Junction Cinema', 'Ngong Road', 'culture', ['cinema'], 700, daily('10:00', '00:00'), { kidsOk: true, setting: 'indoor' }),
  place('n-karts', 'Ngong Road Go-Kart Arena', 'Ngong Road', 'family', ['go_karting'], 2000, daily('10:00', '20:00'), { kidsOk: true, setting: 'outdoor' }),
  place('sb-choma', 'South B Choma Point', 'South B', 'food', ['nyama_choma', 'cheap_eats'], 700, GRILL, { dietsYes: [], capacity: 80 }),
  place('sb-karaoke', 'Mtaani Karaoke', 'South B', 'nightlife', ['karaoke'], 600, BAR),
  place('t-hub', 'Roysambu Rooftop Hub', 'Thika Road', 'drinks', ['rooftop', 'party', 'afrobeats'], 1000, BAR, { listedWeeks: 3, activity: { recent: c(6), baseline: c(4) } }),
  place('t-pool', 'Kasarani Pool Club', 'Thika Road', 'family', ['swimming'], 500, daily('08:00', '18:00'), { kidsOk: true, setting: 'outdoor' }),

  // Weekend events
  event('se-jazzbrunch', 'Saturday Jazz Brunch', 'Gigiri', 'events', ['jazz', 'brunch', 'live_music'], 2000, '2026-12-12T08:00:00Z'),
  event('se-funday', 'Kids Fun Day', 'Karen', 'family', ['kids', 'playground'], 0, '2026-12-12T07:00:00Z', { kidsOk: true }),
  event('se-amapiano', 'Amapiano Saturday', 'Thika Road', 'nightlife', ['amapiano', 'party'], 1000, '2026-12-12T19:00:00Z', { ageLimit: 18 }),
  event('se-rugby', 'Rugby Screening', 'Parklands', 'events', ['screening', 'rugby'], 0, '2026-12-12T13:00:00Z'),
  event('su-yoga', 'Sunday Yoga in the Park', 'Gigiri', 'wellness', ['yoga'], 500, '2026-12-13T04:30:00Z'),
];

/** Area neighbours, as fixtures/areas.ts has them. */
export const NEIGHBOURS: Record<string, string[]> = {
  Westlands: ['Parklands', 'Lavington', 'Gigiri', 'Kileleshwa'],
  Parklands: ['Westlands', 'CBD', 'Gigiri'],
  Kilimani: ['Lavington', 'Kileleshwa', 'Upper Hill', 'Ngong Road'],
  Kileleshwa: ['Kilimani', 'Lavington', 'Westlands'],
  Lavington: ['Kilimani', 'Kileleshwa', 'Westlands'],
  Karen: ['Langata', 'Ngong Road'],
  Langata: ['Karen', 'South B'],
  CBD: ['Upper Hill', 'Parklands'],
  'Upper Hill': ['CBD', 'Kilimani'],
  'Ngong Road': ['Kilimani', 'Karen'],
  Gigiri: ['Westlands', 'Parklands'],
  'South B': ['Langata', 'CBD'],
  'Thika Road': ['Parklands'],
};
