// Play and rewards (decision 43, design/prototype-v2/MOTION-AND-PLAY.md): the data each play part takes,
// the XP table, the levels, the 14 motions with their timing, easing, haptics and Reduce Motion fallback,
// and the guardrail copy the screens show. Platform-neutral: packages/ui-web/src/v2/play.ts is a
// byte-for-byte copy (a test checks it).
import type { Person } from "./feed";

/* ---------------- data ---------------- */

/** One week of a crew streak: counted, missed, or this week (still open). */
export type StreakWeek = { label: string; state: "done" | "miss" | "now" };

export type CrewStreak = {
  crew: string;
  /** Weeks in a row that counted. 0: no streak yet. */
  count: number;
  /** "Fridays" when the crew usually goes out on a Friday, otherwise "weeks". */
  unit: string;
  best?: { count: number; when: string };
  people: Person[];
  weeks: StreakWeek[];
  /** Paused (1 free pause a month): the flame waits. */
  paused?: { by: string; until: string };
};

export type StampKind = "prim" | "ink" | "lock";
/** Icon names the play parts draw (a subset of the kit icons, all Phosphor). */
export type PlayIcon =
  | "buildings" | "crown-simple" | "users-three" | "map-pin" | "moon-stars" | "music-notes" | "camera" | "sun-horizon"
  | "bowl-food" | "globe-hemisphere-east" | "chat-circle-text" | "pencil-simple-line" | "gift" | "fire";

export type StampEarnedData = {
  name: string;
  icon: PlayIcon;
  /** "+120 XP". */
  xp: string;
  /** "3 rooftops in Westlands since October. Held by 4% of Plansy people in Nairobi." */
  detail: string;
  /** The places that earned it, with how each counted (Visited or Booked). */
  places: { title: string; when: string; how: "Visited" | "Booked"; photo?: string | null }[];
  next?: { name: string; icon: PlayIcon; done: number; of: number; unit: string };
  others?: Person[];
};

export type Challenge = {
  id: string;
  title: string;
  sub: string;
  icon: PlayIcon;
  photo?: string | null;
  done: number;
  of: number;
  reward: { icon: PlayIcon; label: string };
  friends: Person[];
  /** "1,940 joined": a real count. */
  joined: string;
  /** "+300 XP" on the month's big one. */
  xp?: string;
  /** Finished challenges show when they were earned. */
  earned?: string;
};

export type BoardRow = {
  person: Person;
  rank: number;
  xp: number;
  /** Places moved since you last looked: up (+), down (-), same (0). */
  move: number;
  sub: string;
  me?: boolean;
  streak?: string;
};

export type DropPick = {
  title: string;
  meta: string;
  photo?: string | null;
  why: string;
  facts: string[];
  going?: { people: Person[]; label: string };
};

export type Drop = {
  /** Before 5pm the drop is wrapped; after, it is open. */
  state: "wrapped" | "open";
  /** "Opens in 1h 12m" or "Tue 2 Dec · opened 5:02pm". */
  when: string;
  /** Countdown to the real daily drop, [hours, minutes, seconds]. Only while wrapped. */
  countdown?: [number, number, number];
  /** Days in a row the drop was opened. */
  streak: number;
  pick?: DropPick;
};

export type ReactionKey = "yummy" | "helpful" | "found";
export type Reaction = { key: ReactionKey; count: number; on?: boolean };

export type LevelData = {
  area: string;
  level: number;
  /** Level name in the area: "Westlands Regular". */
  title: string;
  xp: number;
  /** XP at the next level. */
  nextAt: number;
  nextTitle: string;
  /** "top 8% in Westlands": a real share. */
  rank?: string;
  /** The last 7 days, oldest first. */
  week?: { day: string; xp: number }[];
};

export type FriendsOut = { count: number; areas: string; people: Person[] };

/* ---------------- rules ---------------- */

