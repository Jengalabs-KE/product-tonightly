/**
 * Seen (prototype "Seen feed"; docs/product/05 Friends feed; plan/13 V13): Takes, and any visit the API sends,
 * from people you follow or share a crew with, newest first. Nobody else: follow nobody and share no
 * crew yet, and it offers Find friends (crews and an invite link), never strangers. No contacts read.
 * A long feed recycles its rows and loads the next page near the end; coming back reads as far as it had been.
 */
import { Avatar, Button, Card, EmptyState, IconButton, Notice, space, TAP, Text, Thumb } from "../me/kit";
import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { List, Pressable, SharedPhoto } from "@/src/ui";
import { notSaved, sayError as messageFor } from "@/src/features/me/data/say";
import { Screen } from "@/src/shell/Screen";
import { useAnalytics, useSession } from "@/src/shell/Shell";
import { useB17 } from "../me/data/client";
import { useLoad } from "../me/data/load";
import { timesRemoved } from "../me/data/memory";
import { addNew, readUpTo, useMore } from "../me/data/pages";
import { useReactions } from "../me/data/reactions";
import { tapPerson } from "../me/data/tapped";
import { useFollows } from "../me/data/social";
import type { SeenFeed, SeenItem } from "../me/data/types";
import { nav } from "../me/nav";
import { seenLinks } from "./links";
import { ago, artFor, LoadError, Loading, nameOf, OpensSoon, PageHeader, STALE } from "../me/ui";
import { TakeBlock } from "../takes/TakeBlock";

const joinSeen = (so: SeenFeed, next: SeenFeed): SeenFeed => ({ ...next, items: addNew(so.items, next.items) });

/** "In your crew X" on a visit from a crew-mate you don't follow (the API adds it; older answers lack it). */
function whyOf(i: SeenItem): string | null {
  return (i as { why?: string | null }).why ?? null;
}

