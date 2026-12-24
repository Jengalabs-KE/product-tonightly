/**
 * In-memory mocks of every tool, backed by the made-up fixtures.
 * Costs per call follow the research estimates (knowledge/research, finder report):
 * search about $5 per 1,000, a page read about 1 Firecrawl credit, a live social pull about $0.12,
 * a WhatsApp utility template about $0.004.
 */
import { areaByName } from '../../fixtures/areas.js';
import { EVENTS } from '../../fixtures/events.js';
import { PLACES } from '../../fixtures/places.js';
import { PAGES, SOCIAL, WEB_SEARCH, type SearchFixture, type SocialFixture } from '../../fixtures/web.js';
import {
  ExploreReplySchema,
  ExploreRequestSchema,
  eventCard,
  exploreWindow,
  limitOf,
  openIn,
  placeCard,
  replyWindow,
  slugOf,
  thingCard,
  type DayPart,
  type ExploreCard,
  type ExploreReply,
  type ExploreRequest,
} from '../../finder/explore.js';
import { SOFT_TAGS, isRefused } from '../../finder/rules.js';
import { checkEvent, checkPlace } from '../../guardrails/hard-limits.js';
import { CATEGORIES, THING_KINDS, type Place, type ThingKind, type ThingToDo, type TonightEvent } from '../../types.js';
import { DAY, NAIROBI, startOfLocalDay, type CityTime, type Clock } from '../../util/clock.js';
import { CounterIds, type IdMaker } from '../../util/ids.js';
import { normalise } from '../../util/text.js';
import type {
  AvailabilityCheck,
  Calendar,
  CalendarEvent,
  Costed,
  EventQuery,
  EventsSearch,
  ExtractedPage,
  FindThingsOptions,
  MapsTravel,
  MpesaStkPush,
  Notifier,
  PageExtract,
  PlaceQuery,
  PlacesSearch,
  QueueItem,
  Slot,
  SocialPost,
  SocialSearch,
  ThingsSearch,
  Tools,
  VerificationQueue,
  WebResult,
  WebSearch,
  WhatsAppMessage,
  WhatsAppSend,
} from '../interfaces.js';

export const TOOL_PRICES = {
  webSearch: 0.005,
  // Our own page reader costs nothing per page (plan/10 section 9); a hosted reader would be about $0.004.
  pageFetch: 0,
  socialPull: 0.12,
  travelTime: 0.005,
  whatsappTemplate: 0.004,
  whatsappService: 0,
};

export class ToolError extends Error {
  constructor(
    message: string,
    readonly code: 'timeout' | 'not_found' | 'not_allowed' | 'failed',
  ) {
    super(message);
    this.name = 'ToolError';
  }
  /** Timeouts and generic failures are worth a retry; the rest are not. */
  get temporary(): boolean {
    return this.code === 'timeout' || this.code === 'failed';
  }
}

const inList = (list: string[] | undefined, v: string) =>
  !list || list.length === 0 || list.some((x) => x.toLowerCase() === v.toLowerCase());
const anyTag = (want: string[] | undefined, have: string[]) =>
  !want || want.length === 0 || want.some((t) => have.includes(t));

export class MockPlaces implements PlacesSearch {
  calls = 0;
  constructor(private readonly places: Place[] = PLACES) {}
  async search(q: PlaceQuery): Promise<Costed<Place[]>> {
    this.calls++;
    const name = q.nameContains ? normalise(q.nameContains) : undefined;
    const data = this.places
      .filter((p) => p.city === q.city)
      .filter((p) => !q.categories?.length || q.categories.includes(p.category))
      .filter((p) => anyTag(q.tags, p.tags))
      .filter((p) => inList(q.areas, p.area))
      .filter((p) => !name || normalise(p.name).includes(name))
      .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))
      .slice(0, q.limit ?? 50);
    return { data, costUsd: 0 };
  }
  async get(id: string) {
    return this.places.find((p) => p.id === id);
  }
  /** Every place, counted as one read of the store (what `find_things` does in place of a search). */
  readAll(): Place[] {
    this.calls++;
    return this.places;
  }
  async findByName(city: string, name: string) {
    const n = normalise(name);
    return this.places.find((p) => p.city === city && normalise(p.name) === n);
  }
}

