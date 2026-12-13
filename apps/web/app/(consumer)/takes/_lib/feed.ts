/**
 * Takes as a feed on the web (prototype v3, row 3.8: `takes`, `profile-takes`, `takes-empty`): the
 * card's words, reactions, the 30-day rule check, and the signed-in calls. No React here, so node
 * tests can use it.
 *
 * Routes (apps/api/src/modules/takes/contract.ts and seen/contract.ts; the test checks the paths):
 * - `GET /me/seen`: friends' Takes and nights out (the Friends tab shows the Takes).
 * - `GET /me/takes`: your own Takes, any state; only you see the hidden or removed ones.
 * - `GET /places/:placeId/takes?view=network`: Takes from people you follow, on one place.
 * - `GET /places/:placeId/ratings`: with a sign-in it carries the Friends row.
 * - `PUT` and `DELETE /takes/:takeId/reactions/:kind`: react, or take it back.
 *
 * What the server already enforces, and this page never works around: only live Takes the author's
 * privacy setting allows reach other people; one Take per place (or event) per 30 days (#28); no
 * reacting to your own Take; the friends-only reactions need a mutual follow.
 */
import type { IconName } from "@tonightly/ui-web";
import { CallError, UUID, photoHref, type Take } from "./takes";

export type TakesTab = "friends" | "yours";
export const TABS: { value: TakesTab; label: string }[] = [
  { value: "friends", label: "Friends" },
  { value: "yours", label: "Yours" },
];

/** The tab from the page's address (`?tab=yours`); Friends first (v3). */
export function tabFrom(v: string | null | undefined): TakesTab {
  return v === "yours" ? "yours" : "friends";
}

export const takesPaths = {
  getSeenFeed: { method: "GET", path: "/me/seen" },
  listMyTakes: { method: "GET", path: "/me/takes" },
  listPlaceTakes: { method: "GET", path: "/places/:placeId/takes" },
  getPlaceRatings: { method: "GET", path: "/places/:placeId/ratings" },
  reactToTake: { method: "PUT", path: "/takes/:takeId/reactions/:kind" },
  unreactToTake: { method: "DELETE", path: "/takes/:takeId/reactions/:kind" },
} as const;

// Reactions --------------------------------------------------------------------------------------

export type ReactionKind = "yummy" | "helpful" | "found_it" | "want_to_go" | "happy_you_went" | "love_your_writing";

/** The same words as the phone (apps/mobile/src/features/takes/TakeBlock.tsx). */
export const REACTIONS: { kind: ReactionKind; label: string; icon: IconName; mutual: boolean }[] = [
  { kind: "yummy", label: "Yummy", icon: "fork-knife", mutual: false },
  { kind: "helpful", label: "Helpful", icon: "thumbs-up", mutual: false },
  { kind: "found_it", label: "Thanks to you, I found this", icon: "magnifying-glass", mutual: false },
  { kind: "want_to_go", label: "I want to go", icon: "bookmark-simple", mutual: true },
  { kind: "happy_you_went", label: "Happy you went", icon: "heart", mutual: true },
  { kind: "love_your_writing", label: "Love your writing", icon: "pencil-simple-line", mutual: true },
];

export type ReactionChip = { kind: ReactionKind; label: string; icon: IconName; count: number; on: boolean; canTap: boolean };

/**
 * The chips on a card: the two everyday reactions, plus any already used. The web does not know who
 * follows whom back, so the friends-only ones show only once used, and only the reader's own can be
 * taken back. Nobody reacts to their own Take; signed out, chips only count.
 */
export function reactionChips(t: Pick<Take, "mine" | "reactions" | "status">, signedIn: boolean): ReactionChip[] {
  return REACTIONS.flatMap((r) => {
    const count = t.reactions.counts[r.kind] ?? 0;
    const on = t.reactions.mine.includes(r.kind);
    const everyday = r.kind === "yummy" || r.kind === "helpful";
    if (!everyday && count === 0 && !on) return [];
    const canTap = signedIn && !t.mine && t.status === "live" && (!r.mutual || on);
    return [{ kind: r.kind, label: r.label, icon: r.icon, count, on, canTap }];
  });
}

/** The Take with one reaction turned on or off, before the server answers (the answer then replaces it). */
export function withReaction<T extends Pick<Take, "reactions">>(t: T, kind: ReactionKind, on: boolean): T {
  const had = t.reactions.mine.includes(kind);
  if (had === on) return t;
  const n = Math.max(0, (t.reactions.counts[kind] ?? 0) + (on ? 1 : -1));
  return {
    ...t,
    reactions: { counts: { ...t.reactions.counts, [kind]: n }, mine: on ? [...t.reactions.mine, kind] : t.reactions.mine.filter((k) => k !== kind) },
  };
}

// The card ---------------------------------------------------------------------------------------

const MIN = 60_000;
const DAY = 24 * 60 * MIN;

