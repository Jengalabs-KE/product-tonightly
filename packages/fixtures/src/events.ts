import { fixtureId, slugify } from "./ids.js";
import { AREAS, NAIROBI, categoryId, type CategorySlug } from "./reference.js";
import type { Rng } from "./rng.js";
import { addMinutes, eat, fromAnchor, localDate, type Clock } from "./time.js";
import type { EventRow, EventSeriesRow, EventSourceRow, EventStatus, PlaceRow } from "./types.js";
import { sourceId } from "./venues.js";

export const EVENT_COUNT = 150;

/** How many events per category (sums to 150). */
export const EVENTS_PER_CATEGORY: Record<CategorySlug, number> = {
  events: 30,
  nightlife: 30,
  drinks: 15,
  food: 15,
  business: 20,
  culture: 15,
  family: 10,
  wellness: 8,
  hospitality: 5,
  getaways: 2,
};

/** Invented acts. None is a real artist. */
const PERFORMERS = [
  "DJ Kito Wave", "The Marula Strings", "Nuru & the Night Shift", "Selector Pilipili", "Baraka Bassline",
  "Mama Kanga Collective", "The Okapi Four", "Zawadi Echo", "Kahawa Brass Band", "Sauti ya Mvule",
  "DJ Twiga Tone", "The Sundowner Trio", "Wimbo Choir", "Lumen Sound System", "MC Ndizi",
  "Comic Kipepeo", "The Laugh Lab crew", "Sable & Stone", "Hornbill Horns", "Static Bloom",
];

const TITLES: Record<CategorySlug, readonly string[]> = {
  events: ["{p} live", "Open-air sessions with {p}", "Savanna Sounds Festival", "Rift Valley Rhythm weekend", "Sunset concert: {p}", "Derby screening and picnic", "Rugby sevens fan zone"],
  nightlife: ["Amapiano Friday with {p}", "Throwback night", "Afrobeats till late", "Karaoke battle", "Stand-up night: {p}", "Gengetone takeover", "Rooftop house sessions", "Ladies' night"],
  drinks: ["Quiz night", "Gin tasting", "Craft beer launch", "Wine and paint", "Happy hour social"],
  food: ["Street food market", "Chef's table pop-up", "Nyama choma Sunday", "Vegan supper club", "Coastal food weekend"],
  business: ["Founders' breakfast", "Fintech meetup", "Nairobi Builders expo", "Women in tech evening", "Startup pitch night", "Design leaders forum", "Agri-tech trade fair"],
  culture: ["Opening: new paintings", "Play: The Long Matatu", "Classic film night", "Poetry open mic", "Photo walk and talk"],
  family: ["Kids' craft morning", "Farmers market", "Family fun day", "Puppet show", "Nature walk for kids"],
  wellness: ["Sunrise yoga in the garden", "Breathwork session", "Fun run 5K", "Sound bath evening"],
  hospitality: ["Sunday brunch with live jazz", "Pool party day pass", "Valentine's dinner"],
  getaways: ["Lake weekend escape", "Coast long-weekend package"],
};

const SERIES: readonly { key: string; title: string; organiser: string; category: CategorySlug; rule: string; month: number | null }[] = [
  { key: "quiz-thursdays", title: "Quiz night", organiser: "Quizmasters (fixture)", category: "drinks", rule: "FREQ=WEEKLY;BYDAY=TH", month: null },
  { key: "comedy-wednesdays", title: "Stand-up night", organiser: "Laugh Lab (fixture)", category: "nightlife", rule: "FREQ=WEEKLY;BYDAY=WE", month: null },
  { key: "sunday-market", title: "Farmers market", organiser: "Bustani Growers (fixture)", category: "family", rule: "FREQ=WEEKLY;BYDAY=SU", month: null },
  { key: "fintech-monthly", title: "Fintech meetup", organiser: "Daraja Community (fixture)", category: "business", rule: "FREQ=MONTHLY;BYDAY=1TU", month: null },
  { key: "savanna-sounds", title: "Savanna Sounds Festival", organiser: "Red Earth Events (fixture)", category: "events", rule: "FREQ=YEARLY", month: 3 },
  { key: "builders-expo", title: "Nairobi Builders expo", organiser: "Mkutano Expos (fixture)", category: "business", rule: "FREQ=YEARLY", month: 2 },
  { key: "film-classics", title: "Classic film night", organiser: "Picha Cinema Club (fixture)", category: "culture", rule: "FREQ=WEEKLY;BYDAY=TU", month: null },
  { key: "sunrise-yoga", title: "Sunrise yoga in the garden", organiser: "Pumzika Studio (fixture)", category: "wellness", rule: "FREQ=WEEKLY;BYDAY=SA", month: null },
];

