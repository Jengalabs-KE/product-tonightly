/** Screen 18: Takes on a place or event, network or public view, with verification badges. */
import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState, type ReactElement } from "react";
import { View } from "react-native";
import { messageFor } from "@/src/shell/api";
import { useSession } from "@/src/shell/Shell";
import { Button, Chip, ChipRow, ListRowSkeleton, Notice, Segmented, Surface, TakeCard, Text, radius, space, useTheme } from "@/src/ui";
import { isMissingRoute } from "../explore/hub/call";
import type { PlaceRatings, PopularDishes, Take, TakeList } from "../explore/hub/routes";
import { useB17 } from "../me/data/client";
import { onRemoved, timesRemoved } from "../me/data/memory";
import { agoText } from "../explore/hub/time";
import { useAsync, useHubSource, useWho } from "../explore/hub/useHub";
import { brandWords, ratingText } from "../explore/hub/words";

const LEVEL: Record<string, string> = { v1: "Visited", v2: "Booked through Plansy", v3: "Receipt checked" };

export function takeContext(t: Take, now: Date): string {
  const when = agoText(t.createdAt, now, "").trim();
  const level = LEVEL[t.verification.level];
  return [when, level, t.editedAt ? "edited" : null].filter(Boolean).join(" · ");
}

// The outside rating (plan/19 row 2.7). Both fields are optional: an older API leaves them out.
type Outside = NonNullable<PlaceRatings["outside"]>;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Links out are https only. */
export function httpsOnly(href: string | null | undefined): string | null {
  if (!href) return null;
  try {
    const u = new URL(href);
    return u.protocol === "https:" ? href : null;
  } catch {
    return null;
  }
}

/** "12 Nov" from "2026-11-12"; empty when it cannot be read. */
export function dayMonth(iso: string | null | undefined): string {
  const m = iso ? /^(\d{4})-(\d{2})-(\d{2})/.exec(iso) : null;
  const month = m ? MONTHS[Number(m[2]) - 1] : undefined;
  const day = m ? Number(m[3]) : 0;
  return month && day >= 1 && day <= 31 ? `${day} ${month}` : "";
}

/** The outside row, or null when the answer has none (switches off, or an older API). */
export function outsideOf(r: PlaceRatings | null | undefined): Outside | null {
  const o = r?.outside;
  return o && o.label.trim() && Number.isFinite(o.rating) ? o : null;
}

/** The outside tile: its own source label and number, never mixed with ours. */
export function outsideTile(o: Outside): { source: string; value: string; sub: string; detail: string } {
  const sub = o.count === null ? "" : `${o.count.toLocaleString("en-GB")} rating${o.count === 1 ? "" : "s"}`;
  const checked = dayMonth(o.checkedOn);
  const detail = [o.via ? `via ${o.via}` : "", checked ? `checked ${checked}` : ""].filter(Boolean).join(", ");
  return { source: o.label, value: ratingText(o.rating), sub, detail };
}

/** The link under the tiles: the outside row's own page, else "Read reviews on Google Maps". */
export function ratingsLinkOf(r: PlaceRatings | null | undefined): { text: string; url: string } | null {
  const o = outsideOf(r);
  if (o) {
    const url = httpsOnly(o.moreUrl);
    return url ? { text: `See on ${o.label}`, url } : null;
  }
  const l = r?.reviewsLink;
  const url = l ? httpsOnly(l.url) : null;
  return l && url ? { text: l.text, url } : null;
}

/** Short outside excerpts, each credited with the fixed line; never a reviewer's name. */
export function OutsideExcerpts({ outside }: { outside: Outside }) {
  const t = outsideTile(outside);
  const list = outside.excerpts.slice(0, 5);
  if (!list.length) return null;
  return (
    <Surface flat style={{ padding: space[4], gap: space[3] }} testID="outside-excerpts">
      <Text variant="headline" heading>{`From ${outside.label}`}</Text>
      {t.detail ? <Text variant="footnote" color="text-muted">{`${t.detail}. Not part of the Plansy rating.`}</Text> : null}
      {list.map((e, i) => (
        <View key={i} style={{ gap: space[1] }}>
          <Text variant="footnote" color="text-muted">{[e.author, e.rating !== null ? `${e.rating} ★` : "", dayMonth(e.date)].filter(Boolean).join(" · ")}</Text>
          <Text variant="body">{e.text}</Text>
        </View>
      ))}
    </Surface>
  );
}

