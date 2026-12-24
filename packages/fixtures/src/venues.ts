import { fixtureId, slugify } from "./ids.js";
import { fakePhone } from "./phones.js";
import { AREAS, CATEGORY_SEEDS, GETAWAY_AREAS, LAUNCH_AREAS, NAIROBI, categoryId, tagId, type AreaSeed, type CategorySlug } from "./reference.js";
import type { Rng } from "./rng.js";
import { fromAnchor, type Clock } from "./time.js";
import type {
  BookingMethod,
  DealRow,
  DepositRuleRow,
  Hours,
  ListingStatus,
  MenuItemRow,
  MenuRow,
  PlaceExternalIdRow,
  PlaceFieldValueRow,
  PlaceRatingExternalRow,
  PlaceReviewExcerptRow,
  PlaceRow,
  PlaceSourceRow,
  PlaceStatsRow,
  PlaceStatus,
  PlaceTagRow,
  SourceRow,
  VenueMessagingOptinRow,
  Weekday,
} from "./types.js";

/** How many invented venues per category inside the nine launch areas (sums to 300). */
export const VENUES_PER_CATEGORY: Record<Exclude<CategorySlug, "getaways">, number> = {
  food: 75,
  drinks: 50,
  nightlife: 35,
  events: 20,
  hospitality: 30,
  business: 20,
  family: 25,
  culture: 25,
  wellness: 20,
};
/** Getaways sit in the four destination areas, on top of the 300. */
export const GETAWAY_COUNT = 15;

// --- Sources ---------------------------------------------------------------

export const SOURCES: SourceRow[] = [
  src("fixture-ours", "fixture", "Tonightly own checks (fixture)", "tonightly.example.test", 1, 0.95, "ours"),
  src("fixture-vendor", "vendor", "Places data vendor (fixture)", "vendor.example.test", 2, 0.75, "vendor", "weekly", { KE: true }),
  src("fixture-overture", "open_data", "Overture Maps (fixture copy)", "overture.example.test", 1, 0.7, "open", "monthly"),
  src("fixture-osm", "open_data", "OpenStreetMap (fixture copy)", "osm.example.test", 1, 0.7, "open", "weekly"),
  src("fixture-venue-claims", "venue_claim", "Venue claims", "venue.tonightly.example.test", 1, 0.98, "venue"),
  src("fixture-public-pages", "public_page", "Venue public pages (fixture)", "pages.example.test", 2, 0.6, "public_page", "daily"),
  src("fixture-tickets", "partner", "Ticket partner (fixture)", "tickets.example.test", 1, 0.9, "partner", "hourly"),
  src("fixture-submissions", "form", "Event submissions", "submit.tonightly.example.test", 2, 0.55, "ours"),
  {
    ...src("fixture-optout-site", "public_page", "A site that asked not to be read", "optout.example.test", 2, 0.5, "public_page"),
    opt_out: true,
  },
];

function src(
  key: string,
  type: SourceRow["type"],
  name: string,
  url: string,
  tier: 1 | 2 | 3,
  reliability: number,
  licence: SourceRow["licence_class"],
  schedule: string | null = null,
  switches: Record<string, boolean> = {},
): SourceRow {
  return {
    id: fixtureId(`source:${key}`),
    type,
    name,
    url_or_handle: url,
    risk_tier: tier,
    reliability_score: reliability,
    licence_class: licence,
    schedule,
    opt_out: false,
    paused: false,
    market_switches: switches,
  };
}

export function sourceId(key: string): string {
  return fixtureId(`source:${key}`);
}

// --- Names -------------------------------------------------------------------

