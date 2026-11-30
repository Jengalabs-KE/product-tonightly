/**
 * The Takes on a place or event (docs/product/11 screen 18): a network view (people you follow)
 * and a public view (everyone), newest first, with verification badges. Write your own from here.
 */
import { Button, EmptyState, SegmentedControl } from "@tonightly/ui-native";
import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { messageFor } from "@/src/shell/api";
import { Screen } from "@/src/shell/Screen";
import { useAnalytics, useSession } from "@/src/shell/Shell";
import { useB17 } from "../me/data/client";
import { useLoad } from "../me/data/load";
import { useFollows } from "../me/data/social";
import type { ReactionKind, Take, TakeList } from "../me/data/types";
import { nav, type TakeTarget } from "../me/nav";
import { LoadError, Loading, OpensSoon, PageHeader } from "../me/ui";
import { TakeBlock } from "./TakeBlock";

export function PlaceTakes({ target }: { target: TakeTarget }) {
  const router = useRouter();
  const b17 = useB17();
  const analytics = useAnalytics();
  const session = useSession();
  const signedIn = session.status === "signedIn";
  const follows = useFollows();
  const [view, setView] = useState<"network" | "all">(signedIn ? "network" : "all");
  const [more, setMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const page = (before?: string): Promise<TakeList> =>
    target.kind === "place"
      ? b17.call("listPlaceTakes", { params: { placeId: target.id }, query: { view, limit: 20, before } })
      : b17.call("listEventTakes", { params: { eventId: target.id }, query: { view, limit: 20, before } });
  const list = useLoad(() => page(), `${target.id}:${view}`);

  const loadMore = async () => {
    const before = list.data?.nextBefore;
    if (!before) return;
    setMore(true);
    try {
      const next = await page(before);
      list.setData((d) => (d ? { takes: [...d.takes, ...next.takes], nextBefore: next.nextBefore } : next));
    } catch (e) {
      setError(messageFor(e));
    } finally {
      setMore(false);
    }
  };

  const react = async (take: Take, kind: ReactionKind, on: boolean) => {
    if (!signedIn) return router.push("/welcome");
    try {
      const summary = await b17.call(on ? "reactToTake" : "unreactToTake", { params: { takeId: take.id, kind } });
      list.setData((d) => (d ? { ...d, takes: d.takes.map((x) => (x.id === take.id ? { ...x, reactions: summary } : x)) } : d));
      if (on) analytics.track("reaction", { kind });
    } catch (e) {
      setError(messageFor(e));
    }
  };

  const takes = list.data?.takes ?? [];
  return (
    <Screen testID="place-takes" bottom={<Button full icon="pencil-simple-line" onPress={() => router.push(nav.write(target) as never)} testID="write-take">Write a Take</Button>}>
      <PageHeader title="Takes" sub={target.name} />
      {signedIn ? (
        <SegmentedControl label="Whose Takes" value={view} onChange={(v) => setView(v as "network" | "all")}
          options={[{ value: "network", label: "People you follow" }, { value: "all", label: "Everyone" }]} />
      ) : null}
      <View style={{ gap: 14, marginTop: 16 }}>
        {list.loading ? <Loading /> : list.notServed ? <OpensSoon what="Takes" /> : list.error ? <LoadError message={list.error} onRetry={() => void list.reload()} /> :
          takes.length === 0 ? (
            view === "network"
              ? <EmptyState kind="quiet-feed" title="None of your people yet." body="Nobody you follow has a Take here. See everyone's, or be the first." action="See everyone's" onAction={() => setView("all")} />
              : <EmptyState kind="quiet-feed" title="No Takes yet." body="Been here? Yours would be the first." action="Write a Take" onAction={() => router.push(nav.write(target) as never)} />
          ) : takes.map((t) => (
            <TakeBlock key={t.id} take={t} testID={`take-${t.id}`} mutual={follows.isMutual(t.author?.id)}
              onOpen={() => router.push(nav.take(t.id) as never)}
              onAuthor={t.author && !t.mine ? () => router.push(nav.user(t.author!.id) as never) : undefined}
              onReact={(k, on) => void react(t, k, on)} />
          ))}
        {list.data?.nextBefore ? <Button variant="secondary" loading={more} onPress={() => void loadMore()}>Show more</Button> : null}
        {error ? <LoadError message={error} onRetry={() => setError(null)} /> : null}
      </View>
    </Screen>
  );
}
