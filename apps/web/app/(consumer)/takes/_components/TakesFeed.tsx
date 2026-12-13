"use client";
// Takes (prototype v3, row 3.8): Friends' Takes first, then your own (`?tab=yours`), as photo-first
// cards with reactions. Only people you follow or share a crew with show under Friends; the server
// shows other people live Takes only, and you your own in any state (hidden ones say so).
import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button, EmptyState, Notice, SegmentedControl, Text } from "@tonightly/ui-web";
import { ButtonLink } from "@/src/consumer/components/links";
import { friendsTakes, listState, TABS, tabFrom, targetKey, uniqueTargets, withReaction, type FeedTake, type ReactionKind, type TakesTab } from "../_lib/feed";
import type { Take } from "../_lib/takes";
import { TakeFeedCard } from "./TakeFeedCard";
import { useLowData } from "@/src/consumer/me/look";
import { useTakesCalls } from "./useTakesCalls";

type Page = { items: FeedTake[]; next: number | string | null; coldStart: boolean };

export function TakesFeed() {
  const q = useSearchParams();
  const router = useRouter();
  const tab = tabFrom(q.get("tab"));
  const { calls, signedIn } = useTakesCalls();
  const lowData = useLowData();
  const [pages, setPages] = useState<Record<TakesTab, Page | null>>({ friends: null, yours: null });
  const [error, setError] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const load = useCallback(async (t: TakesTab, cursor?: number | string | null): Promise<Page> => {
    if (t === "friends") {
      // Seen mixes nights out and Takes: read on (up to 5 pages) until a Take turns up or the feed ends.
      let page = typeof cursor === "number" ? cursor : 0;
      let f = await calls.seen(page);
      let items = friendsTakes(f.items);
      for (let n = 1; !items.length && f.nextPage !== null && n < 5; n++) {
        page = f.nextPage;
        f = await calls.seen(page);
        items = friendsTakes(f.items);
      }
      return { items, next: f.nextPage, coldStart: f.coldStart };
    }
    const m = await calls.mine(typeof cursor === "string" ? cursor : undefined);
    // Your own Takes come without names: look each place up once (a page holds at most 50).
    const names = new Map<string, string | null>();
    await Promise.all(uniqueTargets(m.takes).map(async (t) => names.set(targetKey(t), await calls.targetName(t))));
    return { items: m.takes.map((take) => ({ id: take.id, take, where: names.get(targetKey(take.target)) ?? null, why: null })), next: m.nextBefore, coldStart: false };
  }, [calls]);

  useEffect(() => {
    let gone = false;
    load(tab).then((p) => { if (!gone) { setPages((x) => ({ ...x, [tab]: p })); setError(null); } }, (e: unknown) => !gone && setError(e instanceof Error ? e.message : "That didn't work on our side."));
    return () => { gone = true; };
  }, [load, tab, attempt]);

  const page = pages[tab];
  const loadMore = async () => {
    if (!page || page.next === null) return;
    setMore(true);
    try {
      const next = await load(tab, page.next);
      setPages((x) => {
        const cur = x[tab];
        if (!cur) return x;
        const ids = new Set(cur.items.map((i) => i.id));
        return { ...x, [tab]: { ...next, items: [...cur.items, ...next.items.filter((i) => !ids.has(i.id))] } };
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't work on our side.");
    } finally {
      setMore(false);
    }
  };

  const patch = (takeId: string, f: (t: Take) => Take) =>
    setPages((x) => ({
      friends: x.friends && { ...x.friends, items: x.friends.items.map((i) => (i.take.id === takeId ? { ...i, take: f(i.take) } : i)) },
      yours: x.yours && { ...x.yours, items: x.yours.items.map((i) => (i.take.id === takeId ? { ...i, take: f(i.take) } : i)) },
    }));
  const react = async (take: Take, kind: ReactionKind, on: boolean) => {
    patch(take.id, (t) => withReaction(t, kind, on));
    try {
      const summary = await calls.react(take.id, kind, on);
      patch(take.id, (t) => ({ ...t, reactions: summary }));
    } catch (e) {
      patch(take.id, (t) => withReaction(t, kind, !on));
      setError(e instanceof Error ? e.message : "That didn't work on our side.");
    }
  };

  const view = listState(tab, page?.items ?? null, page ? null : error, { more: page?.next != null, coldStart: page?.coldStart });
  return (
    <div className="c-wrap c-narrow c-stack" style={{ paddingTop: "1.5rem", gap: "1rem", maxWidth: 640 }} data-testid="takes-feed">
      <header style={{ display: "flex", alignItems: "flex-end", gap: "1rem", justifyContent: "space-between" }}>
        <div>
          <Text variant="title-1" as="h1">Takes</Text>
          <Text variant="body" color="text-2" as="p">Short reviews from people who went</Text>
        </div>
        <ButtonLink href="/search" variant="secondary" size="sm" icon="plus">Leave a Take</ButtonLink>
      </header>
      <SegmentedControl label="Whose Takes" value={tab} options={TABS} onChange={(v) => { setError(null); router.replace(v === "yours" ? "/takes?tab=yours" : "/takes", { scroll: false }); }} />
      {view.kind === "loading" ? (
        <div style={{ padding: "2rem 0", textAlign: "center" }} aria-busy="true"><span className="tn-spinner tn-spinner-primary" role="progressbar" aria-label="Loading" /></div>
      ) : view.kind === "error" ? (
        <div className="c-stack" style={{ gap: "0.625rem" }}>
          <Notice tone="error">{view.message}</Notice>
          <div><Button variant="secondary" size="sm" onClick={() => { setError(null); setAttempt((n) => n + 1); }}>Try again</Button></div>
        </div>
      ) : view.kind === "empty" ? (
        <div className="c-stack" data-testid="takes-empty">
          <EmptyState kind="quiet-feed" title={view.title} body={view.body} />
          <div><ButtonLink href={view.action.href}>{view.action.label}</ButtonLink></div>
        </div>
      ) : (
        <>
          {view.items.map((i) => (
            <TakeFeedCard key={i.id} lowData={lowData} take={i.take} where={i.where} why={i.why} signedIn={signedIn} onReact={(k, on) => void react(i.take, k, on)} />
          ))}
          {view.more ? <div><Button variant="secondary" loading={more} onClick={() => void loadMore()}>Show more</Button></div> : null}
          {error ? <Notice tone="error">{error}</Notice> : null}
        </>
      )}
      {tab === "friends" ? <Text variant="caption" color="muted" as="p">Nights out from friends are on <a href="/seen">Seen</a>.</Text> : null}
    </div>
  );
}