export class MockEvents implements EventsSearch {
  calls = 0;
  constructor(private readonly events: TonightEvent[] = EVENTS) {}
  async search(q: EventQuery): Promise<Costed<TonightEvent[]>> {
    this.calls++;
    const from = new Date(q.from).getTime();
    const to = new Date(q.to).getTime();
    const data = this.events
      .filter((e) => e.city === q.city)
      .filter((e) => {
        const s = new Date(e.start).getTime();
        const end = e.end ? new Date(e.end).getTime() : s;
        return s <= to && end >= from;
      })
      .filter((e) => !q.categories?.length || q.categories.includes(e.category))
      .filter((e) => anyTag(q.tags, e.tags))
      .filter((e) => inList(q.areas, e.area))
      .filter((e) => !q.venueId || e.venueId === q.venueId)
      .sort((a, b) => a.start.localeCompare(b.start))
      .slice(0, q.limit ?? 50);
    return { data, costUsd: 0 };
  }
  async get(id: string) {
    return this.events.find((e) => e.id === id);
  }
  /** Every event, counted as one read of the store (what `find_things` does in place of a search). */
  readAll(): TonightEvent[] {
    this.calls++;
    return this.events;
  }
  async findByTitle(city: string, title: string, onDay: string) {
    const n = normalise(title);
    return this.events.find((e) => e.city === city && normalise(e.title) === n && e.start.startsWith(onDay));
  }
}

// ---------- find_things ----------

const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];

function thing(
  id: string,
  name: string,
  area: string,
  kind: ThingKind,
  tags: string[],
  o: { open: string; close: string; days?: number[]; outdoor?: boolean; kids?: boolean; price?: number; minutes?: number; ageMin?: number; bookable?: boolean; noSource?: boolean },
): ThingToDo {
  const checkedAt = '2026-12-01T08:00:00Z';
  const site = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  return {
    id,
    name,
    city: 'Nairobi',
    area,
    kind,
    tags,
    setting: o.outdoor ? 'outdoor' : 'indoor',
    kids: o.kids ?? false,
    ageMin: o.ageMin,
    pricePerHeadKes: o.price,
    durationMinutes: o.minutes,
    hours: [{ days: o.days ?? EVERY_DAY, open: o.open, close: o.close }],
    bookable: o.bookable ?? false,
    trust: 'found',
    checkedAt,
    sources: o.noSource ? [] : [{ url: `https://${site}.example/`, label: 'Venue page', seenAt: checkedAt }],
  };
}

/**
 * Made-up things to do in Nairobi, across the ten kinds. Names are invented or public landmarks;
 * prices and hours are made up. The last two have no source, to prove such a card is never sent.
 */