/** First words of invented names, by category. */
const FIRST: Record<CategorySlug, readonly string[]> = {
  food: ["Saffron", "Mvule", "Baobab", "Ember", "Tamarind", "Cardamom", "Jacaranda", "Mango", "Pilipili", "Sukuma", "Kahawa", "Ndizi", "Copper", "Clay Pot", "Olive", "Juniper", "Fig", "Peppercorn", "Coconut", "Cinnamon", "Acacia", "Marula", "Hibiscus", "Limau", "Tangawizi", "Mchele", "Ugali", "Kachumbari", "Bizari", "Dhania"],
  drinks: ["Highline", "Lantern", "Velvet", "Copperleaf", "Twelve Stools", "Dusk", "Kingfisher", "Ironwood", "Sundowner", "Mzinga", "Hornbill", "Moonrock", "Tusker Lane", "Amber", "Barrel & Vine", "Slow Pour"],
  nightlife: ["Pulse", "Afterglow", "Bassline", "Neon Okapi", "Midnight Mango", "Groove", "Echo", "Static", "Lumen", "Rhythm Republic", "Night Heron", "Velvet Rope", "Bluebeat"],
  events: ["Kijani", "Riverbend", "Greenleaf", "Sunbird", "Stonegate", "Highridge", "Red Earth"],
  hospitality: ["Acacia Court", "Ridgeview", "Silver Oak", "Bluegum", "Amber Crest", "Palm Rise", "Hillcrest", "Greystone", "Cedar Point", "Wild Fig"],
  business: ["Baraza", "Mtaa", "Kiota", "Nexus Point", "Daraja", "Ubunifu", "Kazi", "Ngazi", "Mkutano"],
  family: ["Little Twiga", "Bustani", "Funzo", "Rainbow Ridge", "Tembo Tots", "Sunflower", "Kipepeo", "Pundamilia"],
  culture: ["Kanga", "Sanaa", "Ngoma", "Picha", "Hadithi", "Kioo", "Tausi", "Wimbo", "Mchoro"],
  wellness: ["Utulivu", "Still Water", "Mwanga", "Kito", "Sage", "Breathe", "Pumzika", "Nuru"],
  getaways: ["Flamingo Shore", "Mountview", "Coralbay", "Duma Plains", "Fever Tree", "Kudu Ridge", "Starling", "Papyrus Bay", "Weaverbird", "Mvuli Hills", "Sable", "Coconut Grove", "Topi"],
};

/** Last words, by subcategory. */
const LAST: Record<string, readonly string[]> = {
  restaurant: ["Kitchen", "Table", "Dining Room", "Eatery", "House", "Grill"],
  cafe: ["Café", "Coffee Room", "Bean House", "Corner Café"],
  "street-food": ["Stand", "Smokies Corner", "Chips Shack", "Rolex Hut"],
  "pop-up": ["Supper Club", "Pop-up"],
  bakery: ["Bakehouse", "Bakery", "Oven"],
  "nyama-choma": ["Choma Yard", "Grill Garden", "Nyama Spot"],
  bar: ["Bar", "Tavern", "Taproom"],
  "wine-bar": ["Wine Room", "Cellar"],
  "craft-beer": ["Brewhouse", "Ale House"],
  "cocktail-bar": ["Cocktail Club", "Mixing Room"],
  rooftop: ["Rooftop", "Sky Deck", "Terrace"],
  club: ["Club"],
  "live-music": ["Live", "Music Hall"],
  karaoke: ["Karaoke Lounge", "Sing Room"],
  comedy: ["Comedy Cellar", "Laugh Room"],
  lounge: ["Lounge"],
  "concert-venue": ["Amphitheatre", "Concert Hall"],
  arena: ["Arena"],
  "festival-ground": ["Grounds", "Festival Park"],
  "sports-ground": ["Sports Ground", "Stadium"],
  hotel: ["Hotel"],
  brunch: ["Brunch Terrace"],
  "day-pass": ["Pool Club"],
  "hotel-lounge": ["Hotel Lounge"],
  staycation: ["Suites"],
  "conference-centre": ["Conference Centre"],
  coworking: ["Cowork", "Works"],
  "expo-hall": ["Expo Hall"],
  "meetup-space": ["Meetup Loft"],
  "kids-play": ["Play Park", "Play Barn"],
  market: ["Market", "Farmers Market"],
  park: ["Gardens", "Park"],
  "family-restaurant": ["Family Kitchen"],
  gallery: ["Gallery", "Art Space"],
  theatre: ["Theatre", "Playhouse"],
  cinema: ["Cinema", "Picture House"],
  "cultural-centre": ["Cultural Centre"],
  spa: ["Spa"],
  gym: ["Gym", "Fitness"],
  "yoga-studio": ["Yoga Studio", "Yoga Loft"],
  retreat: ["Retreat"],
  lodge: ["Lodge"],
  camp: ["Camp", "Tented Camp"],
  "beach-hotel": ["Beach Hotel"],
  cottage: ["Cottages"],
};

/** Invented street names. No fixture venue sits at a real address. */
const STREETS = [
  "Acacia Lane", "Baobab Close", "Hornbill Road", "Sunbird Avenue", "Marula Crescent", "Kestrel Way",
  "Tamarind Drive", "Weaver Lane", "Kingfisher Road", "Fig Tree Close", "Mvuli Walk", "Ironwood Lane",
  "Sable Rise", "Papyrus Road", "Jacaranda Grove", "Cedar Mews",
];

// --- Shape per subcategory ------------------------------------------------------