/** T31: the three quick reactions anyone signed in may give; the friends-only ones live on the Take's own page. */
export const QUICK_REACTIONS = [
  { kind: "yummy", label: "Yummy", icon: "fork-knife" },
  { kind: "helpful", label: "Helpful", icon: "thumbs-up" },
  { kind: "found_it", label: "Found it", icon: "magnifying-glass" },
] as const;

/** "22 Takes" */
export const takesCount = (n: number) => `${n} ${n === 1 ? "Take" : "Takes"}`;

/** "Had: Mbuzi choma · Dawa", or null for a Take with no dish. */
export const dishLine = (t: Pick<Take, "dishes">) => (t.dishes?.length ? `Had: ${t.dishes.join(" · ")}` : null);

/** T31 "Popular here": dishes and drinks people tagged in Takes, most first. Nothing when there are none. */
export function PopularHere({ dishes }: { dishes: PopularDishes["dishes"] }) {
  if (!dishes.length) return null;
  return (
    <Surface flat style={{ padding: space[4], gap: space[2] }} testID="popular-here">
      <Text variant="headline" heading>Popular here</Text>
      <Text variant="footnote" color="text-muted">Dishes and drinks tagged in Takes</Text>
      {dishes.slice(0, 10).map((d) => (
        <View key={d.name} style={{ flexDirection: "row", justifyContent: "space-between", gap: space[2] }} accessible aria-label={`${d.name}, ${takesCount(d.takes)}`}>
          <Text variant="body" style={{ flex: 1 }}>{d.name}</Text>
          <Text variant="footnote" color="text-muted">{takesCount(d.takes)}</Text>
        </View>
      ))}
    </Surface>
  );
}

const authorName = (t: Take) => (t.formerUser || !t.author ? "Former member" : t.author.firstName ?? (t.author.handle ? `@${t.author.handle}` : "A member"));

/** The spread behind the Plansy rating, shown under the tiles (count and spread on tap: B30). */
export function RatingSpread({ r }: { r: PlaceRatings }) {
  const c = useTheme().colors;
  const t = r.tonightly;
  const total = Math.max(1, t.count);
  return (
    <Surface flat style={{ padding: space[4], gap: space[2] }}>
      <Text variant="headline" heading>{brandWords(t.label)}</Text>
      {[5, 4, 3, 2, 1].map((n) => {
        const k = String(n) as "1" | "2" | "3" | "4" | "5";
        const v = t.spread[k] ?? 0;
        return (
          <View key={n} style={{ flexDirection: "row", alignItems: "center", gap: space[2] }} accessible aria-label={`${n} stars: ${v}`}>
            <Text variant="footnote" style={{ width: space[4] }}>{String(n)}</Text>
            <View style={{ flex: 1, height: space[2], borderRadius: radius.pill, backgroundColor: c.fill }}>
              <View style={{ width: `${Math.round((v / total) * 100)}%`, height: space[2], borderRadius: radius.pill, backgroundColor: c.text }} />
            </View>
            <Text variant="footnote" color="text-muted" style={{ width: space[6], textAlign: "right" }}>{String(v)}</Text>
          </View>
        );
      })}
      {t.criteria.length ? <Text variant="footnote" color="text-muted">{t.criteria.map((x) => `${x.label} ${ratingText(x.average)}`).join(" · ")}</Text> : null}
      <Text variant="footnote" color="text-muted">{`${Math.round(t.verifiedShare * 100)}% backed by a visit, booking or receipt.`}</Text>
      {r.removedForRules ? <Text variant="footnote" color="text-muted">{`We removed ${r.removedForRules} review${r.removedForRules === 1 ? "" : "s"} for breaking our rules in the last 90 days.`}</Text> : null}
      <Text variant="footnote" color="text-muted">{brandWords(r.howRatingsWork)}</Text>
    </Surface>
  );
}

export type TakesTab = {
  /** What sits above the Takes: the spread, popular dishes, whose Takes, and any state (loading, none, sign in). */
  head: ReactElement;
  /** The Takes to draw, as rows of the page's list. */
  rows: Take[];
  renderRow: (t: Take) => ReactElement;
  /** What changes a row without changing its Take. Give it to the list as `extraData`. */
  rowState: unknown;
  /** What sits under the Takes: errors, "More Takes" and outside excerpts. */
  foot: ReactElement;
};

/**
 * The Takes tab of a place or event page, as parts of that page's list, so a long run of Takes recycles its rows
 * (the kit list may never sit inside a scroll view). `on`: the tab is showing; nothing is asked for until it is.
 * What the person picked here is kept when they look at another tab and come back.
 */