export const THINGS_TO_DO: ThingToDo[] = [
  thing('th_001', 'Karura Forest Walk', 'Gigiri', 'outdoors', ['walk', 'forest', 'park', 'cycling'], { open: '06:00', close: '18:00', outdoor: true, kids: true, price: 100, minutes: 120 }),
  thing('th_002', 'Ngong Ridge Hike', 'Karen', 'outdoors', ['hike', 'viewpoint'], { open: '06:00', close: '16:00', outdoor: true, price: 600, minutes: 240 }),
  thing('th_003', 'Arboretum Picnic Lawns', 'Kileleshwa', 'outdoors', ['picnic', 'park', 'walk'], { open: '06:00', close: '18:00', outdoor: true, kids: true, price: 0 }),
  thing('th_004', 'Uhuru Park Lakeside', 'CBD', 'outdoors', ['park', 'picnic', 'walk'], { open: '06:00', close: '18:30', outdoor: true, kids: true, price: 0 }),
  thing('th_005', 'Nairobi National Park Game Drive', 'Langata', 'wildlife', ['wildlife', 'safari', 'game_drive'], { open: '06:00', close: '18:00', outdoor: true, kids: true, price: 2500, minutes: 180, bookable: true }),
  thing('th_006', 'Twiga Feeding Deck', 'Karen', 'wildlife', ['wildlife', 'giraffe'], { open: '09:00', close: '17:00', outdoor: true, kids: true, price: 1500, minutes: 60 }),
  thing('th_007', 'Nairobi National Museum', 'Parklands', 'sights_and_culture', ['museum', 'heritage', 'gallery'], { open: '08:30', close: '17:30', kids: true, price: 300, minutes: 120 }),
  thing('th_008', 'Nairobi Railway Museum', 'CBD', 'sights_and_culture', ['museum', 'heritage'], { open: '08:00', close: '17:00', kids: true, price: 200, minutes: 90 }),
  thing('th_009', 'Kilele Art Rooms', 'Kilimani', 'sights_and_culture', ['gallery', 'date_idea'], { open: '10:00', close: '18:00', days: [0, 2, 3, 4, 5, 6], price: 0, minutes: 60 }),
  thing('th_010', 'Pit Lane Go-Karting', 'Langata', 'active_and_sport', ['go_karting'], { open: '10:00', close: '19:00', outdoor: true, kids: true, ageMin: 8, price: 1800, minutes: 45 }),
  thing('th_011', 'Ridge Rock Climbing Hall', 'Westlands', 'active_and_sport', ['climbing'], { open: '09:00', close: '21:00', kids: true, price: 1200, minutes: 90 }),
  thing('th_012', 'Level Up Arcade', 'Westlands', 'games_and_fun', ['arcade'], { open: '10:00', close: '22:00', kids: true, price: 800 }),
  thing('th_013', 'Locked Room Escape', 'Kilimani', 'games_and_fun', ['escape_room', 'date_idea'], { open: '11:00', close: '22:00', ageMin: 12, price: 1500, minutes: 60, bookable: true }),
  thing('th_014', 'Putt Park Mini Golf', 'Lavington', 'games_and_fun', ['mini_golf', 'date_idea'], { open: '09:00', close: '20:00', outdoor: true, kids: true, price: 900, minutes: 60 }),
  thing('th_015', 'Clay Corner Pottery Studio', 'Karen', 'classes_and_making', ['pottery', 'workshop', 'date_idea'], { open: '10:00', close: '17:00', days: [0, 3, 4, 5, 6], kids: true, price: 2500, minutes: 120, bookable: true }),
  thing('th_016', 'Sip and Paint Loft', 'Westlands', 'classes_and_making', ['painting', 'date_idea', 'alcohol'], { open: '17:00', close: '21:00', days: [0, 4, 5, 6], ageMin: 18, price: 3000, minutes: 150, bookable: true }),
  thing('th_017', 'Mapishi Cooking School', 'Lavington', 'classes_and_making', ['cooking_class', 'workshop'], { open: '10:00', close: '14:00', days: [0, 6], kids: true, price: 3500, minutes: 180, bookable: true }),
  thing('th_018', 'Still Water Day Spa', 'Gigiri', 'wellness', ['spa', 'massage'], { open: '09:00', close: '20:00', price: 4500, minutes: 90, bookable: true }),
  thing('th_019', 'Lavington Yoga Shala', 'Lavington', 'wellness', ['yoga'], { open: '06:30', close: '19:00', price: 1000, minutes: 60 }),
  thing('th_020', 'Bounce Town Trampoline Park', 'South B', 'family_and_kids', ['trampoline', 'playground'], { open: '10:00', close: '19:00', kids: true, price: 1000, minutes: 60 }),
  thing('th_021', 'Little Explorers Play Garden', 'Karen', 'family_and_kids', ['playground'], { open: '09:00', close: '18:00', outdoor: true, kids: true, price: 500 }),
  thing('th_022', 'Starlight Drive-In Cinema', 'Thika Road', 'shows_and_screens', ['cinema', 'date_idea'], { open: '18:30', close: '23:30', outdoor: true, kids: true, price: 800, minutes: 150 }),
  thing('th_023', 'Century Screens', 'Westlands', 'shows_and_screens', ['cinema'], { open: '11:00', close: '23:30', kids: true, price: 700, minutes: 150 }),
  thing('th_024', 'Oloolua Sunset Point', 'Karen', 'views_and_sundowners', ['viewpoint', 'sundowner', 'date_idea'], { open: '15:00', close: '19:30', outdoor: true, kids: true, price: 300 }),
  thing('th_025', 'KICC Rooftop Viewing Deck', 'CBD', 'views_and_sundowners', ['viewpoint', 'sundowner'], { open: '09:00', close: '20:00', outdoor: true, kids: true, price: 500, minutes: 45 }),
  // No source: never sent.
  thing('th_090', 'Hidden Falls Trail', 'Karen', 'outdoors', ['walk', 'hike'], { open: '06:00', close: '18:00', outdoor: true, kids: true, price: 0, noSource: true }),
  thing('th_091', 'Back Room Arcade', 'Westlands', 'games_and_fun', ['arcade'], { open: '10:00', close: '22:00', kids: true, price: 500, noSource: true }),
];

