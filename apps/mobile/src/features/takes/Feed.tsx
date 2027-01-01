/**
 * Takes (pb7, prototype v3 `takes` and `takes-empty`): Friends first, then Near you, then Yours. Vibe chips filter the
 * feed in place (the prototype sends them to Explore; filtering here keeps the person in Takes). Each Take is the
 * kit card the rest of the app uses (TakeBlock), with its reactions. Only our own members' Takes show here: never a
 * scraped reviewer's name or photo (decision 46). Near you needs a feed of Takes by area, which the API does not
 * have yet, so it says it opens soon rather than showing made-up Takes. The list recycles its rows and reads the next
 * page near the end.
 */
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { ArtEmptyState, List, NavBar } from "@/src/ui";
import { notSaved, sayError as messageFor } from "@/src/features/me/data/say";
import { Screen } from "@/src/shell/Screen";
import { useAnalytics, useSession } from "@/src/shell/Shell";
import { Button, Chip, IconButton, Notice, SegmentedControl, Sheet, space, Text } from "../me/kit";
import { useB17 } from "../me/data/client";
import { useLoad } from "../me/data/load";
import { timesRemoved } from "../me/data/memory";
import { useTargetNames, targetOf } from "../me/data/names";
import { addNew, addNext, readUpTo, useMore } from "../me/data/pages";
import { useReactions } from "../me/data/reactions";
import { useFollows } from "../me/data/social";
import { tapPerson } from "../me/data/tapped";
import type { SeenFeed, Take, TakeList } from "../me/data/types";
import { nav } from "../me/nav";
import { artFor, LoadError, Loading, nameOf, OpensSoon, STALE } from "../me/ui";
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

/** The Seen feed mixes Takes and visits, so a page can hold no Takes. One load or tap reads on, up to this many pages. */
export const PAGES_PER_TAP = 3;
type SeenPageLike = { items: Array<{ id: string; kind: string }>; nextPage: number | null };

/**
 * Reads Seen pages from `start`, adding items not already shown. A page that brings no new Takes (visits do not count)
 * while a next page is set reads on at once, up to `cap` pages. `nextPage` ends at the last page actually read.
 * Throws if a read fails; nothing is merged then.
 */
export async function readSeenPages<P extends SeenPageLike>(fetchPage: (page: number) => Promise<P>, start: number, have: P | null, cap = PAGES_PER_TAP): Promise<P> {
  let acc: P | null = have;
  let page = start;
  for (let n = 0; n < cap; n++) {
    const got = await fetchPage(page);
    const ids = new Set((acc?.items ?? []).map((i) => i.id));
    const fresh = got.items.filter((i) => !ids.has(i.id));
    acc = { ...got, items: [...(acc?.items ?? []), ...fresh] };
    if (fresh.some((i) => i.kind === "take") || got.nextPage === null) break;
    page = got.nextPage;
  }
  return acc as P;
}

/** How many reads of `readSeenPages` a feed coming back into view may take to get as far as it had been. */
const AGAIN_CAP = 20;

/**
 * Reads the feed again from the top, as far as it had been read, so older pages stay on screen. `reached` gives the next
 * page of what is shown now (null: read to the end; undefined: nothing yet). It is asked before each further read, so a
 * More Takes that lands meanwhile is read too.
 */
export async function readSeenAgain<P extends SeenPageLike>(fetchPage: (page: number) => Promise<P>, reached: () => number | null | undefined): Promise<P> {
  let got = await readSeenPages(fetchPage, 0, null);
  for (let n = 0; n < AGAIN_CAP && got.nextPage !== null; n++) {
    const to = reached();
    if (to === undefined || (to !== null && got.nextPage >= to)) break;
    got = await readSeenPages(fetchPage, got.nextPage, got);
  }
  return got;
}

const label = (slug: string) => {
  const t = slug.replace(/[-_]+/g, " ").trim();
  return t ? t[0]!.toUpperCase() + t.slice(1) : slug;
};

const joinTakes = (so: TakeList, next: TakeList): TakeList => ({ takes: addNew(so.takes, next.takes), nextBefore: next.nextBefore });

