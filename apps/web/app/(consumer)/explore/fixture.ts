// A FIXTURE reply for Explore, in the spec's reply shape (docs/product/20, part 3), until the real route
// (POST /explore, pex35) exists. Everything here is made up: no real venue, organiser, person, phone or
// caption, and every link goes to example.com. It is read only through loadExplore() in load.ts.
//
// The fixture also carries bad data on purpose, so the page's guards are tested end to end:
// reasons that are personal, have no code or have an unknown code (never drawn), a card with no source
// (never shown), and source links that are not plain web addresses (no link).
import { dayLabel } from "@/src/consumer/lib/format";
import { wallToIso } from "@/src/consumer/lib/time";
import { WINDOW_SETTINGS, cityDay, daysAhead, windowLabel, windowRange } from "@/src/consumer/lib/windows";
import type { ExploreReply, ExploreRequest, ReplyCard, ReplyEmpty, RequestWindow } from "./types";

/** A fixture card: a reply card, plus which windows it is in and how many hours ago each source was checked. */
type FixtureCard = Omit<ReplyCard, "sources" | "dayParts" | "actions" | "buzz" | "flags" | "subtitle" | "booking"> & {
  in: RequestWindow[];
  subtitle?: string;
  flags?: string[];
  buzz?: string;
  booking?: ReplyCard["booking"];
  sources: Array<{ name: string; link?: string; hoursAgo?: number }>;
};

/** The fixture knows the week ahead: a day picked further out has nothing listed. */
export const FIXTURE_DAYS_AHEAD = 7;
export const FIXTURE_WHERE = "All of Nairobi";

const src = (path: string) => `https://example.com/fixture/${path}`;