interface Shape {
  priceBand: [1 | 2 | 3 | 4, 1 | 2 | 3 | 4];
  hours: "day" | "cafe" | "evening" | "late" | "allday" | "office" | "event";
  booking: readonly (readonly [BookingMethod, number])[];
  alcohol: number;
  ageLimit: number | null;
  groupCapacity: [number, number];
  tags: readonly string[];
}

const SHAPES: Record<CategorySlug, Shape> = {
  food: { priceBand: [1, 4], hours: "allday", booking: [["whatsapp", 5], ["call", 3], ["walk_in", 2]], alcohol: 0.5, ageLimit: null, groupCapacity: [6, 30], tags: ["good-for-groups", "casual", "lunch", "vegetarian-options", "m-pesa-accepted", "date-night", "garden", "kids-welcome", "halal", "vegan-options"] },
  drinks: { priceBand: [2, 4], hours: "evening", booking: [["whatsapp", 5], ["walk_in", 4], ["call", 1]], alcohol: 1, ageLimit: 18, groupCapacity: [8, 40], tags: ["after-work", "lively", "rooftop", "sports-screens", "chilled", "smoking-area", "card-accepted", "live-music"] },
  nightlife: { priceBand: [2, 4], hours: "late", booking: [["walk_in", 5], ["tickets", 2], ["whatsapp", 3]], alcohol: 1, ageLimit: 18, groupCapacity: [10, 80], tags: ["late-night", "dancing", "loud", "live-music", "security-at-door", "lively"] },
  events: { priceBand: [2, 3], hours: "event", booking: [["tickets", 1]], alcohol: 0.7, ageLimit: null, groupCapacity: [20, 200], tags: ["outdoor", "live-music", "parking", "good-for-groups"] },
  hospitality: { priceBand: [3, 4], hours: "allday", booking: [["partner", 3], ["whatsapp", 3], ["call", 2]], alcohol: 0.9, ageLimit: null, groupCapacity: [8, 60], tags: ["weekend-brunch", "fancy", "secure-parking", "garden", "kids-welcome", "step-free"] },
  business: { priceBand: [2, 3], hours: "office", booking: [["call", 3], ["tickets", 2]], alcohol: 0.2, ageLimit: null, groupCapacity: [20, 300], tags: ["step-free", "parking", "card-accepted", "good-for-groups"] },
  family: { priceBand: [1, 2], hours: "day", booking: [["walk_in", 4], ["call", 1]], alcohol: 0.1, ageLimit: null, groupCapacity: [10, 50], tags: ["kids-welcome", "outdoor", "parking", "free", "accessible-toilet"] },
  culture: { priceBand: [1, 3], hours: "event", booking: [["tickets", 3], ["walk_in", 2]], alcohol: 0.3, ageLimit: null, groupCapacity: [10, 120], tags: ["cosy", "date-night", "step-free", "free"] },
  wellness: { priceBand: [2, 4], hours: "day", booking: [["whatsapp", 3], ["call", 3]], alcohol: 0, ageLimit: null, groupCapacity: [2, 12], tags: ["chilled", "women-friendly", "secure-parking", "alcohol-free"] },
  getaways: { priceBand: [3, 4], hours: "allday", booking: [["partner", 3], ["whatsapp", 2]], alcohol: 0.9, ageLimit: null, groupCapacity: [4, 40], tags: ["outdoor", "romantic", "good-for-groups", "kids-welcome"] },
};

const PER_HEAD_KES: Record<1 | 2 | 3 | 4, [number, number]> = {
  1: [300, 900],
  2: [900, 2_000],
  3: [2_000, 4_500],
  4: [4_500, 12_000],
};