export const REACTIONS: ReadonlyArray<{ key: ReactionKey; label: string; icon: "fork-knife" | "thumbs-up" | "map-trifold"; spoken: string }> = [
  { key: "yummy", label: "Yummy", icon: "fork-knife", spoken: "found this yummy" },
  { key: "helpful", label: "Helpful", icon: "thumbs-up", spoken: "found this helpful" },
  { key: "found", label: "Found it", icon: "map-trifold", spoken: "found a place through this" },
];

/** XP table (decision 43). No XP for a star rating, buying anything, opening the app or scrolling. */
export const XP_RULES: ReadonlyArray<{ id: string; title: string; sub: string; xp: number; limit?: string }> = [
  { id: "night", title: "Go out with friends", sub: 'Booked through Plansy or "we went"', xp: 100, limit: "Once per night" },
  { id: "plan", title: "Start a plan that happens", sub: "Counts when the night is booked", xp: 80 },
  { id: "take", title: "Write a Take", sub: "+40 with a photo · double when Visited or Booked", xp: 60, limit: "5 Takes a day; 1 per place per 30 days" },
  { id: "first", title: "First Take on a place", sub: "On top of the Take", xp: 50 },
  { id: "new", title: "A place new to you", sub: "First Take on a place: +50 more", xp: 30 },
  { id: "helpful", title: "Helpful from others", sub: "Up to 50 a week", xp: 5, limit: "50 a week" },
];

/** Levels are per area; a new city starts fresh. */
export const LEVELS: ReadonlyArray<{ name: string; from: number; to: number | null }> = [
  { name: "Newcomer", from: 1, to: 2 },
  { name: "Explorer", from: 3, to: 5 },
  { name: "Regular", from: 6, to: 8 },
  { name: "Insider", from: 9, to: 11 },
  { name: "Local legend", from: 12, to: null },
];

export function levelName(level: number): string {
  return LEVELS.find((l) => level >= l.from && (l.to === null || level <= l.to))?.name ?? LEVELS[0]!.name;
}

/** Share of the way to the next level, 0 to 1. */
export function levelProgress(d: Pick<LevelData, "xp" | "nextAt">): number {
  return d.nextAt > 0 ? clamp01(d.xp / d.nextAt) : 0;
}

export function clamp01(n: number): number {
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0;
}

/** "Wanjiru and 11 others found this yummy". Real counts only. */
export function reactionLine(first: string | undefined, count: number, key: ReactionKey = "yummy"): string {
  const spoken = REACTIONS.find((r) => r.key === key)!.spoken;
  if (count <= 0) return "";
  if (!first) return count === 1 ? `1 person ${spoken}` : `${count} people ${spoken}`;
  if (count === 1) return `${first} ${spoken}`;
  const others = count - 1;
  return `${first} and ${others} ${others === 1 ? "other" : "others"} ${spoken}`;
}

/** Confetti frozen mid-fall: seeded, so shots and snapshots are stable. Positions in %, rotation in degrees, shape 0 to 2. */
export function confettiPieces(count: number, seed: number): { left: number; top: number; rotate: number; shape: 0 | 1 | 2; colour: number; delay: number }[] {
  let x = seed;
  const rnd = () => (x = (x * 9301 + 49297) % 233280) / 233280;
  return Array.from({ length: count }, (_, i) => ({
    left: Math.round(rnd() * 100), top: Math.round(rnd() * 100), rotate: Math.round(rnd() * 360),
    shape: (i % 3) as 0 | 1 | 2, colour: i % 5, delay: Math.round(rnd() * 1400),
  }));
}

/** "01:12:40". */
export function countdownText([h, m, s]: [number, number, number]): string {
  return [h, m, s].map((n) => String(Math.max(0, Math.floor(n))).padStart(2, "0")).join(":");
}

/** Board order: highest XP first; ties keep the earlier rank. */
export function sortBoard(rows: readonly BoardRow[]): BoardRow[] {
  return [...rows].sort((a, b) => b.xp - a.xp || a.rank - b.rank);
}