/** "just now", "12 min ago", "3 hours ago", "yesterday", "4 days ago", else "12 Nov". */
export function ago(iso: string, now = Date.now()): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "";
  const d = Math.max(0, now - t);
  if (d < 2 * MIN) return "just now";
  if (d < 60 * MIN) return `${Math.floor(d / MIN)} min ago`;
  if (d < DAY) return `${Math.floor(d / (60 * MIN))} ${Math.floor(d / (60 * MIN)) === 1 ? "hour" : "hours"} ago`;
  if (d < 2 * DAY) return "yesterday";
  if (d < 7 * DAY) return `${Math.floor(d / DAY)} days ago`;
  return new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Africa/Nairobi" });
}

export type CardView = {
  who: string;
  /** The place or event, when the card is not on its own page. */
  where: { name: string; href: string } | null;
  when: string;
  stars: number;
  badge: string | null;
  text: string | null;
  /** The first dish someone tagged on a photo. */
  dish: string | null;
  /** "#live-music" style, as v3 draws vibe tags. */
  hashtags: string[];
  /** One photo, from this site's own photo route; none in low data or when the Take is not public. */
  photo: { src: string; alt: string } | null;
  /** Only the author sees a Take that is not live. */
  statusNote: string | null;
  href: string;
};

const BADGE: Record<Take["verification"]["level"], string | null> = { v0: null, v1: "Checked in", v2: "Booked with Plansy", v3: "Receipt checked" };

export function targetHref(t: Take["target"]): string {
  return t.kind === "place" ? `/places/${t.placeId}` : `/events/${t.eventId}`;
}

/** What one Take card shows. `where` is the place or event name (left out on its own page). */
export function cardView(t: Take, o: { where?: string | null; now?: number; lowData?: boolean } = {}): CardView {
  const who = t.mine ? "You" : t.formerUser || !t.author ? "Former user" : t.author.firstName ?? (t.author.handle ? `@${t.author.handle}` : "Someone");
  const dish = t.photos.find((p) => p.dishTag)?.dishTag ?? null;
  // Photos load from our own route, which serves public Takes only: so never for a hidden one.
  const p = !o.lowData && t.status === "live" ? t.photos.find((x) => typeof x.url === "string" && /^https?:\/\//.test(x.url)) : undefined;
  return {
    who,
    where: o.where ? { name: o.where, href: targetHref(t.target) } : null,
    when: [ago(t.createdAt, o.now), t.editedAt ? "edited" : ""].filter(Boolean).join(" · "),
    stars: t.overall,
    badge: t.verification.badge ?? BADGE[t.verification.level],
    text: t.text,
    dish,
    hashtags: [...t.tags, ...t.customTags].map((s) => `#${s.toLowerCase().replace(/\s+/g, "-")}`),
    photo: p ? { src: photoHref(t.id, p.id), alt: p.dishTag ? `Photo: ${p.dishTag}` : "Photo from the Take" } : null,
    statusNote: t.status === "removed" ? "Removed: only you see this" : t.status === "hidden_pending" ? "Hidden while we check it: only you see this" : null,
    href: `/takes/${t.id}`,
  };
}

// One Take per place per 30 days (#28) -------------------------------------------------------------

export const TAKE_WINDOW_DAYS = 30;

export type RecentTake = { take: Take; on: string; nextFrom: string };

/**
 * Your own Take on this place (or this event: an event at a venue counts on its own, #28) from the
 * last 30 days, so the composer can say so before you write. The server still decides (it also
 * counts Takes you deleted); this only saves a wasted Take.
 */
export function recentTakeOn(mine: Take[], target: { kind: "place" | "event"; id: string }, now = Date.now()): RecentTake | null {
  const hit = mine
    .filter((t) => (target.kind === "place" ? t.target.kind === "place" && t.target.placeId === target.id : t.target.kind === "event" && t.target.eventId === target.id))
    .filter((t) => now - Date.parse(t.createdAt) < TAKE_WINDOW_DAYS * DAY)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0];
  if (!hit) return null;
  const fmt = (ms: number) => new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Africa/Nairobi" });
  const at = Date.parse(hit.createdAt);
  return { take: hit, on: fmt(at), nextFrom: fmt(at + TAKE_WINDOW_DAYS * DAY) };
}

// Feed items -------------------------------------------------------------------------------------

export type FeedTake = { id: string; take: Take; where: string | null; why: string | null };

/** The Takes in a Seen page, with the place or event name for the card. Visits stay on Seen. */
export function friendsTakes(items: { kind: string; id: string; take?: Take; name?: string; why?: string | null }[]): FeedTake[] {
  return items.flatMap((i) => (i.kind === "take" && i.take ? [{ id: i.id, take: i.take, where: i.name ?? null, why: i.why ?? null }] : []));
}

/** The places and events a list of Takes is about, once each (for their names). */
export function uniqueTargets(takes: Take[]): Take["target"][] {
  const seen = new Map<string, Take["target"]>();
  for (const t of takes) seen.set(t.target.kind === "place" ? `p:${t.target.placeId}` : `e:${t.target.eventId}`, t.target);
  return [...seen.values()];
}

