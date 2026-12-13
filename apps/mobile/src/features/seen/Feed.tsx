/**
 * Takes (prototype v3 `takes`, `profile-takes`; was "Seen"; docs/product/05 Friends feed; plan/13 V13):
 * Friends first, Takes and shared visits from people you follow or share a crew with, newest first.
 * Nobody else: follow nobody and share no crew yet, and it offers Find friends (crews and an invite
 * link), never strangers. No contacts read. "Yours" (`?tab=yours`) lists your own Takes in any state;
 * only you see the hidden or removed ones, and each says so.
 */
import { Avatar, Button, Card, EmptyState, IconButton, Notice, SegmentedControl, space, TAP, Text, Thumb } from "../me/kit";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { sayError as messageFor } from "@/src/features/me/data/say";
import { Screen } from "@/src/shell/Screen";
import { useAnalytics, useApi, useSession } from "@/src/shell/Shell";
import { useB17 } from "../me/data/client";
import { useLoad } from "../me/data/load";
import { useFollows } from "../me/data/social";
import type { ReactionKind, SeenFeed, SeenItem, Take } from "../me/data/types";
import { nav } from "../me/nav";
import { seenLinks } from "./links";
import { ago, artFor, LoadError, Loading, nameOf, OpensSoon, PageHeader } from "../me/ui";
import { TakeBlock } from "../takes/TakeBlock";

/** "In your crew X" on a visit from a crew-mate you don't follow (the API adds it; older answers lack it). */
function whyOf(i: SeenItem): string | null {
  return (i as { why?: string | null }).why ?? null;
}

const TABS = [{ value: "friends", label: "Friends" }, { value: "yours", label: "Yours" }];

/** Friends first (v3); `?tab=yours` opens your own. */
export function tabOf(v: string | undefined): "friends" | "yours" {
  return v === "yours" ? "yours" : "friends";
}