export function SeenFeedScreen() {
  const router = useRouter();
  const b17 = useB17();
  const analytics = useAnalytics();
  const session = useSession();
  const follows = useFollows();
  const signedIn = session.status === "signedIn";
  const page = (at?: number) => b17.call("getSeenFeed", { query: { page: at ?? 0 } });
  // Coming back reads as far as the feed had been, so the person keeps their place.
  const feed = useLoad<SeenFeed>((shown) => readUpTo(page, (p) => p.nextPage, (p) => p.items.length, joinSeen, shown?.items.length ?? 0), "seen", signedIn, { onFocus: true, remember: true });
  const [error, setError] = useState<string | null>(null);

  const cursor = feed.data?.nextPage;
  const { more, loadMore, nearEnd } = useMore(cursor, async (at) => {
    setError(null);
    const removed = timesRemoved();
    const next = await page(at);
    // A block or a deleted Take since this page was asked for: it may hold what was just taken away.
    if (timesRemoved() !== removed) return;
    // Only under the list it was read for: a refresh meanwhile may have moved the end, and the rows between would be missing.
    feed.setData((d) => (d?.nextPage === at ? joinSeen(d, next) : d));
  }, (e) => setError(messageFor(e)));

  const reactions = useReactions(
    (takeId, kind, on) => b17.call(on ? "reactToTake" : "unreactToTake", { params: { takeId, kind } }).then((summary) => {
      if (on) analytics.track("reaction", { kind });
      return summary;
    }),
    {
      saved: (takeId, summary) => feed.write((d) => ({ ...d, items: d.items.map((i) => (i.kind === "take" && i.take.id === takeId ? { ...i, take: { ...i.take, reactions: summary } } : i)) })),
      failed: (e) => setError(notSaved(e)),
    },
  );

  const items = feed.data?.items ?? [];
  // One moving face per person on the page: the first of their visits.
  const faces = new Map<string, string>();
  for (const i of items) if (i.kind !== "take" && !faces.has(i.who.id)) faces.set(i.who.id, i.id);

  const card = (i: SeenItem) => {
    if (i.kind === "take") {
      const take = reactions.shown(i.take);
      return (
        <View style={{ gap: space[1] }}>
          <TakeBlock take={take} where={i.name} art={artFor(i.category)} testID={`seen-${i.id}`} mutual={follows.isMutual(take.author?.id)}
            onOpen={() => router.push(nav.take(take.id) as never)}
            onAuthor={take.author && !take.mine ? () => { tapPerson({ id: take.author!.id, name: nameOf(take.author) }); router.push(nav.user(take.author!.id) as never); } : undefined}
            onReact={(k, on) => reactions.react(take, k, on)} />
          {i.why ? <Text variant="caption" color="muted" style={{ paddingHorizontal: space[1] }}>{i.why}</Text> : null}
        </View>
      );
    }
    const who = nameOf(i.who);
    const others = i.withCount > 0 ? ` with ${i.withCount === 1 ? "1 other" : `${i.withCount} others`}` : "";
    const open = () => router.push((i.target.kind === "place" ? nav.place(i.target.placeId) : nav.event(i.target.eventId)) as never);
    return (
      <Card flat style={{ padding: space[4], flexDirection: "row", gap: space[3], alignItems: "center" }}>
        {/* The profile link and the place link are siblings, so screen readers reach both. */}
        <Pressable onPress={() => { tapPerson({ id: i.who.id, name: who }); router.push(nav.user(i.who.id) as never); }} role="link" aria-label={`Open ${who}'s profile`} feedback="dim" style={{ minHeight: TAP, justifyContent: "center" }}>
          {faces.get(i.who.id) === i.id
            ? <SharedPhoto kind="thing" id={`person-${i.who.id}`}><Avatar name={who} size={space[10]} decorative /></SharedPhoto>
            : <Avatar name={who} size={space[10]} decorative />}
        </Pressable>
        <Pressable role="link" feedback="dim" aria-label={`${who} went to ${i.name}${others}`} onPress={open} testID={`seen-${i.id}`} style={{ flex: 1, flexDirection: "row", gap: space[3], alignItems: "center" }}>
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
        <PageHeader title="Seen" />
        <EmptyState kind="quiet-feed" title="See your friends' Takes." body="Sign in to follow friends and see their Takes." action="Sign in" onAction={() => router.push("/welcome")} />
      </Screen>
    );
  }

  const empty = !!feed.data && (!!feed.data.coldStart || items.length === 0);
  return (
    <Screen testID="seen" bottom={error ? <Notice tone="error">{error}</Notice> : undefined} list={(scroller) => (
      <List {...scroller} testID="seen-list" data={empty || feed.notServed ? [] : items} keyOf={(i) => i.id} renderItem={card} gap={space[4]} getItemType={(i) => i.kind}
        onEndReached={nearEnd}
        ListFooterComponent={
          <View style={{ gap: space[4], marginTop: space[4] }}>
            {cursor !== null && cursor !== undefined && items.length ? <Button variant="secondary" loading={more} onPress={() => void loadMore()}>Show more</Button> : null}
          </View>
        } />
    )}>
      <PageHeader title="Seen" sub="Takes from your people" right={
        <View style={{ flexDirection: "row", gap: space[2] }}>
          <IconButton icon="plus" label="Find friends" onPress={() => router.push(seenLinks.findFriends() as never)} />
          <IconButton icon="users" label="People you follow" onPress={() => router.push(nav.people("following") as never)} />
        </View>
      } />
      {feed.error && feed.data ? <Notice tone="dusk">{STALE}</Notice> : null}
      {feed.loading ? <Loading /> : feed.notServed ? <OpensSoon what="Seen" still="Your own Takes are on your profile." /> : feed.error && !feed.data ? <LoadError message={feed.error} onRetry={() => void feed.reload()} /> :
        feed.data?.coldStart ? (
          <View testID="seen-cold-start">
            <EmptyState kind="quiet-feed" title="Seen starts with your people." body="Follow friends from your crews, or send them your invite link. Plansy never reads your contacts." action="Find friends" onAction={() => router.push(seenLinks.findFriends() as never)} />
          </View>
        ) : items.length === 0 ? (
          <EmptyState kind="quiet-feed" title="Nothing new from your people yet." body="When friends post a Take, it shows here." onAction={() => router.push("/plans")} action="Start a plan" />
        ) : null}
    </Screen>
  );
}