export function useTakesTab({ target, ratings, where = "this place", on, onWrite }: { target: { placeId: string } | { eventId: string }; ratings?: PlaceRatings | null; where?: string; on: boolean; /** Shows "Write a Take" at the top of the tab, its one place on the page. */ onWrite?: () => void }): TakesTab {
  const src = useHubSource();
  const b17 = useB17();
  const session = useSession();
  const router = useRouter();
  const [view, setView] = useState<"all" | "network">("all");
  const [busy, setBusy] = useState(false);
  const signedIn = session.status === "signedIn";
  const who = useWho();
  const key = `${"placeId" in target ? target.placeId : target.eventId}:${view}:${who}`;
  const keyNow = useRef(key);
  useEffect(() => {
    keyNow.current = key;
  }, [key]);
  const list = useAsync(on ? key : null, async (): Promise<TakeList | null> => {
    try {
      const r = "placeId" in target
        ? await src.hub("listPlaceTakes", { params: { placeId: target.placeId }, query: { view, limit: 20 } })
        : await src.hub("listEventTakes", { params: { eventId: target.eventId }, query: { view, limit: 20 } });
      return r;
    } catch (e) {
      if (isMissingRoute(e)) return null;
      throw e;
    }
  });
  const placeId = "placeId" in target ? target.placeId : null;
  const dishes = useAsync(on && placeId ? `dishes:${placeId}` : null, async (): Promise<PopularDishes["dishes"]> => {
    try {
      return (await src.hub("getPopularDishes", { params: { placeId: placeId! } })).dishes;
    } catch {
      // A strip that can't load just doesn't show; the Takes below still do.
      return [];
    }
  });
  // Reactions this person gave on this screen, by Take, from the server's answer.
  const [given, setGiven] = useState<{ who: string; by: Record<string, Take["reactions"]> }>({ who, by: {} });
  if (given.who !== who) setGiven({ who, by: {} });
  const reacted = given.by;
  const [reactError, setReactError] = useState<string | null>(null);
  const react = async (t: Take, kind: (typeof QUICK_REACTIONS)[number]["kind"]) => {
    if (!signedIn) return router.push("/welcome");
    const on = !(reacted[t.id] ?? t.reactions).mine.includes(kind);
    setReactError(null);
    try {
      const summary = await b17.call(on ? "reactToTake" : "unreactToTake", { params: { takeId: t.id, kind } });
      setGiven((g) => (g.who === who ? { who, by: { ...g.by, [t.id]: summary } } : g));
    } catch (e) {
      setReactError(brandWords(messageFor(e)));
    }
  };
  // A row is drawn again only when its Take or a reaction changes, so it calls the newest `react` through here.
  const reactRef = useRef(react);
  useEffect(() => {
    reactRef.current = react;
  });
  // Older pages, for this list only.
  const [older, setOlder] = useState<{ key: string; takes: Take[]; next: string | null }>({ key: "", takes: [], next: null });
  // The cursor comes only from this list's own answer, never from a list still on screen from before.
  const ready = list.status === "ready";
  const page = older.key === key ? older : { key, takes: [] as Take[], next: ready ? list.data?.nextBefore ?? null : null };
  const [moreError, setMoreError] = useState<string | null>(null);
  // A block or a deleted Take: what is on screen may hold it, so the list is read again from its first page.
  const { reload } = list;
  useEffect(() => onRemoved(() => {
    setOlder({ key: "", takes: [], next: null });
    reload();
  }), [reload]);
  const more = page.takes;
  const next = page.next;
  const loadMore = async () => {
    if (!next || busy || !ready) return;
    setBusy(true);
    setMoreError(null);
    try {
      const removed = timesRemoved();
      const r = "placeId" in target
        ? await src.hub("listPlaceTakes", { params: { placeId: target.placeId }, query: { view, limit: 20, before: next } })
        : await src.hub("listEventTakes", { params: { eventId: target.eventId }, query: { view, limit: 20, before: next } });
      // The person or the list changed meanwhile: this page belongs to the other one.
      if (keyNow.current !== key || timesRemoved() !== removed) return;
      setOlder({ key, takes: [...page.takes, ...r.takes], next: r.nextBefore });
    } catch (e) {
      setMoreError(brandWords(messageFor(e)));
    } finally {
      setBusy(false);
    }
  };
  // Coming back to the tab reads the first page again: a Take can then be on it and on an older page. Show it once.
  const first = ready ? list.data?.takes ?? [] : [];
  const rows = ready ? [...first, ...more.filter((m) => !first.some((t) => t.id === m.id))] : [];

  const renderRow = useCallback((t: Take) => {
    const now = new Date();
    return (
      <View style={{ gap: space[2] }}>
        {/* The kit's Take card sits in the page gutter itself, so it steps out of this block's padding. */}
        <View style={{ marginHorizontal: -space.gutter }}>
          <TakeCard
            author={{ name: authorName(t) }}
            place={where}
            when={takeContext(t, now)}
            kind={t.verification.level !== "v0" ? "Verified visit" : undefined}
            rating={t.overall ?? undefined}
            criteria={Object.keys(t.criteria).length ? Object.entries(t.criteria).slice(0, 2).map(([k, v]) => `${k[0]!.toUpperCase()}${k.slice(1)} ${v}`).join(" · ") : undefined}
            text={t.text ?? (t.tags.length ? t.tags.map((x) => x.replace(/-/g, " ")).join(", ") : "Rated without words.")}
          />
        </View>
        {dishLine(t) ? <Text variant="footnote" color="text-2">{dishLine(t)!}</Text> : null}
        {!t.mine ? (
          <ChipRow label="React to this Take">
            {QUICK_REACTIONS.map((r) => {
              const sum = reacted[t.id] ?? t.reactions;
              const n = sum.counts[r.kind] ?? 0;
              return (
                <Chip key={r.kind} icon={r.icon} selected={sum.mine.includes(r.kind)} onPress={() => void reactRef.current(t, r.kind)}>
                  {n ? `${r.label} · ${n}` : r.label}
                </Chip>
              );
            })}
          </ChipRow>
        ) : null}
        {t.reply ? (
          <View style={{ marginLeft: space[4] }}>
            <Surface flat raised style={{ padding: space[3], gap: space[1] }}>
              <Text variant="footnote" weight={600}>The venue replied</Text>
              <Text variant="body">{t.reply.body}</Text>
            </Surface>
          </View>
        ) : null}
      </View>
    );
  }, [reacted, where]);

  const signInFirst = view === "network" && !signedIn;
  const head = (
    <View style={{ gap: space[3] }} testID="reviews-tab">
      {onWrite ? <Button kind="tinted" size="sm" icon="pencil-simple-line" onPress={onWrite} testID="write-take">Write a Take</Button> : null}
      {ratings && ratings.tonightly.count > 0 ? <RatingSpread r={ratings} /> : null}
      {dishes.status === "ready" ? <PopularHere dishes={dishes.data} /> : null}
      <Segmented label="Whose Takes" value={view} onChange={setView} options={[{ value: "all", label: "Everyone" }, { value: "network", label: "People I follow" }]} />
      {signInFirst ? (
        <View style={{ gap: space[2] }}>
          <Text variant="body" color="text-2">Sign in to see Takes from people you follow.</Text>
          <Button kind="tinted" onPress={() => router.push("/welcome")}>Sign in</Button>
        </View>
      ) : list.status === "error" ? (
        <View style={{ gap: space[2] }}>
          <Notice tone="error" icon="warning-circle">{brandWords(messageFor(list.error))}</Notice>
          <Button kind="tinted" size="sm" onPress={list.reload}>Try again</Button>
        </View>
      ) : list.status === "loading" ? (
        <View style={{ marginHorizontal: -space.gutter }}><ListRowSkeleton label="Loading Takes" rows={3} lead={36} round /></View>
      ) : list.data === null ? (
        <Notice tone="plain" icon="info">Takes aren't switched on in this version yet.</Notice>
      ) : rows.length === 0 ? (
        <Text variant="body" color="text-2">{view === "network" ? "Nobody you follow has a Take here yet." : "No Takes yet. Be the first after you go."}</Text>
      ) : null}
    </View>
  );
  const shown = signInFirst ? [] : rows;
  const outside = outsideOf(ratings);
  const foot = (
    <View style={{ gap: space[3] }}>
      {shown.length ? (
        <>
          {reactError ? <Notice tone="error" icon="warning-circle">{reactError}</Notice> : null}
          {moreError ? <Notice tone="error" icon="warning-circle">{moreError}</Notice> : null}
          {next ? <Button kind="tinted" loading={busy} onPress={() => void loadMore()}>More Takes</Button> : null}
        </>
      ) : null}
      {outside ? <OutsideExcerpts outside={outside} /> : null}
    </View>
  );
  return { head, rows: shown, renderRow, rowState: reacted, foot };
}