export function SeenFeedScreen({ tab = "friends" }: { tab?: "friends" | "yours" } = {}) {
  const router = useRouter();
  const b17 = useB17();
  const analytics = useAnalytics();
  const session = useSession();
  const follows = useFollows();
  const signedIn = session.status === "signedIn";
  const feed = useLoad(() => b17.call("getSeenFeed", { query: { page: 0 } }), "seen", signedIn && tab === "friends", { onFocus: true });
  const [more, setMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadMore = async () => {
    const page = feed.data?.nextPage;
    if (page === null || page === undefined) return;
    setMore(true);
    try {
      const next = await b17.call("getSeenFeed", { query: { page } });
      feed.setData((d: SeenFeed | null) => (d ? { ...next, items: [...d.items, ...next.items.filter((i) => !d.items.some((x) => x.id === i.id))] } : next));
    } catch (e) {
      setError(messageFor(e));
    } finally {
      setMore(false);
    }
  };

  const react = async (take: Take, kind: ReactionKind, on: boolean) => {
    try {
      const summary = await b17.call(on ? "reactToTake" : "unreactToTake", { params: { takeId: take.id, kind } });
      feed.setData((d) => (d ? { ...d, items: d.items.map((i) => (i.kind === "take" && i.take.id === take.id ? { ...i, take: { ...i.take, reactions: summary } } : i)) } : d));
      if (on) analytics.track("reaction", { kind });
    } catch (e) {
      setError(messageFor(e));
    }
  };

  const card = (i: SeenItem) => {
    if (i.kind === "take") {
      return (
        <View key={i.id} style={{ gap: space[1] }}>
          <TakeBlock take={i.take} where={i.name} art={artFor(i.category)} testID={`seen-${i.id}`} mutual={follows.isMutual(i.take.author?.id)}
            onOpen={() => router.push(nav.take(i.take.id) as never)}
            onAuthor={i.take.author && !i.take.mine ? () => router.push(nav.user(i.take.author!.id) as never) : undefined}
            onReact={(k, on) => void react(i.take, k, on)} />
          {i.why ? <Text variant="caption" color="muted" style={{ paddingHorizontal: space[1] }}>{i.why}</Text> : null}
        </View>
      );
    }
    const who = nameOf(i.who);
    const others = i.withCount > 0 ? ` with ${i.withCount === 1 ? "1 other" : `${i.withCount} others`}` : "";
    const open = () => router.push((i.target.kind === "place" ? nav.place(i.target.placeId) : nav.event(i.target.eventId)) as never);
    return (
      <Card key={i.id} flat style={{ padding: space[4], flexDirection: "row", gap: space[3], alignItems: "center" }}>
        {/* The profile link and the place link are siblings, so screen readers reach both. */}
        <Pressable onPress={() => router.push(nav.user(i.who.id) as never)} role="link" aria-label={`Open ${who}'s profile`} style={{ minHeight: TAP, justifyContent: "center" }}>
          <Avatar name={who} size={space[10]} decorative />
        </Pressable>
        <Pressable role="link" aria-label={`${who} went to ${i.name}${others}`} onPress={open} testID={`seen-${i.id}`} style={{ flex: 1, flexDirection: "row", gap: space[3], alignItems: "center" }}>
          <View style={{ flex: 1 }}>
            <Text variant="body-lg"><Text variant="body-lg" weight={600}>{who}</Text>{` went to `}<Text variant="body-lg" weight={600}>{i.name}</Text>{others}</Text>
            <Text variant="caption" color="muted">{[ago(i.at), i.meta, whyOf(i)].filter(Boolean).join(" · ")}</Text>
          </View>
          <Thumb />
        </Pressable>
      </Card>
    );
  };

  if (!signedIn) {
    return (
      <Screen testID="seen">
        <PageHeader title="Takes" />
        <EmptyState kind="quiet-feed" title="See where friends go." body="Sign in to follow friends and see their Takes and nights out." action="Sign in" onAction={() => router.push("/welcome")} />
      </Screen>
    );
  }

  const items = feed.data?.items ?? [];
  return (
    <Screen testID="seen">
      <PageHeader title="Takes" sub="Where your people have been" right={
        <View style={{ flexDirection: "row", gap: space[2] }}>
          <IconButton icon="plus" label="Find friends" onPress={() => router.push(seenLinks.findFriends() as never)} />
          <IconButton icon="users" label="People you follow" onPress={() => router.push(nav.people("following") as never)} />
        </View>
      } />
      <View style={{ marginBottom: space[4] }}>
        <SegmentedControl label="Whose Takes" value={tab} options={TABS} onChange={(v) => router.replace(nav.takesFeed(v === "yours" ? "yours" : undefined) as never)} />
      </View>
      {tab === "yours" ? <YourTakes /> : feed.loading ? <Loading /> : feed.notServed ? <OpensSoon what="Seen" still="Your own Takes are on your profile." /> : feed.error ? <LoadError message={feed.error} onRetry={() => void feed.reload()} /> : (
        <View style={{ gap: space[4] }}>
          {feed.data?.coldStart ? (
            <View testID="seen-cold-start">
              <EmptyState kind="quiet-feed" title="Seen starts with your people." body="Follow friends from your crews, or send them your invite link. Plansy never reads your contacts." action="Find friends" onAction={() => router.push(seenLinks.findFriends() as never)} />
            </View>
          ) : items.length === 0 ? (
            <EmptyState kind="quiet-feed" title="Nothing new from your people yet." body="When friends post a Take or share a night out, it shows here." onAction={() => router.push("/plans")} action="Start a plan" />
          ) : items.map(card)}
          {feed.data?.nextPage !== null && items.length ? <Button variant="secondary" loading={more} onPress={() => void loadMore()}>Show more</Button> : null}
          {error ? <Notice tone="error">{error}</Notice> : null}
        </View>
      )}
    </Screen>
  );
}

/** Your own Takes, newest first, with the place's name; tap one to open, edit or delete it. */
function YourTakes() {
  const router = useRouter();
  const b17 = useB17();
  const api = useApi();
  const list = useLoad(async () => {
    const r = await b17.call("listMyTakes", { query: { limit: 50 } });
    // Your Takes come without names: look each place or event up once (a page holds at most 50).
    const names = new Map<string, string | null>();
    await Promise.all([...new Set(r.takes.map((t) => (t.target.kind === "place" ? `p:${t.target.placeId}` : `e:${t.target.eventId}`)))].map(async (k) => {
      const id = k.slice(2);
      try {
        names.set(k, k.startsWith("p:") ? (await api.call("getPlace", { params: { placeId: id } })).place.name : (await api.call("getEvent", { params: { eventId: id } })).event.title);
      } catch {
        names.set(k, null); // gone or hidden: the card shows no name
      }
    }));
    return r.takes.map((take) => ({ take, where: names.get(take.target.kind === "place" ? `p:${take.target.placeId}` : `e:${take.target.eventId}`) ?? null }));
  }, "my-takes-feed", true, { onFocus: true });
  if (list.loading) return <Loading />;
  if (list.notServed) return <OpensSoon what="Your Takes" still="Your Takes also show on your profile." />;
  if (list.error) return <LoadError message={list.error} onRetry={() => void list.reload()} />;
  const items = list.data ?? [];
  if (!items.length) {
    return (
      <View testID="takes-yours-empty">
        <EmptyState kind="quiet-feed" title="You haven't written a Take yet" body="After a night out, a Take takes 20 seconds and helps your crew pick next time." action="Find a place" onAction={() => router.push("/search")} />
      </View>
    );
  }
  return (
    <View style={{ gap: space[4] }} testID="takes-yours">
      {items.map(({ take, where }) => (
        <TakeBlock key={take.id} take={take} where={where} testID={`mine-${take.id}`} onOpen={() => router.push(nav.take(take.id) as never)} />
      ))}
    </View>
  );
}