const KID_TAGS = ['kids', 'family', 'kid_friendly', 'family_friendly', 'playground'];
const OUTDOOR_TAGS = ['outdoor', 'outdoors', 'garden', 'rooftop', 'terrace', 'open_air', 'picnic'];
const DATE_TAGS = ['date_idea', 'romantic'];

interface Found {
  card: ExploreCard;
  /** Ordering only; never on the card. */
  rank: number;
}

/**
 * `find_things` on the fixtures: the places and events the other mocks hold, plus the things to do.
 * The request is checked against its strict schema first, so a request with a free-text field fails.
 */
export class MockThings implements ThingsSearch {
  /** Every request received, as parsed. */
  calls: ExploreRequest[] = [];
  private readonly places: MockPlaces;
  private readonly events: MockEvents;
  private readonly things: ThingToDo[];
  private readonly tz: CityTime;
  /** Reads the same place and event stores the other mocks hold, so one fixture set answers both. */
  constructor(
    private readonly clock: Clock,
    d: { places?: MockPlaces; events?: MockEvents; things?: ThingToDo[]; tz?: CityTime } = {},
  ) {
    this.places = d.places ?? new MockPlaces();
    this.events = d.events ?? new MockEvents();
    this.things = d.things ?? THINGS_TO_DO;
    this.tz = d.tz ?? NAIROBI;
  }

  async findThings(request: ExploreRequest, opts: FindThingsOptions = {}): Promise<ExploreReply> {
    const req = ExploreRequestSchema.parse(request);
    this.calls.push(req);
    const now = this.clock.now();
    const w = exploreWindow(req, now, this.tz);
    const leftOut: Record<string, number> = {};
    const areas = typeof req.where === 'object' && 'areas' in req.where ? req.where.areas : [];
    const found = this.collect(req, { from: w.start, to: w.end, parts: req.dayParts ?? [], areas, checkHours: true, tonight: w.window === 'tonight' }, opts, leftOut);
    const cards = found.slice(0, limitOf(req));
    const reply: ExploreReply = { window: replyWindow(w, this.tz), personalised: false, where: req.where, cards, leftOut };
    if (!cards.length) {
      // The closest things: the same kinds and categories, any area, the next two weeks.
      const named = req.categories.length > 0;
      const wide = { from: startOfLocalDay(now, this.tz), to: new Date(now.getTime() + 14 * DAY), parts: [], areas: [], checkHours: false, tonight: false };
      const closest = named ? this.collect(req, wide, opts, {}).slice(0, limitOf(req)) : [];
      reply.empty = { closest, sentence: closest.length ? "I couldn't find that. These are the closest things." : "I couldn't find that. Try another area or day." };
    }
    return ExploreReplySchema.parse(reply);
  }

