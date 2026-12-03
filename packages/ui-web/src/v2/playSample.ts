// Made-up play and rewards data for stories and tests, from prototype v2's "Play and rewards" screens.
// Every person, crew and place is invented; avatars use initials (no faces). Photos are the prototype's
// hotlinked Unsplash stand-ins (SAMPLE_PHOTOS). Byte-for-byte copy in packages/ui-web/src/v2/playSample.ts.
import type { BoardRow, Challenge, CrewStreak, Drop, FriendsOut, LevelData, Reaction, StampEarnedData } from "./play";
import { SAMPLE_CREW, SAMPLE_PHOTOS as P } from "./sample";

export const SAMPLE_STREAK: CrewStreak = {
  crew: "Amani's crew",
  count: 3,
  unit: "Fridays",
  best: { count: 5, when: "Aug – Sep" },
  people: SAMPLE_CREW,
  weeks: [
    { label: "10 Oct", state: "done" }, { label: "17 Oct", state: "miss" }, { label: "24 Oct", state: "done" },
    { label: "31 Oct", state: "miss" }, { label: "7 Nov", state: "miss" }, { label: "14 Nov", state: "done" },
    { label: "21 Nov", state: "done" }, { label: "28 Nov", state: "done" }, { label: "5 Dec", state: "now" },
  ],
};

export const SAMPLE_STAMP: StampEarnedData = {
  name: "Rooftop regular",
  icon: "buildings",
  xp: "+120 XP",
  detail: "3 rooftops in Westlands since October. Held by 4% of Plansy people in Nairobi.",
  places: [
    { title: "Lantern House", when: "14 Nov", how: "Booked", photo: P.lantern },
    { title: "Kanzi Rooftop", when: "22 Nov", how: "Visited", photo: P.kanzi },
    { title: "Skyline Terrace", when: "Last night", how: "Booked", photo: null },
  ],
  next: { name: "Rooftop royalty", icon: "crown-simple", done: 3, of: 6, unit: "rooftops" },
  others: [{ name: "Kamau" }, { name: "Zara" }],
};

export const SAMPLE_BIG_CHALLENGE: Challenge = {
  id: "big", title: "3 new rooftops", sub: "Rooftops you haven't been to", icon: "buildings", photo: P.lantern2, done: 1, of: 3,
  reward: { icon: "buildings", label: "Skyline Stamp" }, friends: [{ name: "Wanjiru" }, { name: "Kamau" }, { name: "Brian" }], joined: "4,812 joined", xp: "+300 XP",
};

export const SAMPLE_CHALLENGES: Challenge[] = [
  { id: "c1", title: "First brunch in Karen", sub: "Any brunch spot in Karen", icon: "sun-horizon", photo: P.thornhill, done: 0, of: 1, reward: { icon: "sun-horizon", label: "Karen brunch Stamp" }, friends: [{ name: "Achieng" }, { name: "Nia" }], joined: "1,940 joined" },
  { id: "c2", title: "3 cuisines you've never had", sub: "Ethiopian and Lebanese done", icon: "bowl-food", photo: P.saffron, done: 2, of: 3, reward: { icon: "globe-hemisphere-east", label: "Explorer flair" }, friends: [{ name: "Wanjiru" }], joined: "3,210 joined" },
  { id: "c3", title: "5 Takes with a photo", sub: "Verified visits count double", icon: "pencil-simple-line", photo: P.kiko, done: 2, of: 5, reward: { icon: "camera", label: "Shutter Stamp" }, friends: [{ name: "Kamau" }, { name: "Zara" }, { name: "Dev" }], joined: "2,480 joined" },
  { id: "c4", title: "Live music, twice", sub: "Jazz on the Terrace tonight would do it", icon: "music-notes", photo: P.mercato, done: 1, of: 2, reward: { icon: "music-notes", label: "Encore Stamp" }, friends: [{ name: "Achieng" }], joined: "1,120 joined" },
];

export const SAMPLE_CHALLENGES_DONE: Challenge[] = [
  { id: "d1", title: "Westlands week", sub: "November", icon: "map-pin", done: 4, of: 4, reward: { icon: "map-pin", label: "Westlands Stamp" }, friends: [], joined: "", earned: "28 Nov" },
];

export const SAMPLE_BOARD: BoardRow[] = [
  { person: { name: "Wanjiru" }, rank: 1, xp: 640, move: 0, sub: "5 Takes · 2 plans · 4 new places", streak: "5-week streak" },
  { person: { name: "Amani" }, rank: 2, xp: 590, move: 2, sub: "3 Takes · 4 plans · 2 new places", me: true },
  { person: { name: "Kamau" }, rank: 3, xp: 455, move: -1, sub: "4 Takes · 1 plan · 3 new places" },
  { person: { name: "Achieng" }, rank: 4, xp: 310, move: -1, sub: "2 Takes · 1 plan · 2 new places" },
  { person: { name: "Brian" }, rank: 5, xp: 180, move: 0, sub: "1 Take · 2 nights out" },
];

export const SAMPLE_DROP_OPEN: Drop = {
  state: "open",
  when: "Tue 2 Dec · opened 5:02pm",
  streak: 6,
  pick: {
    title: "Jazz on the Terrace",
    meta: "Mercato Verde · Kilimani · 7:30pm · Free · 14 min",
    photo: P.mercato,
    why: "You saved 2 live music spots this month and you haven't been to Mercato Verde. Achieng is going.",
    facts: ["Hours checked today", "No booking needed", 'Counts for "Live music, twice"'],
    going: { people: [{ name: "Achieng" }, { name: "Imani" }, { name: "Liam" }], label: "Achieng and 2 friends of friends going" },
  },
};

export const SAMPLE_DROP_WRAPPED: Drop = { state: "wrapped", when: "Opens in 1h 12m", countdown: [1, 12, 40], streak: 6 };

export const SAMPLE_REACTIONS: Reaction[] = [
  { key: "yummy", count: 13, on: true },
  { key: "helpful", count: 4 },
  { key: "found", count: 2 },
];

export const SAMPLE_LEVEL: LevelData = {
  area: "Westlands",
  level: 7,
  title: "Westlands Regular",
  xp: 1240,
  nextAt: 1500,
  nextTitle: "Westlands Insider",
  rank: "top 8% in Westlands",
  week: [{ day: "W", xp: 30 }, { day: "T", xp: 0 }, { day: "F", xp: 160 }, { day: "S", xp: 60 }, { day: "S", xp: 0 }, { day: "M", xp: 0 }, { day: "Today", xp: 60 }],
};

export const SAMPLE_FRIENDS_OUT: FriendsOut = {
  count: 12,
  areas: "Westlands 7 · Kilimani 3 · CBD 2",
  people: [{ name: "Wanjiru" }, { name: "Kamau" }, { name: "Zara" }, { name: "Dev" }, { name: "Nia" }, { name: "Liam" }],
};