/** The guardrail lines the screens show (MOTION-AND-PLAY.md, "Guardrails"). Never shaming, never money. */
export const PLAY_COPY = {
  streakRule: "A streak can't be bought or repaired with money. Missing a week just starts a new one.",
  streakEmpty: "No streak yet. Go out with 3 or more of the crew this week to start one.",
  streakReminder: "One reminder at most, Thursday 12pm, and only if nothing is planned. It never comes in quiet hours.",
  stampRule: "Stamps come from places you went (Visited or Booked with Plansy). None can be bought.",
  challengeRule: "Rewards are Stamps and profile flair, never money or discounts. A Take counts whatever its rating, and venues can't sponsor a challenge.",
  challengesEmpty: "No challenges joined this month. Join one to see it here.",
  boardRule: "Only your crew sees this board. It counts what each person already shares with the crew. Leave the board any time; you stay in the crew.",
  boardEmpty: "No XP in the crew yet this month. A night out or a Take starts the board.",
  dropRule: "One drop a day at 5pm: a real place or event with hours checked today. The 5pm alert is off unless you turn it on.",
  dropEmpty: "No drop today. Nothing nearby had its hours checked today, so there's nothing to unwrap.",
  reactionRule: "Reactions help the author's trust score, never the place's rating.",
  reactionsEmpty: "No reactions yet.",
  liveRule: "Counts are live and real. Friends show only if they share their nights out with you.",
  friendsOutEmpty: "No friends out yet tonight.",
  levelRule: "No XP for star ratings, for buying anything, or for more than 5 Takes a day. Level is per area: you start fresh in a new city.",
} as const;

/* ---------------- motion (MOTION-AND-PLAY.md, 14 motions) ---------------- */

export type Easing = "standard" | "enter" | "exit" | "bounce" | "linear";
/** The kit's haptic kinds (native): see haptics.tsx for the expo-haptics mapping. */
export type MotionHaptic = "selection" | "light" | "medium" | "soft" | "rigid" | "success" | null;

export type MotionSpec = {
  id: string;
  title: string;
  fires: string;
  /** Main movement, in ms. */
  duration: number;
  easing: Easing;
  /** Pop (bounce) only for joy; money and booking never bounce. */
  pop: boolean;
  /** Which component plays it. */
  component: string;
  haptic: MotionHaptic;
  /** What Reduce Motion shows instead: a fade of this many ms. Nothing is lost. */
  reduced: { fadeMs: number; text: string };
};