const DAYS: readonly Weekday[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

function hoursFor(kind: Shape["hours"], rng: Rng): Hours {
  const make = (f: (d: Weekday) => [string, string][]): Hours => {
    const h = {} as Hours;
    for (const d of DAYS) h[d] = f(d);
    h.special = [];
    return h;
  };
  switch (kind) {
    case "cafe":
      return make((d) => (d === "sun" ? [["08:00", "16:00"]] : [["07:00", "19:00"]]));
    case "day":
      return make((d) => (d === "mon" && rng.chance(0.3) ? [] : [["09:00", "18:00"]]));
    case "allday": {
      const close = rng.pick(["22:00", "22:30", "23:00"]);
      return make((d) => (d === "fri" || d === "sat" ? [["08:00", "23:30"]] : [["08:00", close]]));
    }
    case "evening":
      return make((d) => (d === "mon" ? [["16:00", "23:00"]] : d === "fri" || d === "sat" ? [["12:00", "02:00"]] : [["12:00", "00:00"]]));
    case "late":
      return make((d) => (d === "thu" ? [["21:00", "03:00"]] : d === "fri" || d === "sat" ? [["21:00", "05:00"]] : d === "sun" ? [["18:00", "01:00"]] : []));
    case "office":
      return make((d) => (d === "sat" ? [["09:00", "14:00"]] : d === "sun" ? [] : [["08:00", "18:00"]]));
    case "event":
      return make((d) => (d === "mon" ? [] : [["10:00", "22:00"]]));
  }
}

// --- Copy -----------------------------------------------------------------------

const DESCRIPTIONS: Record<CategorySlug, readonly string[]> = {
  food: ["Home-style plates and a long garden table that fits the whole crew.", "Small menu, done well. The pilau sells out by eight.", "Open kitchen, loud on Fridays, calm at lunch.", "Weekend tasting menu and a quiet corner for two.", "Fast, cheap and good. Order at the counter."],
  drinks: ["After-work spot with a long happy hour and big screens for the match.", "Cocktails by people who care, and a terrace with a city view.", "Craft taps that change every week. Snacks from the kitchen next door.", "Wine by the glass and soft music. Good for a slow evening."],
  nightlife: ["Late club with a proper sound system. Busiest after midnight.", "Live band Thursday to Saturday, DJ after.", "Comedy night on Wednesdays, karaoke the rest of the week."],
  events: ["Open-air ground for concerts and festivals. Gates open two hours early.", "Covered arena with seating for big shows."],
  hospitality: ["Hotel with a Sunday brunch buffet and a pool day pass.", "Quiet lounge for business coffees, with fast Wi-Fi.", "Garden terrace brunch, kids' corner and parking inside the gate."],
  business: ["Conference rooms and an expo hall with parking.", "Coworking floor that hosts meetups most evenings."],
  family: ["Play park with a café, shaded seating and staff on the slides.", "Weekend market with food stalls, crafts and a kids' corner."],
  culture: ["Gallery with a new show every month and a Thursday late opening.", "Small theatre with local plays and a bar in the foyer.", "Independent cinema with a weekly classic night."],
  wellness: ["Day spa with couples' rooms. Book a day ahead at weekends.", "Yoga studio with sunrise classes and a juice bar.", "Gym with group classes and a women-only hour."],
  getaways: ["Lakeside lodge two hours from the city. Weekend packages.", "Tented camp with game drives and an open fire at night.", "Beach hotel with a reef-view restaurant."],
};

// --- Generator --------------------------------------------------------------------

export interface VenueWorld {
  places: PlaceRow[];
  place_external_ids: PlaceExternalIdRow[];
  place_sources: PlaceSourceRow[];
  place_field_values: PlaceFieldValueRow[];
  place_ratings_external: PlaceRatingExternalRow[];
  place_review_excerpts: PlaceReviewExcerptRow[];
  menus: MenuRow[];
  menu_items: MenuItemRow[];
  place_tags: PlaceTagRow[];
  place_stats: PlaceStatsRow[];
  venue_messaging_optins: VenueMessagingOptinRow[];
  deals: DealRow[];
  deposit_rules: DepositRuleRow[];
}

export function buildVenues(rng: Rng, clock: Clock): VenueWorld {
  const usedNames = new Set<string>();
  const slots: { category: CategorySlug; area: AreaSeed }[] = [];

  // Every launch area gets at least one Food, Drinks and Nightlife venue.
  const remaining = { ...VENUES_PER_CATEGORY };
  for (const area of LAUNCH_AREAS) {
    for (const c of ["food", "drinks", "nightlife"] as const) {
      slots.push({ category: c, area });
      remaining[c]--;
    }
  }
  const areaWeights = LAUNCH_AREAS.map((a) => [a, a.weight] as const);
  for (const [c, n] of Object.entries(remaining) as [Exclude<CategorySlug, "getaways">, number][]) {
    for (let i = 0; i < n; i++) slots.push({ category: c, area: rng.weighted(areaWeights) });
  }
  for (let i = 0; i < GETAWAY_COUNT; i++) slots.push({ category: "getaways", area: GETAWAY_AREAS[i % GETAWAY_AREAS.length]! });

  const places: PlaceRow[] = slots.map((slot, i) => makePlace(slot.category, slot.area, i, rng, clock, usedNames));

  const world: VenueWorld = {
    places,
    place_external_ids: [],
    place_sources: [],
    place_field_values: [],
    place_ratings_external: [],
    place_review_excerpts: [],
    menus: [],
    menu_items: [],
    place_tags: [],
    place_stats: [],
    venue_messaging_optins: [],
    deals: [],
    deposit_rules: [],
  };

  places.forEach((p, i) => addPlaceExtras(world, p, i, rng, clock));
  dropRemovedMenus(world);
  return world;
}

/**
 * The database keeps no menu for a removed place: the insert is dropped without an error, and its
 * dishes then point at nothing. So the made-up world has none either. Done after every place has
 * drawn its numbers, so no other made-up value moves.
 */
function dropRemovedMenus(w: VenueWorld): void {
  const removed = new Set(w.places.filter((p) => p.listing_status === "removed").map((p) => p.id));
  const dropped = new Set(w.menus.filter((m) => removed.has(m.place_id)).map((m) => m.id));
  w.menus = w.menus.filter((m) => !dropped.has(m.id));
  w.menu_items = w.menu_items.filter((i) => !dropped.has(i.menu_id));
}

function makePlace(category: CategorySlug, area: AreaSeed, index: number, rng: Rng, clock: Clock, used: Set<string>): PlaceRow {
  const seed = CATEGORY_SEEDS.find((c) => c.slug === category)!;
  const shape = SHAPES[category];
  const sub = rng.pick(seed.subcategories);

  let name = `${rng.pick(FIRST[category])} ${rng.pick(LAST[sub] ?? ["House"])}`;
  if (used.has(name)) name = `${name} ${area.name}`;
  let n = 2;
  while (used.has(name)) name = `${name.replace(/ \d+$/, "")} ${n++}`;
  used.add(name);
  const slug = slugify(name);

  const status: PlaceStatus = rng.weighted<PlaceStatus>([
    ["open", 88],
    ["closed_temporarily", 3],
    ["closed_permanently", 3],
    ["opening_soon", 3],
    ["unverified", 3],
  ]);
  const listing: ListingStatus =
    status === "unverified" ? "candidate" : status === "closed_permanently" ? "hidden" : rng.chance(0.01) ? "removed" : "live";

  const band = rng.int(shape.priceBand[0], shape.priceBand[1]) as 1 | 2 | 3 | 4;
  const [lo, hi] = PER_HEAD_KES[band];
  const perHead = Math.round(rng.int(lo, hi) / 50) * 50;
  const booking = rng.weighted(shape.booking);
  const hasWhatsapp = booking === "whatsapp" || rng.chance(0.35);
  const hours = hoursFor(sub === "cafe" || sub === "bakery" ? "cafe" : shape.hours, rng);
  if (status === "closed_temporarily") hours.special.push({ date: fromAnchor(clock, 0).slice(0, 10), ranges: [], note: "Closed for renovation" });

  const location = scatter(area, rng);
  const servesAlcohol = rng.chance(shape.alcohol);
  const dietSupport = rng.sample(["vegetarian", "vegan", "halal", "no_pork", "pescatarian", "gluten_free"], rng.int(0, 4));
  if (!servesAlcohol) dietSupport.push("no_alcohol");

  const tagSlugs = rng.sample(shape.tags, rng.int(3, Math.min(6, shape.tags.length)));
  if (status === "opening_soon" || rng.chance(0.05)) tagSlugs.push("new");

  const firstSeenDays = -rng.int(20, 400);
  const area_ = AREAS.find((a) => a.slug === area.slug)!;
  return {
    id: fixtureId(`venue:${slug}`),
    fixture_key: `venue:${slug}`,
    name,
    slug,
    category_id: categoryId(category),
    category,
    subcategory: sub,
    location,
    address: `${rng.int(1, 240)} ${rng.pick(STREETS)}, ${area.name}${area.launch ? ", Nairobi" : ""}`,
    area_id: area_.id,
    area: area.slug,
    city_id: NAIROBI.id,
    phone: fakePhone("venue", 50_000 + index),
    whatsapp_number: hasWhatsapp ? fakePhone("venue", index) : null,
    website: rng.chance(0.6) ? `https://${slug}.example.test` : null,
    instagram_handle: rng.chance(0.7) ? `fx_${slug.replace(/-/g, "_").slice(0, 24)}` : null,
    hours,
    status,
    opens_on: status === "opening_soon" ? fromAnchor(clock, rng.int(5, 40)).slice(0, 10) : null,
    price_band: band,
    price_per_head_minor: perHead * 100,
    currency: "KES",
    booking_method: booking,
    group_capacity: rng.int(shape.groupCapacity[0], shape.groupCapacity[1]),
    age_limit: shape.ageLimit,
    description: rng.pick(DESCRIPTIONS[category]),
    listing_status: listing,
    confidence: Math.round((status === "unverified" ? rng.int(35, 60) : rng.int(70, 98))) / 100,
    claimed_by: null,
    first_seen: fromAnchor(clock, firstSeenDays),
    last_seen: fromAnchor(clock, -rng.int(0, 6)),
    last_verified: status === "unverified" ? null : fromAnchor(clock, -rng.int(1, 60)),
    tag_slugs: tagSlugs,
    serves_alcohol: servesAlcohol,
    diet_support: dietSupport,
    allergen_data: "unknown",
  };
}

function scatter(area: AreaSeed, rng: Rng): { lat: number; lng: number } {
  const r = area.radiusKm * Math.sqrt(rng.next());
  const t = rng.next() * 2 * Math.PI;
  const dLat = (r * Math.sin(t)) / 111;
  const dLng = (r * Math.cos(t)) / (111 * Math.cos((area.lat * Math.PI) / 180));
  return { lat: round6(area.lat + dLat), lng: round6(area.lng + dLng) };
}

function round6(x: number): number {
  return Math.round(x * 1e6) / 1e6;
}

// --- Dishes for menus -------------------------------------------------------------

interface Dish {
  name: string;
  section: string;
  kes: number;
  diet: string[];
  allergens: string[];
}

const DISHES: readonly Dish[] = [
  { name: "Chapati and beans", section: "Mains", kes: 450, diet: ["vegetarian", "vegan"], allergens: ["gluten"] },
  { name: "Beef pilau", section: "Mains", kes: 850, diet: ["halal"], allergens: [] },
  { name: "Grilled tilapia, ugali and greens", section: "Mains", kes: 1_400, diet: ["pescatarian"], allergens: ["fish"] },
  { name: "Goat choma (half kilo)", section: "Grill", kes: 1_200, diet: ["halal"], allergens: [] },
  { name: "Chicken tikka skewers", section: "Grill", kes: 1_100, diet: ["halal"], allergens: ["dairy"] },
  { name: "Pork ribs with kachumbari", section: "Grill", kes: 1_600, diet: [], allergens: ["soy"] },
  { name: "Peanut stew with rice", section: "Mains", kes: 900, diet: ["vegetarian", "vegan"], allergens: ["peanut"] },
  { name: "Prawn curry", section: "Mains", kes: 1_900, diet: ["pescatarian"], allergens: ["shellfish", "dairy"] },
  { name: "Mukimo with mushroom sauce", section: "Mains", kes: 950, diet: ["vegetarian"], allergens: ["dairy"] },
  { name: "Samosa trio", section: "Small plates", kes: 350, diet: ["vegetarian"], allergens: ["gluten"] },
  { name: "Cassava chips with pilipili", section: "Small plates", kes: 300, diet: ["vegetarian", "vegan"], allergens: [] },
  { name: "Sesame chicken wings", section: "Small plates", kes: 750, diet: [], allergens: ["sesame", "soy", "gluten"] },
  { name: "Cashew and mango salad", section: "Small plates", kes: 700, diet: ["vegetarian", "vegan"], allergens: ["tree_nut"] },
  { name: "Mandazi with honey", section: "Sweet", kes: 250, diet: ["vegetarian"], allergens: ["gluten", "egg", "dairy"] },
  { name: "Coconut panna cotta", section: "Sweet", kes: 550, diet: ["vegetarian"], allergens: ["dairy"] },
  { name: "Passion fruit sorbet", section: "Sweet", kes: 400, diet: ["vegetarian", "vegan"], allergens: [] },
  { name: "Dawa (no alcohol)", section: "Drinks", kes: 350, diet: ["vegetarian", "vegan"], allergens: [] },
  { name: "Spiced chai", section: "Drinks", kes: 200, diet: ["vegetarian"], allergens: ["dairy"] },
  { name: "House cocktail", section: "Drinks", kes: 900, diet: ["vegetarian", "vegan"], allergens: [] },
  { name: "Local craft lager", section: "Drinks", kes: 450, diet: ["vegetarian", "vegan"], allergens: ["gluten"] },
];

// --- Excerpts: invented, no reviewer names ------------------------------------------

const EXCERPTS: readonly [string, number][] = [
  ["Service was quick even on a busy Friday.", 4.5],
  ["Food was good but the music was too loud to talk.", 3.5],
  ["Great for a group, they joined three tables for us.", 4.5],
  ["Waited forty minutes for our mains.", 2.5],
  ["Lovely terrace at sunset. Drinks a bit pricey.", 4],
  ["Parking was easy and the guard was helpful.", 4],
  ["Staff knew which dishes had nuts. Felt safe.", 5],
  ["Fine, nothing special.", 3],
  ["Best chips in the area, honestly.", 4.5],
  ["Booked by WhatsApp and the table was ready.", 5],
];

function addPlaceExtras(w: VenueWorld, p: PlaceRow, i: number, rng: Rng, clock: Clock): void {
  // Sources and outside ids: every place came from the vendor or open data, or both.
  const fromVendor = rng.chance(0.8);
  const fromOverture = rng.chance(0.6) || !fromVendor;
  if (fromVendor) {
    w.place_external_ids.push({ id: fixtureId(`extid:${p.slug}:vendor`), place_id: p.id, system: "fixture-vendor", external_id: `fxv-${i.toString(36).padStart(5, "0")}` });
    w.place_sources.push({ id: fixtureId(`psrc:${p.slug}:vendor`), place_id: p.id, source_id: sourceId("fixture-vendor"), source_record_id: `fxv-${i}`, licence: "vendor", fetched_at: fromAnchor(clock, -rng.int(1, 20)), raw_facts: { name: p.name, category: p.category, phone: p.phone } });
  }
  if (fromOverture) {
    w.place_external_ids.push({ id: fixtureId(`extid:${p.slug}:overture`), place_id: p.id, system: "overture", external_id: `fxo-${(i * 7919).toString(16)}` });
    w.place_sources.push({ id: fixtureId(`psrc:${p.slug}:overture`), place_id: p.id, source_id: sourceId("fixture-overture"), source_record_id: `fxo-${i}`, licence: "open", fetched_at: fromAnchor(clock, -rng.int(5, 40)), raw_facts: { name: p.name, location: p.location } });
  }

  // Competing field values for every tenth place, so purge-by-source and winner order can be tested.
  if (i % 10 === 0) {
    const vendorPhone = p.phone!.replace(/\d$/, (d) => String((Number(d) + 1) % 10));
    w.place_field_values.push(
      { id: fixtureId(`pfv:${p.slug}:phone:vendor`), place_id: p.id, field_name: "phone", value: vendorPhone, source_id: sourceId("fixture-vendor"), licence_class: "vendor", fetched_at: fromAnchor(clock, -30), confidence: 0.7, is_current: false },
      { id: fixtureId(`pfv:${p.slug}:phone:ours`), place_id: p.id, field_name: "phone", value: p.phone, source_id: sourceId("fixture-ours"), licence_class: "ours", fetched_at: fromAnchor(clock, -3), confidence: 0.95, is_current: true },
      { id: fixtureId(`pfv:${p.slug}:hours:vendor`), place_id: p.id, field_name: "hours", value: p.hours, source_id: sourceId("fixture-vendor"), licence_class: "vendor", fetched_at: fromAnchor(clock, -30), confidence: 0.7, is_current: true },
    );
  }

  // Ratings and excerpts from the fixture vendor.
  if (fromVendor && p.listing_status !== "candidate") {
    const rating = Math.round((3 + rng.next() * 1.8) * 10) / 10;
    const count = rng.int(4, 900);
    w.place_ratings_external.push({ id: fixtureId(`rating:${p.slug}`), place_id: p.id, source: "google_vendor", rating, count, spread: spread(rating, count, rng), as_of: fromAnchor(clock, -rng.int(1, 14)).slice(0, 10) });
    if (rng.chance(0.4)) {
      for (const [k, [text, r]] of rng.sample(EXCERPTS, rng.int(1, 3)).entries()) {
        w.place_review_excerpts.push({ id: fixtureId(`excerpt:${p.slug}:${k}`), place_id: p.id, source_id: sourceId("fixture-vendor"), text, rating: r, review_date: fromAnchor(clock, -rng.int(5, 200)).slice(0, 10), market: "KE" });
      }
    }
  }

  // Tags.
  for (const t of p.tag_slugs) {
    w.place_tags.push({ id: fixtureId(`ptag:${p.slug}:${t}`), place_id: p.id, tag_id: tagId(t), weight: Math.round(rng.next() * 100) / 100, origin: rng.pick(["takes", "venue", "extraction"] as const), count: rng.int(1, 40) });
  }

  // Menus for about half of food and drinks places.
  if ((p.category === "food" || p.category === "drinks") && rng.chance(0.55)) {
    const confirmed = rng.chance(0.5);
    const menuId = fixtureId(`menu:${p.slug}`);
    w.menus.push({ id: menuId, place_id: p.id, source: confirmed ? "venue_upload" : "venue_site", fetched_at: fromAnchor(clock, -rng.int(2, 60)), page_hash: fixtureId(`menuhash:${p.slug}`).replace(/-/g, ""), confirmed_by_venue_at: confirmed ? fromAnchor(clock, -rng.int(1, 30)) : null });
    const pool = DISHES.filter((d) => p.serves_alcohol || !["House cocktail", "Local craft lager"].includes(d.name));
    for (const d of rng.sample(pool, rng.int(8, 14))) {
      const price = Math.round((d.kes * (0.7 + p.price_band * 0.2)) / 10) * 10;
      w.menu_items.push({ id: fixtureId(`dish:${p.slug}:${slugify(d.name)}`), menu_id: menuId, name: d.name, section: d.section, price_minor: price * 100, diet_labels: d.diet, allergens: confirmed ? d.allergens : [], allergens_confirmed: confirmed });
    }
    if (confirmed) p.allergen_data = "confirmed";
  }

  // Stats.
  w.place_stats.push({
    place_id: p.id,
    tonightly_rating: p.listing_status === "live" && rng.chance(0.7) ? Math.round((3 + rng.next() * 2) * 10) / 10 : null,
    criteria_averages: {},
    take_counts: { v0: 0, v1: 0, v2: 0, v3: 0 },
    save_count: rng.int(0, 120),
    plan_wins: rng.int(0, 15),
    reply_time_median_min: p.whatsapp_number ? rng.int(4, 50) : null,
    confirm_rate: p.whatsapp_number ? Math.round(rng.int(55, 98)) / 100 : null,
    bookability: p.booking_method === "whatsapp" ? 0.9 : p.booking_method === "walk_in" ? 0.6 : 0.7,
  });

  // Deals on a few places.
  if (p.listing_status === "live" && (p.category === "drinks" || p.category === "food" || p.category === "hospitality") && rng.chance(0.08)) {
    w.deals.push({
      id: fixtureId(`deal:${p.slug}`),
      place_id: p.id,
      terms: rng.pick(["Two-for-one cocktails 5pm to 7pm", "20% off the bill for groups of 6 or more", "Free dessert with any main on Tuesdays", "Kids eat free at Sunday brunch"]),
      days: rng.sample(["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as Weekday[], rng.int(1, 4)),
      valid_from: fromAnchor(clock, -10).slice(0, 10),
      valid_to: fromAnchor(clock, rng.int(5, 60)).slice(0, 10),
      source_id: sourceId("fixture-public-pages"),
      labelled_as_offer: true,
    });
  }
}

function spread(rating: number, count: number, rng: Rng): number[] {
  const weights = [1, 2, 3, 4, 5].map((s) => Math.exp(-Math.abs(s - rating) * 1.2) + rng.next() * 0.05);
  const sum = weights.reduce((a, b) => a + b, 0);
  return weights.map((w) => Math.round((w / sum) * count));
}

/**
 * Add WhatsApp opt-ins and deposit rules after people exist, because
 * opt-ins from the claim flow point at a claim. Returns the opted-in places,
 * in a stable order, for the scripted fake venues.
 */
export function addOptins(w: VenueWorld, rng: Rng, clock: Clock): PlaceRow[] {
  const eligible = w.places.filter((p) => p.whatsapp_number && p.status === "open" && p.listing_status === "live" && p.booking_method === "whatsapp");
  const opted = eligible.slice(0, 60);
  opted.forEach((p, i) => {
    w.venue_messaging_optins.push({
      id: fixtureId(`optin:${p.slug}`),
      place_id: p.id,
      channel: "whatsapp",
      whatsapp_number: p.whatsapp_number!,
      opted_in_at: fromAnchor(clock, -rng.int(3, 90)),
      how_given: rng.pick(["claim_flow", "inbound_message", "recorded_call"] as const),
      evidence_ref: `fixture-evidence-${i}`,
      // Two opted out and one paused, for the "not eligible" paths.
      opted_out_at: i === 58 || i === 59 ? fromAnchor(clock, -1) : null,
      paused: i === 57,
    });
  });
  return opted;
}

export function addDepositRule(w: VenueWorld, p: PlaceRow, perHeadKes: number): void {
  w.deposit_rules.push({
    id: fixtureId(`deposit:${p.slug}`),
    place_id: p.id,
    per_head_minor: perHeadKes * 100,
    flat_minor: null,
    applies_from_party_size: 6,
    refund_bands: [
      { hours_before: 24, refund_pct: 100 },
      { hours_before: 4, refund_pct: 50 },
      { hours_before: 0, refund_pct: 0 },
    ],
    hold_minutes: 30,
  });
}