  private collect(
    req: ExploreRequest,
    w: { from: Date; to: Date; parts: readonly DayPart[]; areas: string[]; checkHours: boolean; tonight: boolean },
    opts: FindThingsOptions,
    leftOut: Record<string, number>,
  ): ExploreCard[] {
    const f = req.filters;
    const limits = opts.limits;
    const count = (why: string) => (leftOut[why] = (leftOut[why] ?? 0) + 1);
    const top = req.categories.filter((c) => (CATEGORIES as readonly string[]).includes(c));
    const kinds = req.categories.filter((c) => (THING_KINDS as readonly string[]).includes(c));
    const tags = req.categories.filter((c) => !top.includes(c) && !kinds.includes(c) && !SOFT_TAGS.includes(c));
    const dateIdea = req.categories.includes('date_idea');
    const here = (city: string, area: string) => slugOf(city) === req.city && (!w.areas.length || w.areas.includes(slugOf(area)));
    const tagged = (have: string[]) => !tags.length || tags.some((t) => have.includes(t));
    const priced = (price: number | undefined) => {
      if (f.free && price !== 0) return false;
      return !(f.pricePerHeadMax !== undefined && price !== undefined && price > f.pricePerHeadMax);
    };
    const set = (outdoor: boolean) => !f.setting || (f.setting === 'outdoor') === outdoor;
    const inParts = (c: ExploreCard) => !w.parts.length || !c.dayParts.length || c.dayParts.some((p) => w.parts.includes(p));
    const sourced = (c: ExploreCard) => {
      if (c.sources.length) return true;
      count('no_source');
      return false;
    };
    const boost = (have: string[]) => (dateIdea && have.some((t) => DATE_TAGS.includes(t)) ? 1 : 0);

    const allPlaces = req.kinds.includes('place') || req.kinds.includes('event') ? this.places.readAll() : [];
    const places: Found[] = [];
    if (req.kinds.includes('place')) {
      for (const p of allPlaces) {
        if (!here(p.city, p.area) || (top.length && !top.includes(p.category)) || !tagged(p.tags)) continue;
        if (isRefused({ ...p, kind: 'place', title: p.name }, opts.avoid)) continue;
        if (limits && !checkPlace(p, limits).ok) {
          count('hard_limit');
          continue;
        }
        if (f.groupSize && f.groupSize >= 10 && (p.capacity === undefined || p.capacity < f.groupSize)) continue;
        if (w.checkHours && p.hours.length && !openIn(p.hours, w.from, w.to, this.tz)) continue;
        if (!priced(p.avgSpendKes) || (f.minAge !== undefined && p.ageMin !== undefined && f.minAge < p.ageMin)) continue;
        if (f.kids && (p.alcoholFocus || !(p.category === 'family' || p.tags.some((t) => KID_TAGS.includes(t))))) continue;
        if (!set(p.tags.some((t) => OUTDOOR_TAGS.includes(t))) || (f.bookable && p.booking.kind === 'walk_in')) continue;
        const card = placeCard(p, w.from, w.to, this.tz);
        if (inParts(card) && sourced(card)) places.push({ card, rank: boost(p.tags) * 10 + (p.rating ?? 0) });
      }
      places.sort((a, b) => b.rank - a.rank);
    }

    const events: Found[] = [];
    if (req.kinds.includes('event')) {
      for (const e of this.events.readAll()) {
        const start = new Date(e.start).getTime();
        const end = e.end ? new Date(e.end).getTime() : start;
        if (!here(e.city, e.area) || start > w.to.getTime() || end < w.from.getTime()) continue;
        if ((top.length && !top.includes(e.category)) || !tagged(e.tags)) continue;
        if (isRefused({ ...e, kind: 'event' }, opts.avoid)) continue;
        if (limits && !checkEvent(e, limits, e.venueId ? allPlaces.find((p) => p.id === e.venueId) : undefined).ok) {
          // Cancelled and sold-out events are not "left out for your needs".
          if (e.status === 'scheduled') count('hard_limit');
          continue;
        }
        if (!priced(e.priceMinKes) || (f.minAge !== undefined && e.ageMin !== undefined && f.minAge < e.ageMin)) continue;
        if (f.kids && !(e.category === 'family' || e.tags.some((t) => KID_TAGS.includes(t)))) continue;
        if (!set(e.tags.some((t) => OUTDOOR_TAGS.includes(t))) || (f.bookable && !e.ticketUrl)) continue;
        const card = eventCard(e, this.tz);
        if (inParts(card) && sourced(card)) events.push({ card, rank: boost(e.tags) * 1e15 - start });
      }
      events.sort((a, b) => b.rank - a.rank);
    }

    const things: Found[] = [];
    if (req.kinds.includes('activity')) {
      for (const t of this.things) {
        if (!here(t.city, t.area) || !tagged(t.tags) || isRefused({ kind: 'activity', title: t.name, category: t.kind, tags: t.tags }, opts.avoid)) continue;
        // A category that is not a thing-to-do kind ("food") is not asking for a thing to do.
        if (kinds.length ? !kinds.includes(t.kind) : top.length > 0) continue;
        const over = limits?.budgetMaxKes !== undefined && t.pricePerHeadKes !== undefined && t.pricePerHeadKes > limits.budgetMaxKes;
        const young = limits?.ageYears !== undefined && t.ageMin !== undefined && limits.ageYears < t.ageMin;
        if (over || young || (limits?.noAlcohol && t.tags.includes('alcohol'))) {
          count('hard_limit');
          continue;
        }
        if (w.checkHours && t.hours.length && !openIn(t.hours, w.from, w.to, this.tz)) continue;
        if (!priced(t.pricePerHeadKes) || (f.minAge !== undefined && t.ageMin !== undefined && f.minAge < t.ageMin)) continue;
        if ((f.kids && !t.kids) || !set(t.setting === 'outdoor') || (f.bookable && !t.bookable)) continue;
        const card = thingCard(t, w.from, w.to, this.tz);
        if (inParts(card) && sourced(card)) things.push({ card, rank: boost(t.tags) * 10 + (t.kids && f.kids ? 1 : 0) });
      }
      things.sort((a, b) => b.rank - a.rank || a.card.title.localeCompare(b.card.title));
    }

    // Tonight: events first, and none is left out for another kind. Otherwise the kinds take turns.
    if (w.tonight) return [...events, ...places, ...things].map((x) => x.card);
    const lists = [places, events, things].filter((l) => l.length);
    const out: ExploreCard[] = [];
    for (let i = 0; lists.some((l) => i < l.length); i++) for (const l of lists) if (l[i]) out.push(l[i]!.card);
    return out;
  }
}