export const MOTIONS: readonly MotionSpec[] = [
  { id: "reaction-burst", title: "Reaction burst", fires: "Tap a reaction", duration: 240, easing: "bounce", pop: true, component: "ReactionBar", haptic: "light", reduced: { fadeMs: 150, text: "Icon fills, count fades. No particles." } },
  { id: "everyone-in", title: "Everyone's in.", fires: "The last person says In", duration: 240, easing: "bounce", pop: true, component: "Celebration", haptic: "success", reduced: { fadeMs: 150, text: "Tick and title fade in. No confetti." } },
  { id: "vote-swipe", title: "Vote swipe and stamp", fires: "In, Maybe or Pass in the full Huddle", duration: 240, easing: "bounce", pop: true, component: "Huddle (v1 kit)", haptic: "selection", reduced: { fadeMs: 150, text: "Stamp fades in; cards cross-fade." } },
  { id: "stamp-earned", title: "Stamp earned", fires: "A Stamp unlocks (shown on next open)", duration: 240, easing: "bounce", pop: true, component: "StampEarned", haptic: "success", reduced: { fadeMs: 150, text: "Fade in at full size." } },
  { id: "streak-grow", title: "Streak flame grows", fires: "The week counts", duration: 240, easing: "bounce", pop: true, component: "StreakCard", haptic: "rigid", reduced: { fadeMs: 150, text: "Number fades. Flame still." } },
  { id: "count-tick", title: "Live count tick", fires: "A count changes while you look", duration: 180, easing: "enter", pop: false, component: "FriendsOutCard", haptic: null, reduced: { fadeMs: 150, text: "Fade." } },
  { id: "drop-reveal", title: "Tonight's drop reveal", fires: "You tap the wrapped card (5pm or later)", duration: 240, easing: "standard", pop: false, component: "DropCard", haptic: "medium", reduced: { fadeMs: 150, text: "Cross-fade." } },
  { id: "pull-refresh", title: "Pull to refresh", fires: "Pull down on Today, Activity, a plan", duration: 240, easing: "enter", pop: false, component: "app (ScrollView refresh)", haptic: "light", reduced: { fadeMs: 150, text: "List still; mark fades." } },
  { id: "skeleton", title: "Skeleton to content", fires: "A load passes 300 ms", duration: 180, easing: "enter", pop: false, component: "Skeleton", haptic: null, reduced: { fadeMs: 150, text: "No shimmer; fade in." } },
  { id: "tab-bounce", title: "Tab change", fires: "Tap a tab", duration: 120, easing: "standard", pop: false, component: "TabBar", haptic: "selection", reduced: { fadeMs: 150, text: "Colour change only." } },
  { id: "booking-pass", title: "Booking pass slides up", fires: "The venue confirms", duration: 240, easing: "enter", pop: false, component: "app (booked screen)", haptic: "success", reduced: { fadeMs: 150, text: "Fade." } },
  { id: "xp-fill", title: "XP ring fill", fires: "A Take posts or a night counts", duration: 240, easing: "standard", pop: false, component: "ProgressRing", haptic: "soft", reduced: { fadeMs: 150, text: "Jumps to the new value with a fade." } },
  { id: "new-pill", title: '"3 new from friends" pill', fires: "New friend activity while scrolled down", duration: 240, easing: "enter", pop: false, component: "NewFromFriendsPill", haptic: null, reduced: { fadeMs: 150, text: "Fade in place." } },
  { id: "rank-up", title: "Rank up on the crew board", fires: "You open the board after passing someone", duration: 240, easing: "enter", pop: false, component: "CrewBoard", haptic: "light", reduced: { fadeMs: 150, text: "Rows cross-fade." } },
];

export function motion(id: string): MotionSpec {
  const m = MOTIONS.find((x) => x.id === id);
  if (!m) throw new Error(`unknown motion ${id}`);
  return m;
}

/** What to play: the full motion, or the Reduce Motion fade. Money and booking never bounce. */
export function motionPlan(id: string, reduced: boolean): { duration: number; easing: Easing; fadeOnly: boolean } {
  const m = motion(id);
  return reduced ? { duration: m.reduced.fadeMs, easing: "standard", fadeOnly: true } : { duration: m.duration, easing: m.easing, fadeOnly: false };
}

/**
 * How a motion moves (rule 10), so both kits play the same shape:
 * a reaction goes 1 to 1.2 to 1, a vote 1 to 1.12 to 1, a Stamp lands 1.12 to 1 with a fade (on mount),
 * the streak flame grows 0.92 to 1, a number or count rolls (rises 6 px and fades, 180 ms), the rest rise 8 px.
 */
export type PopShape =
  | { kind: "pop"; peak: number }
  | { kind: "land"; from: number }
  | { kind: "grow"; from: number }
  | { kind: "roll" }
  | { kind: "rise" };

export function popShape(id: string): PopShape {
  switch (id) {
    case "reaction-burst": return { kind: "pop", peak: 1.2 };
    case "everyone-in":
    case "vote-swipe": return { kind: "pop", peak: 1.12 };
    case "stamp-earned": return { kind: "land", from: 1.12 };
    case "streak-grow": return { kind: "grow", from: 0.92 };
    case "count-tick": return { kind: "roll" };
    default: return { kind: "rise" };
  }
}

/** A Stamp is shown on the next app open, so it plays when it mounts. Everything else plays when its trigger changes. */
export const playsOnMount = (id: string): boolean => id === "stamp-earned";
