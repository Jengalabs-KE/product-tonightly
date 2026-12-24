// Made-up Today data for stories and tests, from prototype v2's Today screen.
// Every person, place and event is invented. Photos are prototype v2's free-licence Unsplash stand-ins
// (design/prototype-v2/photos.js), hotlinked, not stored; they are not of these places. No faces: avatars use initials.
// Byte-for-byte copy in packages/ui-web/src/v2/sample.ts.
import type { PlanSummary, TodayFeedData } from "./feed";

const photo = (id: string) => `https://images.unsplash.com/photo-${id}?w=600&q=70&auto=format&fit=crop`;
export const SAMPLE_PHOTOS = {
  saffron: photo("1552960226-639240203497"),
  lantern: photo("1573047330199-9a915400744f"),
  lantern2: photo("1695128751971-b3b050b5e13e"),
  kanzi: photo("1758165532022-a68f291317ba"),
  mercato: photo("1792802966794-4555a7e96e31"),
  kiko: photo("1591274014221-36d4fe45f4a5"),
  ember: photo("1764397514672-63b1a7a79110"),
  bean: photo("1685439182295-600f6735d155"),
  thornhill: photo("1670710028442-06a2df4bdf85"),
  saffronRoom: photo("1653259038915-7cf0b7a4dd6c"),
} as const;
const P = SAMPLE_PHOTOS;

export const SAMPLE_CREW = [{ name: "Amani" }, { name: "Wanjiru" }, { name: "Kamau" }, { name: "Brian", out: true }, { name: "Achieng" }];

export const SAMPLE_PLAN: PlanSummary = {
  context: "Amani's crew · Friday 8:00pm",
  title: "Friday dinner",
  status: "Saffron Yard is leading",
  people: SAMPLE_CREW,
  count: "4 in · picks close 6pm",
  photo: P.saffron,
};

export const SAMPLE_FEED: TodayFeedData = {
  tonight: {
    items: [
      { id: "t1", title: "Afro House Sunset", meta: "Lantern House · till 11pm", photo: P.lantern2, tag: "Live", tagKind: "live" },
      { id: "t2", title: "Jazz on the Terrace", meta: "Mercato Verde · 7:30pm · Free", photo: P.mercato },
      { id: "t3", title: "Kanzi Rooftop", meta: "Small plates · 12 min", photo: P.kanzi },
      { id: "t4", title: "Kiko's Kitchen", meta: "Walk in now · 8 min", photo: null },
    ],
  },
  trending: {
    items: [
      { id: "b1", title: "Kanzi Rooftop", meta: "Small plates · Westlands · 12 min", photo: P.kanzi, buzz: "150+ mentions", why: "Instagram 41 posts · 38 saves on Plansy" },
      { id: "b2", title: "Salsa Social", meta: "Thu 8pm · Kilimani · KSh 500", photo: P.saffronRoom, buzz: "Selling fast", why: "Ticket site: 80% sold · 22 shares" },
      { id: "b3", title: "Ember & Ash", meta: "Grill · Kilimani · 15 min", photo: P.ember, buzz: "90+ mentions", why: "Press: 1 article · 19 Takes" },
    ],
  },
  weekend: {
    items: [
      { id: "w1", title: "Afro House Sunset", meta: "Sat 4pm · Lantern House · KSh 1,500", photo: P.lantern, date: "Sat 6 Dec" },
      { id: "w2", title: "Laugh Lab Open Mic", meta: "Fri 8pm · The Copper Pot · Free", photo: null, date: "Fri 5 Dec" },
      { id: "w3", title: "Garden brunch", meta: "Sun 11am · Thornhill Gardens", photo: P.thornhill, date: "Sun 7 Dec" },
    ],
  },
  friends: {
    takes: [
      {
        id: "k1", author: { name: "Wanjiru" }, place: "Lantern House", when: "2h · with 3 friends", kind: "Visit", photo: P.lantern,
        rating: 4.5, criteria: "Food 5 · Vibe 5 · Value 4", text: "Best sunset in Westlands. Go before 6 for a rail seat.", reactions: { yummy: 12, helpful: 4 },
      },
    ],
    rows: [
      { id: "r1", person: { name: "Brian" }, action: "went to Kiko's Kitchen", sub: "Last night · with Kamau and Otieno", thumb: P.kiko },
      { id: "r2", person: { name: "Achieng" }, action: "saved Mercato Verde", sub: "\"Ask for the garden table.\" · Sat", thumb: P.mercato },
      { id: "r3", person: { name: "Kamau" }, action: "is going to Salsa Social", sub: "Thu 8pm · 2 friends going", thumb: P.saffronRoom },
    ],
  },
  fresh: {
    items: [
      { id: "n1", title: "The Copper Pot", meta: "Grill · Opened Mon · Westlands", photo: P.ember, tag: "New", tagKind: "glass" },
      { id: "n2", title: "Bean & Bloom", meta: "Brunch · New menu · Lavington", photo: P.bean, tag: "New menu", tagKind: "glass" },
      { id: "n3", title: "Nightjar Lounge", meta: "Small plates · Opened Fri · CBD", photo: null, tag: "New", tagKind: "new" },
    ],
  },
  collections: {
    items: [
      { id: "c1", title: "Rooftops", count: 24, photo: P.lantern2 },
      { id: "c2", title: "Live music", count: 31, photo: P.mercato },
      { id: "c3", title: "Sunday brunch", count: 18, photo: P.thornhill },
      { id: "c4", title: "Date night", count: 27, photo: P.saffronRoom },
    ],
  },
};