function matchFixture<T extends { terms: string[] }>(fixtures: T[], query: string): T | undefined {
  const q = normalise(query.replace(/_/g, ' '));
  return fixtures.find((f) => f.terms.every((t) => q.includes(normalise(t))));
}

export class MockWebSearch implements WebSearch {
  calls: string[] = [];
  constructor(private readonly fixtures: SearchFixture[] = WEB_SEARCH) {}
  async search(q: { query: string; count: number; country: string }): Promise<Costed<WebResult[]>> {
    this.calls.push(q.query);
    const f = matchFixture(this.fixtures, q.query);
    return { data: (f?.results ?? []).slice(0, q.count), costUsd: TOOL_PRICES.webSearch };
  }
}

export class MockPageExtract implements PageExtract {
  calls: string[] = [];
  constructor(
    private readonly clock: Clock,
    private readonly pages: Record<string, ExtractedPage | 'timeout'> = PAGES,
  ) {}
  async fetch(url: string, _opts: { timeoutMs: number }): Promise<Costed<ExtractedPage>> {
    this.calls.push(url);
    const page = this.pages[url];
    if (page === 'timeout') throw new ToolError(`Timed out reading ${url}`, 'timeout');
    if (!page) throw new ToolError(`No page at ${url}`, 'not_found');
    return { data: { ...page, fetchedAt: this.clock.now().toISOString() }, costUsd: TOOL_PRICES.pageFetch };
  }
}

