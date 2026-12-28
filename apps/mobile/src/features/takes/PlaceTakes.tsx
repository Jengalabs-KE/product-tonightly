/**
 * The Takes on a place or event (docs/product/11 screen 18): a network view (people you follow)
 * and a public view (everyone), newest first, with verification badges. Write your own from here. The list recycles its
 * rows and reads the next page near the end.
 */
import { Button, EmptyState, Notice, SegmentedControl, space } from "../me/kit";
import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { List } from "@/src/ui";
import { notSaved, sayError as messageFor } from "@/src/features/me/data/say";
import { Screen } from "@/src/shell/Screen";
import { useAnalytics, useSession } from "@/src/shell/Shell";
import { useB17 } from "../me/data/client";
import { useLoad } from "../me/data/load";
import { timesRemoved } from "../me/data/memory";
import { addNew, readUpTo, useMore } from "../me/data/pages";
import { useReactions } from "../me/data/reactions";
import { useFollows } from "../me/data/social";
import { tapPerson } from "../me/data/tapped";
import type { ReactionKind, Take, TakeList } from "../me/data/types";
import { nav, type TakeTarget } from "../me/nav";
import { LoadError, Loading, nameOf, OpensSoon, PageHeader, STALE } from "../me/ui";
import { TakeBlock } from "./TakeBlock";

const joinTakes = (so: TakeList, next: TakeList): TakeList => ({ takes: addNew(so.takes, next.takes), nextBefore: next.nextBefore });

export function PlaceTakes({ target }: { target: TakeTarget }) {
  const router = useRouter();
  const b17 = useB17();
  const analytics = useAnalytics();
  const session = useSession();
  const signedIn = session.status === "signedIn";
  const follows = useFollows();
  const [view, setView] = useState<"network" | "all">(signedIn ? "network" : "all");
  const [error, setError] = useState<string | null>(null);

  const page = (before?: string): Promise<TakeList> =>
    target.kind === "place"
      ? b17.call("listPlaceTakes", { params: { placeId: target.id }, query: { view, limit: 20, before } })
      : b17.call("listEventTakes", { params: { eventId: target.id }, query: { view, limit: 20, before } });
  // Coming back reads as far as the list had been, so the person keeps their place.
  const list = useLoad<TakeList>((shown) => readUpTo(page, (p) => p.nextBefore, (p) => p.takes.length, joinTakes, shown?.takes.length ?? 0), `place-takes:${target.id}:${view}`, true, { onFocus: true, remember: true });

  const cursor = list.data?.nextBefore;
  const { more, loadMore, nearEnd } = useMore(cursor, async (before) => {
    setError(null);
    const removed = timesRemoved();
    const next = await page(before);
    // A block or a deleted Take since this page was asked for: it may hold what was just taken away.
    if (timesRemoved() !== removed) return;
    // Switched tabs meanwhile: `setData` belongs to the tab that asked, so it is dropped.
    // Only under the list it was read for: a refresh meanwhile may have moved the end, and the rows between would be missing.
    list.setData((d) => (d?.nextBefore === before ? joinTakes(d, next) : d));
  }, (e) => setError(messageFor(e)));

  const reactions = useReactions(
    (takeId, kind, on) => b17.call(on ? "reactToTake" : "unreactToTake", { params: { takeId, kind } }).then((summary) => {
      if (on) analytics.track("reaction", { kind });
      return summary;
    }),
    {
      saved: (takeId, summary) => list.write((d) => ({ ...d, takes: d.takes.map((x) => (x.id === takeId ? { ...x, reactions: summary } : x)) })),
      failed: (e) => setError(notSaved(e)),
    },
  );
  const react = (take: Take, kind: ReactionKind, on: boolean) => {
    if (!signedIn) return router.push("/welcome");
    setError(null);
    reactions.react(take, kind, on);
  };

  const takes = list.data?.takes ?? [];
  const card = (saved: Take) => {
    const t = reactions.shown(saved);
    return (
      <TakeBlock take={t} testID={`take-${t.id}`} mutual={follows.isMutual(t.author?.id)}
        onOpen={() => router.push(nav.take(t.id) as never)}
        onAuthor={t.author && !t.mine ? () => { tapPerson({ id: t.author!.id, name: nameOf(t.author) }); router.push(nav.user(t.author!.id) as never); } : undefined}
        onReact={(k, on) => react(t, k, on)} />
    );
  };
  return (
    <Screen testID="place-takes" bottom={<>
      {error ? <View style={{ marginBottom: space[3] }}><Notice tone="error">{error}</Notice></View> : null}
      <Button full icon="pencil-simple-line" onPress={() => router.push(nav.write(target) as never)} testID="write-take">Write a Take</Button>
    </>}
      list={(scroller) => (
        <List {...scroller} testID="place-takes-list" data={list.notServed ? [] : takes} keyOf={(t) => t.id} renderItem={card} gap={space[4]} onEndReached={nearEnd}
          ListFooterComponent={
            <View style={{ gap: space[4], marginTop: space[4] }}>
              {cursor ? <Button variant="secondary" loading={more} onPress={() => void loadMore()}>Show more</Button> : null}
            </View>
          } />
      )}>
      <PageHeader title="Takes" sub={target.name} />
      {signedIn ? (
        <SegmentedControl label="Whose Takes" value={view} onChange={(v) => setView(v as "network" | "all")}
          options={[{ value: "network", label: "People you follow" }, { value: "all", label: "Everyone" }]} />
      ) : null}
      <View style={{ gap: space[4], marginTop: space[4] }}>
        {list.error && list.data ? <Notice tone="dusk">{STALE}</Notice> : null}
        {list.loading ? <Loading /> : list.notServed ? <OpensSoon plural what="Takes" /> : list.error && !list.data ? <LoadError message={list.error} onRetry={() => void list.reload()} /> :
          list.data && takes.length === 0 ? (
            view === "network"
              ? <EmptyState kind="quiet-feed" title="None of your people yet." body="Nobody you follow has a Take here. See everyone's, or be the first." action="See everyone's" onAction={() => setView("all")} />
              : <EmptyState kind="quiet-feed" title="No Takes yet." body="Been here? Yours would be the first." action="Write a Take" onAction={() => router.push(nav.write(target) as never)} />
          ) : null}
      </View>
    </Screen>
  );
}
