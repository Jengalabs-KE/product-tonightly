/**
 * Takes (pb7, prototype v3 `takes` and `takes-empty`): Friends first, then Near you, then Yours. Vibe chips filter the
 * feed in place (the prototype sends them to Explore; filtering here keeps the person in Takes). Each Take is the
 * kit card the rest of the app uses (TakeBlock), with its reactions. Only our own members' Takes show here: never a
 * scraped reviewer's name or photo (decision 46). Near you needs a feed of Takes by area, which the API does not
 * have yet, so it says it opens soon rather than showing made-up Takes.
 */
import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { ArtEmptyState, NavBar } from "@/src/ui";
import { sayError as messageFor } from "@/src/features/me/data/say";
import { Screen } from "@/src/shell/Screen";
import { useAnalytics, useSession } from "@/src/shell/Shell";
import { Chip, IconButton, Notice, SegmentedControl, space } from "../me/kit";
import { useB17 } from "../me/data/client";
import { useLoad } from "../me/data/load";
import { useTargetNames, targetOf } from "../me/data/names";
import { useFollows } from "../me/data/social";
import type { ReactionKind, Take } from "../me/data/types";
import { nav } from "../me/nav";
import { artFor, LoadError, Loading, OpensSoon } from "../me/ui";
import { TakeBlock } from "./TakeBlock";

/** Undo after posting stays open this long (v3 `take-posted`). */
export const UNDO_MS = 10_000;
export const undoOpen = (postedAt: number, now: number): boolean => now - postedAt < UNDO_MS;

/** The vibes on the Takes in view, each once, in the order first seen. */
export function vibesIn(takes: readonly Pick<Take, "tags">[]): string[] {
  const out: string[] = [];
  for (const t of takes) for (const v of t.tags) if (!out.includes(v)) out.push(v);
  return out;
}

const label = (slug: string) => {
  const t = slug.replace(/[-_]+/g, " ").trim();
  return t ? t[0]!.toUpperCase() + t.slice(1) : slug;
};

type Seg = "friends" | "near" | "yours";
const SEGS: Array<{ value: Seg; label: string }> = [
  { value: "friends", label: "Friends" },
  { value: "near", label: "Near you" },
  { value: "yours", label: "Yours" },
];

export function TakesFeed() {
  const router = useRouter();
  const b17 = useB17();
  const analytics = useAnalytics();
  const follows = useFollows();
  const signedIn = useSession().status === "signedIn";
  const [seg, setSeg] = useState<Seg>("friends");
  const [vibe, setVibe] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const friends = useLoad(() => b17.call("getSeenFeed", { query: { page: 0 } }), "seen", signedIn && seg === "friends", { onFocus: true });
  const mine = useLoad(() => b17.call("listMyTakes", { query: { limit: 30 } }), "my-takes", signedIn && seg === "yours", { onFocus: true });

  const friendItems = (friends.data?.items ?? []).flatMap((i) => (i.kind === "take" ? [{ take: i.take, where: i.name as string | undefined, category: i.category }] : []));
  const myTakes = mine.data?.takes ?? [];
  const names = useTargetNames(seg === "yours" ? myTakes.map(targetOf) : []);
  const rows = seg === "friends" ? friendItems : seg === "yours" ? myTakes.map((t) => ({ take: t, where: names.get(`${targetOf(t).kind}:${targetOf(t).id}`)?.name, category: null as string | null })) : [];
  const vibes = vibesIn(rows.map((r) => r.take));
  const shown = vibe ? rows.filter((r) => r.take.tags.includes(vibe)) : rows;
  const list = seg === "friends" ? friends : mine;

  const react = async (take: Take, kind: ReactionKind, on: boolean) => {
    try {
      const summary = await b17.call(on ? "reactToTake" : "unreactToTake", { params: { takeId: take.id, kind } });
      const swap = (t: Take) => (t.id === take.id ? { ...t, reactions: summary } : t);
      friends.setData((d) => (d ? { ...d, items: d.items.map((i) => (i.kind === "take" ? { ...i, take: swap(i.take) } : i)) } : d));
      if (on) analytics.track("reaction", { kind });
    } catch (e) {
      setError(messageFor(e));
    }
  };
  const leave = () => router.push("/explore");

  return (
    <Screen testID="takes" padded={false}>
      <NavBar title="Takes" onBack={() => (router.canGoBack() ? router.back() : router.replace("/me"))}
        right={<IconButton icon="plus" label="Leave a Take" onPress={leave} />} />
      <View style={{ paddingHorizontal: space.gutter, gap: space[3], marginTop: space[2] }}>
        <SegmentedControl label="Whose Takes" value={seg} options={SEGS} onChange={(v) => { setSeg(v as Seg); setVibe(null); }} />
        {vibes.length ? (
          <View role="group" aria-label="Vibes" style={{ flexDirection: "row", flexWrap: "wrap", columnGap: space[2] }}>
            {vibes.map((v) => <Chip key={v} size="sm" selected={vibe === v} onPress={() => setVibe(vibe === v ? null : v)}>{label(v)}</Chip>)}
          </View>
        ) : null}
        {seg === "near" ? <OpensSoon plural what="Takes near you" still="Friends' Takes and your own are here now." /> :
          list.loading ? <Loading /> : list.notServed ? <OpensSoon plural what="Takes" /> : list.error ? <LoadError message={list.error} onRetry={() => void list.reload()} /> :
          rows.length === 0 ? (
            <ArtEmptyState art="empty-takes" title={seg === "yours" ? "No Takes yet" : "No Takes from friends yet"}
              body="After a night out, a Take takes 20 seconds and helps your crew pick next time." action="Leave a Take" onAction={leave} />
          ) : (
            <View style={{ gap: space[4] }}>
              {shown.map((r) => (
                <TakeBlock key={r.take.id} take={r.take} where={r.where} art={artFor(r.category)} testID={`takes-card-${r.take.id}`}
                  mutual={follows.isMutual(r.take.author?.id)}
                  onOpen={() => router.push(nav.take(r.take.id) as never)}
                  onAuthor={r.take.author && !r.take.mine ? () => router.push(nav.user(r.take.author!.id) as never) : undefined}
                  onReact={seg === "friends" ? (k, on) => void react(r.take, k, on) : undefined} />
              ))}
            </View>
          )}
        {error ? <Notice tone="error">{error}</Notice> : null}
      </View>
    </Screen>
  );
}