export class MockSocial implements SocialSearch {
  calls: string[] = [];
  constructor(private readonly fixtures: SocialFixture[] = SOCIAL) {}
  async search(q: { query: string; city: string; maxPosts: number }): Promise<Costed<SocialPost[]>> {
    this.calls.push(q.query);
    const f = matchFixture(this.fixtures, q.query);
    return { data: (f?.posts ?? []).slice(0, q.maxPosts), costUsd: TOOL_PRICES.socialPull };
  }
}

export class MockMaps implements MapsTravel {
  calls = 0;
  async travelMinutes(q: { fromArea: string; toArea: string; mode: 'drive' | 'walk' | 'matatu'; at: string }): Promise<Costed<number>> {
    this.calls++;
    const a = areaByName(q.fromArea);
    const b = areaByName(q.toArea);
    if (!a || !b) return { data: 30, costUsd: TOOL_PRICES.travelTime };
    const km = haversineKm(a.lat, a.lng, b.lat, b.lng);
    const speed = q.mode === 'walk' ? 4.5 : q.mode === 'matatu' ? 15 : 20; // Nairobi traffic
    return { data: Math.round(5 + (km / speed) * 60), costUsd: TOOL_PRICES.travelTime };
  }
  directionsUrl(placeName: string, area: string): string {
    return `https://maps.example/dir/?destination=${encodeURIComponent(`${placeName}, ${area}, Nairobi`)}`;
  }
  rideLink(toArea: string): string {
    return `https://rides.example/request?to=${encodeURIComponent(`${toArea}, Nairobi`)}`;
  }
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const r = (d: number) => (d * Math.PI) / 180;
  const dLat = r(lat2 - lat1);
  const dLon = r(lon2 - lon1);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

export class MockAvailability implements AvailabilityCheck {
  booked: { venueRef: string; slot: Slot; reference: string; approvalId: string }[] = [];
  /** Tests set this to make the partner refuse a booking. */
  refuseBookings = false;
  /** venueRef to free slots. Tests set these. */
  slotsByVenue = new Map<string, Slot[]>();
  constructor(private readonly ids: IdMaker) {}
  async slots(q: { venueRef: string; from: string; to: string; partySize: number }): Promise<Costed<Slot[]>> {
    const all = this.slotsByVenue.get(q.venueRef) ?? [];
    const from = new Date(q.from).getTime();
    const to = new Date(q.to).getTime();
    const data = all.filter((s) => {
      const t = new Date(s.start).getTime();
      return t >= from && t <= to && s.partySize >= q.partySize;
    });
    return { data, costUsd: 0 };
  }
  async book(q: { venueRef: string; slot: Slot; guestFirstName: string; approvalId: string }) {
    if (this.refuseBookings) return { data: { ok: false }, costUsd: 0 };
    const reference = this.ids.next('pbk');
    this.booked.push({ venueRef: q.venueRef, slot: q.slot, reference, approvalId: q.approvalId });
    return { data: { ok: true, reference }, costUsd: 0 };
  }
}

export class MockWhatsApp implements WhatsAppSend {
  sent: (WhatsAppMessage & { messageId: string; at: string })[] = [];
  optedIn = new Set<string>();
  stopped = new Set<string>();
  /** Tests queue failures here: each send takes the next one. */
  failNext: ('temporary' | 'permanent')[] = [];
  private byKey = new Map<string, string>();
  constructor(
    private readonly clock: Clock,
    private readonly ids: IdMaker,
    places: Place[] = PLACES,
  ) {
    for (const p of places) if (p.booking.kind === 'whatsapp' && p.booking.optedIn) this.optedIn.add(p.booking.venueRef);
  }
  async canMessage(to: string) {
    return this.optedIn.has(to) && !this.stopped.has(to);
  }
  async send(msg: WhatsAppMessage) {
    if (!(await this.canMessage(msg.to))) throw new ToolError(`${msg.to} has not opted in or said stop`, 'not_allowed');
    if (msg.kind === 'template' && !msg.template) throw new ToolError('Template message without a template', 'not_allowed');
    if (!msg.idempotencyKey) throw new ToolError('Message without an idempotency key', 'not_allowed');
    // The gateway refuses a repeat: same key, same message, nothing sent again.
    const seen = this.byKey.get(msg.idempotencyKey);
    if (seen) return { data: { messageId: seen }, costUsd: 0 };
    const fail = this.failNext.shift();
    if (fail === 'temporary') throw new ToolError('Gateway busy (503)', 'failed');
    if (fail === 'permanent') throw new ToolError('Number is not on WhatsApp', 'not_allowed');
    const messageId = this.ids.next('wam');
    this.byKey.set(msg.idempotencyKey, messageId);
    this.sent.push({ ...msg, messageId, at: this.clock.now().toISOString() });
    return { data: { messageId }, costUsd: msg.kind === 'template' ? TOOL_PRICES.whatsappTemplate : TOOL_PRICES.whatsappService };
  }
  async recordStop(to: string) {
    this.stopped.add(to);
  }
  deepLink(venueRef: string, text: string) {
    return `https://wa.me/message/${encodeURIComponent(venueRef)}?text=${encodeURIComponent(text)}`;
  }
}

export class MockMpesa implements MpesaStkPush {
  requests: { payerRef: string; amountKes: number; payeeTill: string; reference: string; approvalId: string }[] = [];
  constructor(private readonly ids: IdMaker) {}
  async request(q: { payerRef: string; amountKes: number; payeeTill: string; reference: string; approvalId: string }) {
    this.requests.push(q);
    return { data: { checkoutRequestId: this.ids.next('stk') }, costUsd: 0 };
  }
}

export class MockCalendar implements Calendar {
  invites: { userRef: string; event: CalendarEvent }[] = [];
  async invite(q: { userRef: string; event: CalendarEvent }) {
    this.invites.push(q);
    return { data: { ok: true }, costUsd: 0 };
  }
}

export class MockQueue implements VerificationQueue {
  items: (QueueItem & { queueId: string })[] = [];
  constructor(private readonly ids: IdMaker) {}
  async insert(item: QueueItem) {
    const queueId = this.ids.next('vq');
    this.items.push({ ...item, queueId });
    return { queueId };
  }
}

export class MockNotifier implements Notifier {
  sent: { userRef: string; text: string; buttons?: string[]; subjectId: string }[] = [];
  async notify(q: { userRef: string; text: string; buttons?: string[]; subjectId: string }) {
    this.sent.push(q);
  }
}

export interface MockTools extends Tools {
  places: MockPlaces;
  events: MockEvents;
  things: MockThings;
  web: MockWebSearch;
  pages: MockPageExtract;
  social: MockSocial;
  maps: MockMaps;
  availability: MockAvailability;
  whatsapp: MockWhatsApp;
  mpesa: MockMpesa;
  calendar: MockCalendar;
  queue: MockQueue;
  notifier: MockNotifier;
}

export function createMockTools(clock: Clock, ids: IdMaker = new CounterIds()): MockTools {
  const places = new MockPlaces();
  const events = new MockEvents();
  return {
    places,
    events,
    things: new MockThings(clock, { places, events }),
    web: new MockWebSearch(),
    pages: new MockPageExtract(clock),
    social: new MockSocial(),
    maps: new MockMaps(),
    availability: new MockAvailability(ids),
    whatsapp: new MockWhatsApp(clock, ids),
    mpesa: new MockMpesa(ids),
    calendar: new MockCalendar(),
    queue: new MockQueue(ids),
    notifier: new MockNotifier(),
  };
}