/** Which venue categories can host an event of a category. */
const HOSTS: Record<CategorySlug, readonly CategorySlug[]> = {
  events: ["events"],
  nightlife: ["nightlife", "drinks"],
  drinks: ["drinks"],
  food: ["food", "family"],
  business: ["business", "hospitality"],
  culture: ["culture"],
  family: ["family"],
  wellness: ["wellness", "hospitality"],
  hospitality: ["hospitality"],
  getaways: ["getaways"],
};

const START_TIMES: Record<CategorySlug, readonly string[]> = {
  events: ["16:00", "18:00", "19:00"],
  nightlife: ["21:00", "22:00", "20:00"],
  drinks: ["18:00", "19:00", "19:30"],
  food: ["11:00", "12:00", "18:30"],
  business: ["08:00", "09:00", "17:30", "18:00"],
  culture: ["18:30", "19:00", "15:00"],
  family: ["09:00", "10:00", "14:00"],
  wellness: ["06:30", "07:00", "17:30"],
  hospitality: ["11:00", "12:00", "19:00"],
  getaways: ["15:00"],
};

const DURATION_MIN: Record<CategorySlug, number> = {
  events: 360, nightlife: 360, drinks: 180, food: 300, business: 240, culture: 150, family: 240, wellness: 75, hospitality: 240, getaways: 2 * 24 * 60,
};

export interface EventWorld {
  event_series: EventSeriesRow[];
  events: EventRow[];
  event_sources: EventSourceRow[];
}

export function buildEvents(places: PlaceRow[], rng: Rng, clock: Clock): EventWorld {
  const live = places.filter((p) => p.listing_status === "live" && p.status === "open");
  const series: EventSeriesRow[] = SERIES.map((s) => {
    const host = rng.pick(live.filter((p) => HOSTS[s.category].includes(p.category as CategorySlug)));
    return {
      id: fixtureId(`series:${s.key}`),
      title: s.title,
      organiser: s.organiser,
      usual_month: s.month,
      usual_place_id: host.id,
      recurrence_rule: s.rule,
      next_expected_window: s.month ? { from: localDate(clock, 20), to: localDate(clock, 50) } : null,
      city_id: NAIROBI.id,
    };
  });

  const events: EventRow[] = [];
  const sources: EventSourceRow[] = [];
  const usedKeys = new Set<string>();

  // First, three instances of each weekly or monthly series (one past, two coming), and one of each annual.
  for (const [si, s] of SERIES.entries()) {
    const row = series[si]!;
    const offsets = s.month ? [rng.int(20, 50)] : [-7, rng.int(0, 7), rng.int(8, 14)];
    for (const d of offsets) {
      const status: EventStatus = s.month && d > 25 ? "expected" : "scheduled";
      events.push(makeEvent(s.category, d, rng, clock, live, usedKeys, { series: row, title: s.title, organiser: s.organiser, status }));
    }
  }

  const counts = { ...EVENTS_PER_CATEGORY };
  for (const e of events) counts[e.category as CategorySlug]--;
  for (const [cat, n] of Object.entries(counts) as [CategorySlug, number][]) {
    for (let i = 0; i < n; i++) {
      // Most events fall in the next two weeks; some in the past (history) and some later.
      const day = rng.weighted<() => number>([
        [() => rng.int(0, 3), 30],
        [() => rng.int(4, 14), 40],
        [() => rng.int(15, 60), 20],
        [() => -rng.int(1, 30), 10],
      ])();
      events.push(makeEvent(cat, day, rng, clock, live, usedKeys));
    }
  }

  for (const e of events) {
    const fromTickets = e.ticket_url !== null;
    sources.push({
      id: fixtureId(`evsrc:${e.fixture_key}:main`),
      event_id: e.id,
      source_id: fromTickets ? sourceId("fixture-tickets") : sourceId("fixture-public-pages"),
      url: e.ticket_url ?? `https://pages.example.test/events/${e.fixture_key.split(":")[1]}`,
      first_seen: e.first_seen,
      last_checked: e.last_checked,
      evidence: { title: e.title, starts_at: `"${e.starts_at.slice(0, 16)}" on the page`, price: e.price_from_minor === 0 ? "Free entry" : `KES ${e.price_from_minor / 100}` },
      confidence: e.confidence,
      poster_link: rng.chance(0.3) ? `https://pages.example.test/posters/${slugify(e.title)}.jpg` : null,
    });
    if (e.label === "verified" && rng.chance(0.5)) {
      sources.push({
        id: fixtureId(`evsrc:${e.fixture_key}:second`),
        event_id: e.id,
        source_id: sourceId("fixture-public-pages"),
        url: `https://pages.example.test/listing/${e.fixture_key.split(":")[1]}`,
        first_seen: addMinutes(e.first_seen, 600),
        last_checked: e.last_checked,
        evidence: { title: e.title },
        confidence: Math.max(0.5, e.confidence - 0.1),
        poster_link: null,
      });
    }
  }

  return { event_series: series, events, event_sources: sources };
}

