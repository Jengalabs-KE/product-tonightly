/** Screen 18: Takes on a place or event, network or public view, with verification badges. */
import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { messageFor } from "@/src/shell/api";
import { useSession } from "@/src/shell/Shell";
import { Button, Notice, Segmented, Surface, TakeCard, Text, radius, space, useTheme } from "@/src/shell/ui";
import { isMissingRoute } from "../explore/hub/call";
import type { PlaceRatings, Take, TakeList } from "../explore/hub/routes";
import { agoText } from "../explore/hub/time";
import { useAsync, useHubSource } from "../explore/hub/useHub";
import { brandWords, ratingText } from "../explore/hub/words";

const LEVEL: Record<string, string> = { v1: "Visited", v2: "Booked through Plansy", v3: "Receipt checked" };

export function takeContext(t: Take, now: Date): string {
  const when = agoText(t.createdAt, now, "").trim();
  const level = LEVEL[t.verification.level];
  return [when, level, t.editedAt ? "edited" : null].filter(Boolean).join(" · ");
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

export function ReviewsTab({ target, ratings, where = "this place" }: { target: { placeId: string } | { eventId: string }; ratings?: PlaceRatings | null; where?: string }) {
  const src = useHubSource();
  const session = useSession();
  const router = useRouter();
  const [view, setView] = useState<"all" | "network">("all");
  const [busy, setBusy] = useState(false);
  const signedIn = session.status === "signedIn";
  const key = `${"placeId" in target ? target.placeId : target.eventId}:${view}:${signedIn}`;
  const list = useAsync(key, async (): Promise<TakeList | null> => {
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
  // Older pages, for this list only.
  const [older, setOlder] = useState<{ key: string; takes: Take[]; next: string | null }>({ key: "", takes: [], next: null });
  // The cursor comes only from this list's own answer, never from a list still on screen from before.
  const ready = list.status === "ready";
  const page = older.key === key ? older : { key, takes: [] as Take[], next: ready ? list.data?.nextBefore ?? null : null };
  const [moreError, setMoreError] = useState<string | null>(null);
  const more = page.takes;
  const next = page.next;
  const loadMore = async () => {
    if (!next || busy || !ready) return;
    setBusy(true);
    setMoreError(null);
    try {
      const r = "placeId" in target
        ? await src.hub("listPlaceTakes", { params: { placeId: target.placeId }, query: { view, limit: 20, before: next } })
        : await src.hub("listEventTakes", { params: { eventId: target.eventId }, query: { view, limit: 20, before: next } });
      setOlder({ key, takes: [...page.takes, ...r.takes], next: r.nextBefore });
    } catch (e) {
      setMoreError(brandWords(messageFor(e)));
    } finally {
      setBusy(false);
    }
  };
  const now = new Date();
  const takes = ready ? [...(list.data?.takes ?? []), ...more] : [];
  return (
    <View style={{ gap: space[3] }} testID="reviews-tab">
      {ratings && ratings.tonightly.count > 0 ? <RatingSpread r={ratings} /> : null}
      <Segmented label="Whose Takes" value={view} onChange={setView} options={[{ value: "all", label: "Everyone" }, { value: "network", label: "People I follow" }]} />
      {view === "network" && !signedIn ? (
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
        <Text variant="body" color="text-muted">Loading Takes…</Text>
      ) : list.data === null ? (
        <Notice tone="plain" icon="info">Takes aren't switched on in this version yet.</Notice>
      ) : takes.length === 0 ? (
        <Text variant="body" color="text-2">{view === "network" ? "Nobody you follow has a Take here yet." : "No Takes yet. Be the first after you go."}</Text>
      ) : (
        <>
          {takes.map((t) => (
            <View key={t.id} style={{ gap: space[2] }}>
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
              {t.reply ? (
                <View style={{ marginLeft: space[4] }}>
                  <Surface flat raised style={{ padding: space[3], gap: space[1] }}>
                    <Text variant="footnote" weight={600}>The venue replied</Text>
                    <Text variant="body">{t.reply.body}</Text>
                  </Surface>
                </View>
              ) : null}
            </View>
          ))}
          {moreError ? <Notice tone="error" icon="warning-circle">{moreError}</Notice> : null}
          {next ? <Button kind="tinted" loading={busy} onPress={() => void loadMore()}>More Takes</Button> : null}
        </>
      )}
    </View>
  );
}