export const FIXTURE_CARDS: FixtureCard[] = [
  // Things to do --------------------------------------------------------------------------------------
  {
    kind: "activity", id: "fx-a1", title: "Fig Loop Test Trail", subtitle: "A made-up forest walk, 5 km", category: "outdoors", area: "Karen",
    in: ["now", "today", "day", "weekend"], timeLine: "Open till 18:00", price: "Under KES 500 a head", trust: "Verified",
    location: { lat: -1.3201, lng: 36.7102 },
    sources: [{ name: "Made-up Trails (fixture)", link: src("fig-loop"), hoursAgo: 2 }, { name: "Plansy checks", hoursAgo: 30 }],
    reasons: [
      { code: "distance.minutes", text: "25 minutes from you" },
      { code: "time.open_till", text: "Open till 18:00" },
      { code: "weather.dry", text: "Dry afternoon, good for outdoors" },
      { code: "time.day_part", text: "Good for a Saturday afternoon" },
      { code: "fresh.venue", text: "Confirmed by the venue 2 days ago" },
    ],
  },
  {
    kind: "activity", id: "fx-a2", title: "Test Giraffe Lookout", subtitle: "A made-up wildlife centre", category: "wildlife", area: "Lang'ata",
    in: ["today", "day", "weekend"], timeLine: "Open till 17:00", price: "KES 1,500 to 3,000", trust: "Found",
    location: { lat: -1.3755, lng: 36.7448 },
    sources: [{ name: "Made-up Wildlife Centre's site (fixture)", link: src("giraffe-lookout"), hoursAgo: 2 }],
    reasons: [
      { code: "taste.matches", text: "Matches your taste for wildlife" },
      { code: "time.takes", text: "Takes about 2 hours, done by 15:00" },
      { code: "kids.ok", text: "Good with kids" },
      { code: "fresh.checked", text: "Checked 2 hours ago on the venue page" },
    ],
  },
  {
    kind: "activity", id: "fx-a3", title: "Made-up Rail Museum", subtitle: "Old engines and a model line", category: "sights-culture", area: "City centre",
    in: ["today", "day", "weekend"], timeLine: "Open all day", price: "Under KES 1,000 a head", trust: "Verified", flags: ["Hours may be out of date"],
    location: { lat: -1.2921, lng: 36.8219 },
    sources: [{ name: "Made-up Museums Board (fixture)", link: src("rail-museum"), hoursAgo: 24 * 40 }],
    reasons: [
      { code: "time.open_all_day", text: "Open all day" },
      { code: "weather.indoors", text: "Rain from 15:00, and this one is indoors" },
      { code: "price.under_budget", text: "Under your KES 1,000 a head" },
      { code: "group.fits", text: "Takes groups of up to 12" },
    ],
  },
  {
    kind: "activity", id: "fx-a4", title: "Test Kart Track", subtitle: "Made-up go-karting, 10-minute heats", category: "active-sport", area: "Lang'ata",
    in: ["now", "today", "tonight", "day", "weekend"], timeLine: "Open till 22:00", price: "KES 1,500 to 3,000", trust: "Found",
    location: { lat: -1.3312, lng: 36.7801 },
    sources: [{ name: "Made-up Karting (fixture)", link: src("kart-track"), hoursAgo: 5 }],
    reasons: [
      { code: "friends.going", text: "3 friends are going" },
      { code: "time.open_till", text: "Open till 22:00" },
      { code: "group.fits", text: "Takes groups of up to 8" },
      { code: "new.this_week", text: "New this week" },
    ],
  },
  {
    kind: "activity", id: "fx-a5", title: "Made-up Clay Studio: pottery class", subtitle: "Make a bowl, take it home", category: "classes-making", area: "Kilimani",
    in: ["day", "weekend"], timeLine: "About 2 hours", price: "KES 2,500 a head", trust: "Unconfirmed",
    booking: { how: "link", link: src("clay-studio/book") },
    location: { lat: -1.2906, lng: 36.7834 },
    sources: [
      { name: "Made-up Clay Studio's site (fixture)", link: src("clay-studio"), hoursAgo: 3 },
      // Not plain web addresses: the page shows the source and gives no link.
      { name: "Made-up class list (fixture)", link: "javascript:alert(1)", hoursAgo: 3 },
      { name: "Made-up flyer (fixture)", link: "data:text/html,<b>hello</b>" },
    ],
    reasons: [
      // No code, and a code the page does not know: both are treated as personal and never drawn.
      { text: "Because you like making things" },
      { code: "mood.cosy", text: "A cosy pick for you" },
      { code: "time.takes", text: "Takes about 2 hours, done by 13:00" },
      { code: "time.day_part", text: "Good for a Saturday morning" },
    ],
  },
  {
    kind: "activity", id: "fx-a6", title: "Test Sundowner Ridge", subtitle: "A made-up viewpoint, short walk up", category: "views-sundowners", area: "Karen",
    in: ["now", "tonight", "day", "weekend"], timeLine: "Open till 19:00", price: "Free", trust: "Found", buzz: "Busy this week",
    location: { lat: -1.3398, lng: 36.6954 },
    sources: [{ name: "Made-up Trails (fixture)", link: src("sundowner-ridge"), hoursAgo: 20 }],
    reasons: [
      { code: "time.best_at_sunset", text: "Best at sunset, 18:32 today" },
      { code: "price.free", text: "Free" },
      { code: "distance.area", text: "In Karen" },
      { code: "buzz.label", text: "Busy this week" },
    ],
  },
  {
    kind: "activity", id: "fx-a7", title: "Made-up Bowling Lanes", subtitle: "Eight lanes and an arcade", category: "games-fun", area: "Westlands",
    in: ["now", "tonight", "day", "weekend"], timeLine: "Open till 23:00", price: "Under KES 1,000 a head", trust: "Verified",
    location: { lat: -1.2648, lng: 36.8031 },
    sources: [{ name: "Made-up Lanes (fixture)", link: src("bowling-lanes"), hoursAgo: 8 }],
    reasons: [
      { code: "time.open_till", text: "Open till 23:00" },
      { code: "weather.indoors", text: "Rain from 21:00, and this one is indoors" },
      { code: "group.fits", text: "Takes groups of up to 6" },
    ],
  },
  {
    kind: "activity", id: "fx-a8", title: "Test Spa Garden", subtitle: "A made-up day spa", category: "wellness", area: "Gigiri",
    in: ["today", "day", "weekend"], timeLine: "Open till 17:00", price: "KES 3,000 to 6,000", trust: "Found",
    booking: { how: "call" },
    sources: [{ name: "Made-up Spa Garden's site (fixture)", link: src("spa-garden"), hoursAgo: 50 }],
    reasons: [
      { code: "time.open_till", text: "Open till 17:00" },
      { code: "time.day_part", text: "Good for a Saturday morning" },
    ],
  },
  // Events ---------------------------------------------------------------------------------------------
  {
    kind: "event", id: "fx-e1", title: "Made-up Jazz Night", subtitle: "A five-piece band, two sets", category: "nightlife", area: "Westlands",
    in: ["tonight", "day", "weekend"], timeLine: "Starts 20:00", price: "KES 1,000 to 2,000", trust: "Found", buzz: "Selling fast",
    booking: { how: "tickets", link: src("jazz-night/tickets") },
    location: { lat: -1.2671, lng: 36.8062 },
    sources: [{ name: "Made-up Events (fixture)", link: src("jazz-night"), hoursAgo: 2 }],
    reasons: [
      { code: "time.starts_at", text: "Starts at 20:00" },
      { code: "fresh.checked", text: "Checked 2 hours ago on the ticket page" },
      { code: "buzz.label", text: "Selling fast" },
    ],
  },
  {
    kind: "event", id: "fx-e2", title: "Test Open-air Film Night", subtitle: "A made-up film under the trees", category: "shows-screens", area: "Karen",
    in: ["tonight", "weekend"], timeLine: "Starts 19:30", price: "KES 1,000 to 2,000", trust: "Verified", flags: ["Sold out"], buzz: "Selling fast",
    sources: [{ name: "Made-up Film Club (fixture)", link: src("film-night"), hoursAgo: 1 }],
    reasons: [
      { code: "time.starts_at", text: "Starts at 19:30" },
      { code: "weather.dry", text: "Dry evening, good for outdoors" },
      { code: "buzz.label", text: "Selling fast" },
    ],
  },
  {
    kind: "event", id: "fx-e3", title: "Made-up Sunday Market", subtitle: "Stalls, snacks and a play corner", category: "family-kids", area: "Lavington",
    in: ["now", "today", "weekend"], timeLine: "On now, till 16:00", price: "Free", trust: "Found",
    location: { lat: -1.2789, lng: 36.7689 },
    sources: [{ name: "Made-up Markets (fixture)", link: src("sunday-market"), hoursAgo: 6 }],
    reasons: [
      { code: "time.on_now", text: "On now, till 16:00" },
      { code: "kids.ok", text: "Good with kids" },
      { code: "price.free", text: "Free" },
    ],
  },
  {
    kind: "event", id: "fx-e4", title: "Test Comedy Hour", subtitle: "Four made-up comics", category: "shows-screens", area: "Kilimani",
    in: ["now", "tonight"], timeLine: "Starts 20:30", price: "Under KES 1,000 a head", trust: "Unconfirmed",
    booking: { how: "tickets", link: src("comedy-hour/tickets") },
    location: { lat: -1.2889, lng: 36.7872 },
    sources: [{ name: "Made-up Comedy Club (fixture)", link: src("comedy-hour") }],
    reasons: [
      { code: "time.starts_in", text: "Starts in 40 minutes" },
      { code: "new.this_week", text: "New this week" },
    ],
  },
  {
    kind: "event", id: "fx-e5", title: "Made-up Rooftop DJ Set", subtitle: "House and amapiano till late", category: "nightlife", area: "Westlands",
    in: ["tonight", "weekend"], timeLine: "Starts 22:00", price: "KES 1,000 to 2,000", trust: "Found",
    location: { lat: -1.2633, lng: 36.8044 },
    sources: [{ name: "Made-up Events (fixture)", link: src("rooftop-dj"), hoursAgo: 12 }],
    reasons: [
      { code: "friends.saved", text: "2 friends saved this" },
      { code: "time.starts_at", text: "Starts at 22:00" },
    ],
  },
  // Places ---------------------------------------------------------------------------------------------
  {
    kind: "place", id: "fx-p1", title: "Skyline Test Bar", subtitle: "A made-up rooftop bar", category: "views-sundowners", area: "Westlands",
    in: ["now", "tonight", "day", "weekend"], timeLine: "Open till 01:00", price: "KES 1,500 to 3,000", trust: "Verified",
    location: { lat: -1.2655, lng: 36.8078 },
    sources: [{ name: "Skyline Test Bar's site (fixture)", link: src("skyline-bar"), hoursAgo: 26 }],
    reasons: [
      { code: "time.open_till", text: "Open till 01:00" },
      { code: "time.best_at_sunset", text: "Best at sunset, 18:32 today" },
    ],
  },
  {
    kind: "place", id: "fx-p2", title: "Mama Test Kitchen", subtitle: "Made-up home cooking", category: "food", area: "Kilimani",
    in: ["now", "today", "tonight", "day", "weekend"], timeLine: "Open till 22:00", price: "Under KES 1,000 a head", trust: "Found",
    location: { lat: -1.2931, lng: 36.7865 },
    sources: [{ name: "Plansy checks", hoursAgo: 72 }],
    reasons: [
      { code: "taste.been_before", text: "You've been here 3 times" },
      { code: "time.open_till", text: "Open till 22:00" },
      { code: "price.under_budget", text: "Under your KES 1,000 a head" },
    ],
  },
  {
    kind: "place", id: "fx-p3", title: "Test Garden Cafe", subtitle: "A made-up cafe with a lawn", category: "family-kids", area: "Lavington",
    in: ["now", "today", "day", "weekend"], timeLine: "Open till 18:00", price: "Under KES 1,000 a head", trust: "Found",
    location: { lat: -1.2812, lng: 36.7711 },
    sources: [{ name: "Test Garden Cafe's site (fixture)", link: src("garden-cafe"), hoursAgo: 4 }],
    reasons: [
      { code: "time.open_till", text: "Open till 18:00" },
      { code: "kids.ok", text: "Good with kids" },
    ],
  },
  {
    kind: "place", id: "fx-p4", title: "Late Test Lounge", subtitle: "A made-up late bar", category: "nightlife", area: "Westlands",
    in: ["tonight", "weekend"], timeLine: "Open till 04:00", price: "KES 1,500 to 3,000", trust: "Unconfirmed", flags: ["Not re-checked yet"],
    sources: [{ name: "Made-up Listings (fixture)", link: src("late-lounge"), hoursAgo: 24 * 12 }],
    reasons: [{ code: "time.open_till", text: "Open till 04:00" }],
  },
  // A card with no source. The real route drops it before sending; if one arrives, the page never shows it.
  {
    kind: "place", id: "fx-x1", title: "No-source Test Place", subtitle: "Should never be seen", category: "food", area: "Westlands",
    in: ["now", "today", "tonight", "day", "weekend"], timeLine: "Open till 23:00", price: "Free", trust: "Found",
    sources: [],
    reasons: [{ code: "time.open_till", text: "Open till 23:00" }],
  },
];