function makeEvent(
  cat: CategorySlug,
  day: number,
  rng: Rng,
  clock: Clock,
  live: PlaceRow[],
  used: Set<string>,
  opts: { series?: EventSeriesRow; title?: string; organiser?: string; status?: EventStatus } = {},
): EventRow {
  const performer = rng.pick(PERFORMERS);
  const title = (opts.title ?? rng.pick(TITLES[cat])).replace("{p}", performer);
  const date = localDate(clock, day);
  let key = `event:${slugify(title)}-${date}`;
  let n = 2;
  while (used.has(key)) key = `event:${slugify(title)}-${date}-${n++}`;
  used.add(key);

  const hosts = live.filter((p) => HOSTS[cat].includes(p.category as CategorySlug));
  const seriesHost = opts.series?.usual_place_id ? live.find((p) => p.id === opts.series!.usual_place_id) : undefined;
  const freeText = !seriesHost && (hosts.length === 0 || rng.chance(0.12));
  const host = seriesHost ?? (freeText ? undefined : rng.pick(hosts));
  const freeArea = rng.pick(AREAS.filter((a) => a.launch));

  const start = eat(date, rng.pick(START_TIMES[cat]));
  const end = addMinutes(start, DURATION_MIN[cat]);
  const free = cat === "family" || cat === "culture" ? rng.chance(0.4) : rng.chance(0.1);
  const base = free ? 0 : Math.round(rng.int(5, cat === "getaways" ? 600 : 60)) * 100;
  const tiers = free ? [{ name: "Free entry", amount_minor: 0 }] : [
    { name: "Early bird", amount_minor: base * 100 },
    { name: "Regular", amount_minor: Math.round(base * 1.4) * 100 },
    ...(rng.chance(0.4) ? [{ name: "VIP", amount_minor: base * 3 * 100 }] : []),
  ];

  const past = day < 0;
  const status: EventStatus = opts.status ?? (past ? "scheduled" : rng.weighted<EventStatus>([["scheduled", 82], ["sold_out", 5], ["cancelled", 4], ["postponed", 3], ["moved", 2], ["expected", 4]]));
  const label = rng.weighted<EventRow["label"]>([["verified", 50], ["found", 35], ["unconfirmed", 15]]);
  const hasTickets = !free && rng.chance(0.75);

  return {
    id: fixtureId(key),
    fixture_key: key,
    series_id: opts.series?.id ?? null,
    title,
    category_id: categoryId(cat),
    category: cat,
    subcategories: host ? [host.subcategory] : [],
    place_id: host?.id ?? null,
    venue_text: host ? null : `A garden venue in ${freeArea.name} (address on the ticket)`,
    location: host ? host.location : freeArea.centre,
    area_id: host?.area_id ?? freeArea.id,
    city_id: NAIROBI.id,
    starts_at: start,
    ends_at: end,
    time_zone: "Africa/Nairobi",
    price_tiers: tiers,
    price_from_minor: tiers[0]!.amount_minor,
    currency: "KES",
    ticket_url: hasTickets ? `https://tickets.example.test/e/${key.slice(6)}` : null,
    affiliate_tag: hasTickets ? "tn-fixture" : null,
    organiser: opts.organiser ?? `${rng.pick(["Red Earth", "Kijani", "Ngoma", "Sunbird", "Baraza", "Mtaa"])} ${rng.pick(["Events", "Collective", "Live", "Promotions"])} (fixture)`,
    performers: cat === "events" || cat === "nightlife" ? rng.sample(PERFORMERS, rng.int(1, 3)) : [],
    age_limit: cat === "nightlife" || (cat === "drinks" && rng.chance(0.6)) ? 18 : null,
    dress_code: cat === "nightlife" && rng.chance(0.3) ? "Smart casual" : cat === "hospitality" && rng.chance(0.3) ? "All white" : null,
    status,
    listing_status: label === "unconfirmed" && rng.chance(0.3) ? "candidate" : "live",
    label,
    confidence: label === "verified" ? rng.int(85, 99) / 100 : label === "found" ? rng.int(65, 84) / 100 : rng.int(40, 64) / 100,
    description: `${title}. ${host ? `At ${host.name}.` : "Venue details on the ticket."} ${free ? "Free entry." : "Tickets on the door or online."}`,
    first_seen: fromAnchor(clock, day - rng.int(3, 30)),
    last_checked: fromAnchor(clock, Math.min(0, day) - rng.int(0, 2)),
  };
}