type Seg = "friends" | "near" | "yours";
const SEGS: Array<{ value: Seg; label: string }> = [
  { value: "friends", label: "Friends" },
  { value: "near", label: "Near you" },
  { value: "yours", label: "Yours" },
];

export { STALE };

/** One feed per account: when it changes, the tab, an open menu or question, and any late answer go with the old one. */
export function TakesFeed() {
  const session = useSession();
  return <AccountFeed key={session.status === "signedIn" ? session.user.id : "-"} />;
}

function AccountFeed() {
  const router = useRouter();
  const b17 = useB17();
  const analytics = useAnalytics();
  const follows = useFollows();
  const session = useSession();
  const signedIn = session.status === "signedIn";
  const [seg, setSeg] = useState<Seg>("friends");
  const [vibe, setVibe] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // A page that failed, with the tab and the end of the list it was asked for: said only there.
  const [pageError, setPageError] = useState<{ at: string; text: string } | null>(null);
  // Your own Take's "…" menu, then the ask before deleting.
  const [menuFor, setMenuFor] = useState<Take | null>(null);
  const [deleteAsk, setDeleteAsk] = useState<Take | null>(null);
  const [deleting, setDeleting] = useState(false);
  // Said in the sheet that asked: the list's own error line can be far off screen.
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const seenPage = (page: number) => b17.call("getSeenFeed", { query: { page } });
  // How far the friends' feed had been read, for reading it again.
  const reach = useRef<{ next: number | null } | null>(null);
  // Set by a change of tab: the next read of the friends' feed stops at its first page.
  const firstOnly = useRef(false);
  const friends = useLoad<SeenFeed>(async (shown) => {
    // Taken as the read starts: coming back to the tab may start two, and both must stop at the first page.
    const only = firstOnly.current;
    const got = await readSeenAgain(seenPage, () => (only ? undefined : reach.current ? reach.current.next : shown?.nextPage));
    firstOnly.current = false;
    return got;
  }, "takes-friends", signedIn && seg === "friends", { onFocus: true, remember: true });
  useEffect(() => {
    if (friends.data) reach.current = { next: friends.data.nextPage };
  }, [friends.data]);
  const minePage = (before?: string) => b17.call("listMyTakes", { query: { limit: 30, before } });
  // Coming back reads as far as the list had been, as "Your Takes" on Me does.
  const mine = useLoad<TakeList>((shown) => readUpTo(minePage, (p) => p.nextBefore, (p) => p.takes.length, joinTakes, shown?.takes.length ?? 0), "my-takes", signedIn && seg === "yours", { onFocus: true, remember: true });

  const friendItems = (friends.data?.items ?? []).flatMap((i) => (i.kind === "take" ? [{ take: i.take, where: i.name as string | undefined, category: i.category }] : []));
  const myTakes = mine.data?.takes ?? [];
  const names = useTargetNames(seg === "yours" ? myTakes.map(targetOf) : []);
  const rows = seg === "friends" ? friendItems : seg === "yours" ? myTakes.map((t) => ({ take: t, where: names.get(`${targetOf(t).kind}:${targetOf(t).id}`)?.name, category: null as string | null })) : [];
  const vibes = vibesIn(rows.map((r) => r.take));
  const shown = vibe ? rows.filter((r) => r.take.tags.includes(vibe)) : rows;
  const list = seg === "friends" ? friends : mine;

  // Shown at once; the server's counts are put on whatever is on screen, and on any read already on its way.
  const reactions = useReactions(
    (takeId, kind, on) => b17.call(on ? "reactToTake" : "unreactToTake", { params: { takeId, kind } }).then((summary) => {
      if (on) analytics.track("reaction", { kind });
      return summary;
    }),
    {
      saved: (takeId, summary) => friends.write((d) => ({ ...d, items: d.items.map((i) => (i.kind === "take" && i.take.id === takeId ? { ...i, take: { ...i.take, reactions: summary } } : i)) })),
      failed: (e) => setError(notSaved(e)),
    },
  );
  const leave = () => router.push("/explore");

  // Older friends' Takes: the next Seen page, added below without repeats.
  const cursor = seg === "friends" ? friends.data?.nextPage : null;
  const { more, loadMore, nearEnd } = useMore(cursor, async (next) => {
    setError(null);
    setPageError(null);
    const read: SeenFeed["items"] = [];
    const page = async (n: number) => {
      const got = await seenPage(n);
      read.push(...got.items);
      return got;
    };
    const removed = timesRemoved();
    const { nextPage } = await readSeenPages(page, next, friends.data);
    // A block or a deleted Take since this page was asked for: it may hold what was just taken away.
    if (timesRemoved() !== removed) return;
    // Only what these pages held is added, under what is on screen now: a reaction given while they loaded stays, and
    // a Take that a newer read left out does not come back. A change of tab meanwhile may have moved the end.
    friends.setData((d) => d && addNext(d, d.nextPage, next, () => {
      const ids = new Set(d.items.map((i) => i.id));
      const fresh = read.filter((i) => !ids.has(i.id) && !!ids.add(i.id));
      return { ...d, nextPage, items: [...d.items, ...fresh] };
    }));
  }, (e) => setPageError({ at: `friends ${cursor}`, text: messageFor(e) }));

  // Your older Takes, by the marker the server sends.
  const mineCursor = seg === "yours" ? mine.data?.nextBefore : null;
  const older = useMore(mineCursor, async (before) => {
    setError(null);
    setPageError(null);
    const removed = timesRemoved();
    const next = await minePage(before);
    // A block or a deleted Take since this page was asked for: it may hold what was just taken away.
    if (timesRemoved() !== removed) return;
    // Only under the list it was read for: a refresh meanwhile may have moved the end.
    mine.setData((d) => d && addNext(d, d.nextBefore, before, () => joinTakes(d, next)));
  }, (e) => setPageError({ at: `yours ${mineCursor}`, text: messageFor(e) }));
  const said = error ?? (pageError?.at === `${seg} ${seg === "friends" ? cursor : mineCursor}` ? pageError.text : null);

  const paged = seg === "friends" ? { has: friends.data?.nextPage != null, busy: more, load: loadMore, nearEnd }
    : seg === "yours" ? { has: !!mineCursor, busy: older.more, load: older.loadMore, nearEnd: older.nearEnd } : null;
  const moreButton = paged?.has
    ? <Button variant="secondary" size="sm" loading={paged.busy} disabled={paged.busy} onPress={() => void paged.load()} style={{ alignSelf: "flex-start" }}>More Takes</Button>
    : null;

  const remove = async (take: Take) => {
    setDeleting(true);
    setError(null);
    setDeleteError(null);
    try {
      await b17.call("deleteTake", { params: { takeId: take.id } });
      mine.setData((d) => (d ? { ...d, takes: d.takes.filter((t) => t.id !== take.id) } : d));
      setDeleteAsk(null);
    } catch (e) {
      setDeleteError(messageFor(e));
    } finally {
      setDeleting(false);
    }
  };
  // Not while deleting: a failure has to be read.
  const closeDelete = () => {
    if (!deleting) setDeleteAsk(null);
  };
  // Another tab starts the friends' feed at its first page again, so coming back to it is quick.
  const pick = (v: string) => {
    if (v !== seg) {
      reach.current = null;
      firstOnly.current = true;
    }
    // What went wrong on one tab is not said on the next.
    setError(null);
    setPageError(null);
    setSeg(v as Seg);
    setVibe(null);
  };
  const nameFor = (take: Take) => {
    const where = rows.find((r) => r.take.id === take.id)?.where;
    return `your Take${where ? ` at ${where}` : ""}`;
  };

  const listed = seg !== "near" && !list.loading && !list.notServed && !(list.error && !list.data) && rows.length > 0;
  const card = (r: (typeof shown)[number]) => {
    const take = seg === "friends" ? reactions.shown(r.take) : r.take;
    return (
      <View testID={`takes-card-${take.id}`} style={{ paddingHorizontal: space.gutter }}>
        <TakeBlock take={take} where={r.where} art={artFor(r.category)}
          mutual={follows.isMutual(take.author?.id)}
          onOpen={() => router.push(nav.take(take.id) as never)}
          onAuthor={take.author && !take.mine ? () => { tapPerson({ id: take.author!.id, name: nameOf(take.author) }); router.push(nav.user(take.author!.id) as never); } : undefined}
          onReact={seg === "friends" ? (k, on) => reactions.react(take, k, on) : undefined}
          menu={take.mine ? <IconButton icon="dots-three" label={`More for ${nameFor(take)}`} onPress={() => setMenuFor(take)} /> : undefined} />
      </View>
    );
  };

  return (
    <Screen testID="takes" padded={false} bottom={said ? <Notice tone="error">{said}</Notice> : undefined} list={(scroller) => (
      <List {...scroller} testID="takes-list" data={listed ? shown : []} keyOf={(r) => r.take.id} renderItem={card} gap={space[4]}
        // With a vibe picked the list is short: reading on by itself would read every page.
        onEndReached={vibe ? undefined : paged?.nearEnd}
        ListFooterComponent={
          <View style={{ paddingHorizontal: space.gutter, gap: space[4], marginTop: space[4] }}>
            {listed ? moreButton : null}
          </View>
        } />
    )}>
      <NavBar title="Takes" onBack={() => (router.canGoBack() ? router.back() : router.replace("/me"))}
        right={<IconButton icon="plus" label="Leave a Take" onPress={leave} />} />
      <View style={{ paddingHorizontal: space.gutter, gap: space[3], marginTop: space[2], marginBottom: space[3] }}>
        <SegmentedControl label="Whose Takes" value={seg} options={SEGS} onChange={pick} />
        {vibes.length ? (
          <View role="group" aria-label="Vibes" style={{ flexDirection: "row", flexWrap: "wrap", columnGap: space[2] }}>
            {vibes.map((v) => <Chip key={v} size="sm" selected={vibe === v} onPress={() => setVibe(vibe === v ? null : v)}>{label(v)}</Chip>)}
          </View>
        ) : null}
        {seg !== "near" && list.error && list.data ? <Notice tone="dusk">{STALE}</Notice> : null}
        {seg === "near" ? <OpensSoon plural what="Takes near you" still="Friends' Takes and your own are here now." /> :
          list.loading ? <Loading /> : list.notServed ? <OpensSoon plural what="Takes" /> : list.error && !list.data ? <LoadError message={list.error} onRetry={() => void list.reload()} /> :
          rows.length === 0 ? (
            <View style={{ gap: space[4] }}>
              <ArtEmptyState art="empty-takes" title={seg === "yours" ? "No Takes yet" : "No Takes from friends yet"}
                body="After a night out, a Take takes 20 seconds and helps your crew pick next time." action="Leave a Take" onAction={leave} />
              {moreButton}
            </View>
          ) : null}
      </View>

      <Sheet open={!!menuFor} title="Your Take" onClose={() => setMenuFor(null)}>
        <View style={{ gap: space[2] }}>
          <Button variant="secondary" full onPress={() => { const t = menuFor!; setMenuFor(null); router.push(nav.edit(t) as never); }}>Edit</Button>
          <Button variant="danger" full onPress={() => { const t = menuFor!; setMenuFor(null); setDeleteError(null); setDeleteAsk(t); }} testID="your-take-delete">Delete</Button>
        </View>
      </Sheet>
      <Sheet open={!!deleteAsk} title="Delete this Take?" onClose={closeDelete}>
        <View style={{ gap: space[3] }}>
          <Text variant="body" color="text-2">It goes from the place page, your profile and your friends' feeds. You can't undo this.</Text>
          {deleteError ? <Notice tone="error">{deleteError}</Notice> : null}
          <Button variant="danger" full loading={deleting} onPress={() => deleteAsk && void remove(deleteAsk)} testID="your-take-delete-confirm">Delete Take</Button>
          <Button variant="ghost" full disabled={deleting} onPress={() => setDeleteAsk(null)}>Keep it</Button>
        </View>
      </Sheet>
    </Screen>
  );
}
