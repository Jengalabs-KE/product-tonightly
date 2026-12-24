/**
 * Huddle helpers: the three votes the app shows (founder decision 17: In, Maybe, Pass; "love" is
 * stored for later and shown as In), the swipe queue and the card lines.
 */
import { TABLE_STATUS_TEXT, ageLabel, cardChecked, cardPrice, eventStatusWord } from "@tonightly/contracts";
import { formatClock, type ArtKind, type IconName } from "@tonightly/ui-native";
import { pitchedThingPrice } from "../../thing/words";
import { money } from "./rules";
import { DEFAULT_TZ, dayOf, dayText, minutesOf } from "./time";
import type { MyVote, Pitch, VoteValue } from "./types";

export type AppVote = "in" | "maybe" | "pass";

/** A stored "love" (from an older client or WhatsApp) shows as In. */
export function shownVote(v: VoteValue | null | undefined): AppVote | null {
  if (!v) return null;
  return v === "love" ? "in" : v;
}

export function voteMap(votes: readonly MyVote[]): Map<string, AppVote> {
  const m = new Map<string, AppVote>();
  for (const v of votes) {
    const s = shownVote(v.value);
    if (s) m.set(v.pitchId, s);
  }
  return m;
}

/** Pitches still in the pool, Tilly's last within equals; flagged ones (cannot win) at the bottom. */
export function activePitches(pitches: readonly Pitch[]): Pitch[] {
  return pitches
    .filter((p) => p.status === "active")
    .slice()
    .sort((a, b) => (a.flags.length ? 1 : 0) - (b.flags.length ? 1 : 0) || Date.parse(a.createdAt) - Date.parse(b.createdAt));
}

/**
 * The pitches a vote is offered on. One whose place, event or thing to do has gone comes with no
 * target: it stays in the list, and the API refuses votes on it.
 */
export function votablePitches(pitches: readonly Pitch[]): Pitch[] {
  return activePitches(pitches).filter((p) => p.target);
}

/** The swipe stack: pitches I have not voted on yet, oldest first; new pitches join at the end. */
export function swipeQueue(pitches: readonly Pitch[], mine: ReadonlyMap<string, AppVote>): Pitch[] {
  return votablePitches(pitches).filter((p) => !mine.has(p.id));
}

const CATEGORY_ART: Record<string, ArtKind> = {
  food: "dinner",
  restaurant: "dinner",
  drinks: "rooftop",
  bar: "rooftop",
  nightlife: "music",
  culture: "comedy",
  events: "music",
  family: "pool",
  hospitality: "brunch",
  wellness: "pool",
  business: "expo",
  getaways: "pool",
  cafe: "cafe",
};

/** The brand illustration stands in for photos (DESIGN-NOTES: photo treatment still to come). */
export function artFor(category: string | undefined, id: string): { kind: ArtKind; variant: number } {
  const kind = CATEGORY_ART[(category ?? "").toLowerCase()] ?? "dinner";
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return { kind, variant: h % 3 };
}

export function categoryLabel(c: string | undefined): string {
  if (!c) return "Place";
  const s = c.replace(/_/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** "Food · KSh 2,200 a head"; an event starts with its day and time ("Fri 4 Dec, 8pm"), unless the screen already says it. */
export function pitchMeta(p: Pitch, noTime = false): string {
  const t = p.target;
  if (!t) return "No longer listed";
  // Only a thing to do sends the top of its price.
  const words = t.priceMaxMinor !== undefined
    ? pitchedThingPrice(t.pricePerHeadMinor, t.priceMaxMinor, t.currency)
    : cardPrice(t.pricePerHeadMinor, money(t.pricePerHeadMinor, t.currency), !!t.startsAt) ?? (t.priceBand ? "$".repeat(t.priceBand) : null);
  return [t.startsAt && !noTime ? eventWhen(t.startsAt) : null, categoryLabel(t.category), words, ageLabel(t.ageLimit), cardChecked(t.checkedAt, new Date())].filter(Boolean).join(" · ");
}

/** An event's own start, in the city's time. */
function eventWhen(startsAt: string): string {
  const day = dayOf(new Date(startsAt), DEFAULT_TZ);
  return `${dayText(day)}, ${formatClock(minutesOf(startsAt, day, DEFAULT_TZ))}`;
}

/** Lines on a swipe card: an event that is off first, why it is here, and any hard-limit flag (in words that name nobody). */
export function pitchReasons(p: Pitch): Array<{ icon: IconName; text: string; tone: "success" | "primary" | "warning" }> {
  const out: Array<{ icon: IconName; text: string; tone: "success" | "primary" | "warning" }> = [];
  const changed = eventStatusWord(p.target?.eventStatus);
  if (changed) out.push({ icon: "warning", text: changed, tone: "warning" });
  if (p.reason) out.push({ icon: "sparkle", text: p.reason, tone: "primary" });
  for (const f of p.flags) if (f !== changed) out.push({ icon: "warning", text: f, tone: "warning" });
  if (p.target?.label === "unconfirmed") out.push({ icon: "warning", text: "Details not confirmed yet", tone: "warning" });
  if (p.note) out.push({ icon: "check-circle", text: p.note, tone: "success" });
  if (!out.length) out.push({ icon: "check-circle", text: "Pitched by your crew", tone: "success" });
  if (p.tableStatus) out.push({ icon: "clock", text: TABLE_STATUS_TEXT[p.tableStatus], tone: "primary" });
  return out;
}