export const targetKey = (t: Take["target"]) => (t.kind === "place" ? `p:${t.placeId}` : `e:${t.eventId}`);

/** Friends' Takes on one place: the network list, without your own (you see yours in the list below). */
export function friendsOnPlace(takes: Take[]): Take[] {
  return takes.filter((t) => !t.mine && t.status === "live");
}

// Calls ------------------------------------------------------------------------------------------

type Fetch = typeof fetch;
export type FriendsRow = { rating: number; count: number } | null;

/** The signed-in calls the Takes pages make. `getToken` gives the current access token. */
export function takesCalls(base: string, getToken: () => Promise<string | null>, deviceId: string, f: Fetch = fetch) {
  const root = base.replace(/\/$/, "");
  async function call<R>(method: "GET" | "PUT" | "DELETE", path: string, signedIn = true): Promise<R> {
    const headers: Record<string, string> = { accept: "application/json", "x-device-id": deviceId };
    const token = await getToken();
    if (signedIn && !token) throw new CallError(401, "Sign in first.");
    if (token) headers.authorization = `Bearer ${token}`;
    let res: Response;
    try {
      res = await f(`${root}${path}`, { method, headers, cache: "no-store" });
    } catch {
      throw new CallError(0, "We can't reach Plansy right now.");
    }
    const json = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
    if (!res.ok) throw new CallError(res.status, json.error?.message ?? "That didn't work on our side. Try again in a moment.");
    return json as R;
  }
  const id = (v: string) => {
    if (!UUID.test(v)) throw new CallError(400, "That link is not complete.");
    return v;
  };
  return {
    seen: (page = 0) => call<{ items: { kind: string; id: string; take?: Take; name?: string; why?: string | null }[]; coldStart: boolean; nextPage: number | null }>("GET", `/me/seen${page > 0 ? `?page=${page}` : ""}`),
    mine: (before?: string) => call<{ takes: Take[]; nextBefore: string | null }>("GET", `/me/takes?limit=50${before ? `&before=${id(before)}` : ""}`),
    /** One Take, read with your sign-in (so your own reactions show). */
    take: (takeId: string) => call<{ take: Take }>("GET", `/takes/${id(takeId)}`),
    /** Everyone's Takes on a place, read with your sign-in (your own reactions and Takes marked). */
    placeTakes: (placeId: string) => call<{ takes: Take[] }>("GET", `/places/${id(placeId)}/takes?limit=10`),
    friendsOn: (placeId: string) => call<{ takes: Take[] }>("GET", `/places/${id(placeId)}/takes?view=network&limit=10`),
    friendsRow: async (placeId: string): Promise<FriendsRow> => {
      const r = await call<{ friends?: { rating?: unknown; count?: unknown } | null }>("GET", `/places/${id(placeId)}/ratings`);
      const fr = r.friends;
      return fr && typeof fr.rating === "number" && typeof fr.count === "number" ? { rating: fr.rating, count: fr.count } : null;
    },
    /** A place's or event's name for a card (public; null when it is gone or hidden). */
    targetName: async (t: Take["target"]): Promise<string | null> => {
      try {
        const r = await call<{ place?: { name?: string }; event?: { title?: string } }>("GET", t.kind === "place" ? `/places/${id(t.placeId)}` : `/events/${id(t.eventId)}`, false);
        return (t.kind === "place" ? r.place?.name : r.event?.title) ?? null;
      } catch {
        return null;
      }
    },
    react: async (takeId: string, kind: ReactionKind, on: boolean) =>
      call<{ counts: Record<string, number>; mine: string[] }>(on ? "PUT" : "DELETE", `/takes/${id(takeId)}/reactions/${kind}`),
  };
}

// Page states ------------------------------------------------------------------------------------

export type ListState =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "empty"; title: string; body: string; action: { label: string; href: string } }
  | { kind: "list"; items: FeedTake[]; more: boolean };

/** What the Takes page shows for a tab (v3 `takes`, `profile-takes`, `takes-empty`). */
export function listState(tab: TakesTab, items: FeedTake[] | null, error: string | null, o: { more?: boolean; coldStart?: boolean } = {}): ListState {
  if (!items) return error ? { kind: "error", message: error } : { kind: "loading" };
  if (items.length) return { kind: "list", items, more: !!o.more };
  if (tab === "yours") {
    return { kind: "empty", title: "You haven't written a Take yet", body: "After a night out, a Take takes 20 seconds and helps your crew pick next time.", action: { label: "Find a place", href: "/search" } };
  }
  if (o.coldStart) {
    return { kind: "empty", title: "Takes start with your people", body: "Follow friends from your crews, or send them your invite link. Plansy never reads your contacts.", action: { label: "Find friends", href: "/seen/find" } };
  }
  return { kind: "empty", title: "No Takes from friends yet", body: "After a night out, a Take takes 20 seconds and helps your crew pick next time.", action: { label: "Find a place", href: "/search" } };
}