const NEXT: Record<RequestWindow, Array<{ label: string; window: RequestWindow }>> = {
  now: [{ label: "Today", window: "today" }, { label: "Tonight", window: "tonight" }],
  today: [{ label: "Tonight", window: "tonight" }, { label: "This weekend", window: "weekend" }],
  tonight: [{ label: "This weekend", window: "weekend" }],
  day: [{ label: "This weekend", window: "weekend" }],
  weekend: [{ label: "Tonight", window: "tonight" }],
};

/** The fixture's answer to one request, as the real route would shape it. */
export function fixtureReply(request: ExploreRequest, now: Date): ExploreReply {
  const range = windowRange(request.window, now, { date: request.date }) ?? windowRange("tonight", now);
  const label = windowLabel(request.window, now, { date: request.date });
  const farDay = request.window === "day" && (daysAhead(request.date, now) ?? 0) > FIXTURE_DAYS_AHEAD;

  const kinds = request.kinds?.length ? request.kinds : null;
  const categories = request.categories?.length ? request.categories : null;
  const inWindow = farDay ? [] : FIXTURE_CARDS.filter((c) => c.in.includes(request.window) && (!kinds || kinds.includes(c.kind)));
  const picked = inWindow.filter((c) => !categories || categories.includes(c.category));

  const cards: ReplyCard[] = picked.map(({ in: _in, sources, ...c }) => ({
    ...c,
    subtitle: c.subtitle ?? null,
    dayParts: [],
    booking: c.booking ?? null,
    flags: c.flags ?? [],
    buzz: c.buzz ?? null,
    actions: ["Not for me"],
    sources: sources.map((s) => ({
      name: s.name,
      link: s.link ?? null,
      checkedAt: s.hoursAgo === undefined ? null : new Date(now.getTime() - s.hoursAgo * 3_600_000).toISOString(),
    })),
  }));

  let empty: ReplyEmpty | undefined;
  if (!cards.length) {
    if (farDay) {
      const last = cityDay(now, FIXTURE_DAYS_AHEAD);
      empty = {
        sentence: `Nothing is listed for ${label.split(",")[0]} yet. Listings open about a week ahead.`,
        closest: [{ label: "This weekend", window: "weekend" }, { label: dayLabel(wallToIso(last, 12 * 60)), window: "day", date: last }],
      };
    } else if (inWindow.length) {
      empty = { sentence: "Nothing of those kinds fits this time. Try all kinds, or another time.", closest: NEXT[request.window] };
    } else {
      empty = { sentence: "Nothing is listed for this time yet.", closest: NEXT[request.window] };
    }
  }

  return {
    window: { start: range.from, end: range.to, timeZone: WINDOW_SETTINGS.timeZone, label },
    personalised: false,
    where: FIXTURE_WHERE,
    // No made-up forecast: a weather line must credit a real forecast.
    weather: null,
    sunset: "18:32",
    cards,
    ...(empty ? { empty } : {}),
    nextCursor: null,
  };
}
