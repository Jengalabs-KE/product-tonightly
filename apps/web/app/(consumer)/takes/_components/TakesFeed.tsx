"use client";
// pb7 web: the v3 Takes feed (prototype `takes`, `takes-empty`). Friends first, then Near you, then Yours. Vibe chips
// filter the feed in place. Near you needs a Takes-by-area feed the API does not have yet, so it says it opens soon
// rather than showing made-up Takes. Only our own members' Takes show (decision 46). Rules in ../_lib/feed.ts.
// Friends' cards carry reactions (the existing kinds; v3's Agree / Want to go / Useful wait on Nilay's call); your own
// cards carry a "…" menu to open or delete the Take. Friends pages on with More Takes.
import { pastDay } from "@/src/consumer/lib/format";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Avatar, Skeleton, Stars, Text } from "@tonightly/ui-web";
import { ArtEmptyState, Button, Chip, ChipRow, NavBar, Notice, Segmented } from "@tonightly/ui-web/v2";
import { API_URL } from "@/src/consumer/lib/config";
import { deviceId, useSession } from "@/src/consumer/session/SessionProvider";
import { tokenGetter } from "../../seen/_components/SeenPages";
import { nameOf, targetHref, makeSeenApi } from "../../seen/_lib/seen-api";
import { composeCalls } from "../_lib/compose";
import { STALE, appendOlder, byVibe, cardReactions, deleteThenDrop, idLock, moreFriends, needsRead, reactNow, readAgain, readFriendsPages, refreshed, targetKey, vibeLabel, vibesIn, withName, type FeedRow, type FriendsState, type SeenPage, type Seg } from "../_lib/feed";
import { changeKept, forgetIfSignedOut, keep, kept } from "../_lib/kept";
import type { Take } from "../_lib/takes";
import { TakeListSkeleton } from "./Skeletons";

const SEGS: Array<{ value: Seg; label: string }> = [
  { value: "friends", label: "Friends" },
  { value: "near", label: "Near you" },
  { value: "yours", label: "Yours" },
];

/** Where a Take starts: pick the place first, as on the phone. */
const LEAVE = "/explore";
const TAP = { minHeight: 44, display: "inline-flex", alignItems: "center" } as const;

/** Your own Take's "…" menu: open it, or delete it after one more tap. */
function YourTakeMenu({ take, where, onDelete }: { take: Take; where?: string; onDelete: (t: Take) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const name = `your Take${where ? ` at ${where}` : ""}`;
  const remove = async () => {
    setBusy(true);
    setFailed(null);
    try {
      await onDelete(take);
    } catch {
      setFailed("We couldn't delete it. Check your connection and try again.");
      setBusy(false);
    }
  };
  // Escape closes the menu and gives its button the focus back. Heard on the page, as the pressed button may have gone
  // (Delete gives way to the question). Not while deleting: a failure has to stay readable.
  const toggle = useRef<HTMLButtonElement>(null);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open || busy) return undefined;
    const onKey = (e: KeyboardEvent) => {
      // With two menus open, one press closes one: the one in use, if either is.
      if (e.key !== "Escape" || e.defaultPrevented) return;
      const inUse = document.activeElement?.closest("[data-take-menu]");
      if (inUse && inUse !== root.current && inUse.querySelector('[aria-expanded="true"]')) return;
      e.preventDefault();
      setOpen(false);
      setConfirm(false);
      setFailed(null);
      toggle.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, busy]);
  // Delete gives way to the question, so the question takes the focus it held.
  const question = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (confirm) question.current?.focus();
  }, [confirm]);
  // The pressed button was off while it sent, which drops its focus: after a failure it gets it back, unless the person
  // has moved on.
  const answer = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (failed && (!document.activeElement || document.activeElement === document.body)) answer.current?.querySelector("button")?.focus();
  }, [failed]);
  return (
    <div ref={root} data-take-menu style={{ position: "relative" }}>
      <button ref={toggle} type="button" className="tn-t-label" aria-label={`More for ${name}`} aria-expanded={open} onClick={() => { setOpen((o) => !o); setConfirm(false); setFailed(null); }}
        style={{ ...TAP, minWidth: 44, justifyContent: "center", background: "none", border: 0, cursor: "pointer", color: "inherit" }}>…</button>
      {open ? (
        <div role="group" aria-label={`Actions for ${name}`} className="c-panel-flat c-stack" style={{ gap: "0.25rem", marginTop: "0.25rem" }}>
          {!confirm ? (
            <>
              <Link href={`/takes/${take.id}`} className="tn-t-label" style={TAP}>Open</Link>
              <button type="button" className="tn-t-label" onClick={() => setConfirm(true)} style={{ ...TAP, background: "none", border: 0, padding: 0, cursor: "pointer", color: "var(--danger, #c0392b)" }}>Delete</button>
            </>
          ) : (
            <>
              <div ref={question} tabIndex={-1}>
                <Text variant="body" as="p">Delete this Take? It goes from the place page, your profile and your friends' feeds. You can't undo this.</Text>
              </div>
              <div ref={answer} style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                <Button kind="filled" size="sm" loading={busy} disabled={busy} onClick={() => void remove()}>Delete Take</Button>
                <Button kind="plain" size="sm" disabled={busy} onClick={() => { setConfirm(false); setFailed(null); toggle.current?.focus(); }}>Keep it</Button>
              </div>
              {failed ? <Notice tone="error">{failed}</Notice> : null}
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}

/** The feed, drawn from plain values (tests render it). */
export function TakesFeedView({ seg, rows, vibe, loading, failed, onSeg, onVibe, onLeave, onRetry, more, onReact, onDelete, error, stale, unreacted, ignored }: {
  seg: Seg; rows: FeedRow[]; vibe: string | null; loading: boolean; failed: boolean; onSeg: (s: Seg) => void; onVibe: (v: string | null) => void; onLeave?: () => void; onRetry?: () => void;
  /** Older friends' Takes exist. */
  more?: { busy: boolean; waiting?: boolean; onMore: () => void };
  /** The rows are from before and could not be read again. */
  stale?: boolean;
  /** The Take whose last reaction did not go through: said on that Take, where the person is looking. */
  unreacted?: string | null;
  /** The Take tapped again while its last reaction was still sending: that tap did nothing, and the card says so. */
  ignored?: string | null;
  onReact?: (take: Take, kind: string, on: boolean) => void;
  onDelete?: (take: Take) => Promise<void>;
  error?: string | null;
}) {
  const vibes = vibesIn(rows.map((r) => r.take));
  // A kept vibe that no Take carries any more filters nothing: there would be no chip to switch it off.
  const shown = byVibe(rows, vibe && vibes.includes(vibe) ? vibe : null);
  // A deleted card takes its menu, and the focus in it, with it: move to the next Take's "…" (else the one before, else
  // the chosen tab), so it does not fall to the page.
  const box = useRef<HTMLDivElement>(null);
  const [landing, setLanding] = useState<{ near: string | undefined } | null>(null);
  useEffect(() => {
    if (!landing || !box.current) return;
    // Only when it was lost: someone who has moved on meanwhile stays where they are.
    if (document.activeElement && document.activeElement !== document.body) return;
    const menu = landing.near ? box.current.querySelector<HTMLElement>(`[data-testid="takes-card-${landing.near}"] button[aria-expanded]`) : null;
    (menu ?? box.current.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]'))?.focus();
  }, [landing]);
  const remove = onDelete && (async (take: Take) => {
    const at = shown.findIndex((r) => r.take.id === take.id);
    const near = (shown[at + 1] ?? shown[at - 1])?.take.id;
    await onDelete(take);
    setLanding({ near });
  });
  return (
    <div ref={box} className="c-wrap c-narrow c-stack" style={{ paddingTop: "1rem", maxWidth: 640 }} data-testid="takes">
      <NavBar title="Takes" right={<Link href={LEAVE} className="tn-t-label" style={TAP}>Leave a Take</Link>} />
      <Segmented label="Whose Takes" value={seg} options={SEGS} onChange={(v) => onSeg(v)} />
      {vibes.length && seg !== "near" ? (
        <ChipRow label="Vibes">
          {vibes.map((v) => <Chip key={v} size="sm" selected={vibe === v} onPress={() => onVibe(vibe === v ? null : v)}>{vibeLabel(v)}</Chip>)}
        </ChipRow>
      ) : null}
      {stale && seg !== "near" ? <Notice tone="info">{STALE}</Notice> : null}
      {seg === "near" ? (
        <Notice tone="info">Takes near you open soon. Friends' Takes and your own are here now.</Notice>
      ) : loading ? (
        <TakeListSkeleton label="Loading Takes" />
      ) : failed ? (
        <Notice tone="error" action="Try again" onAction={onRetry}>We couldn't load these Takes.</Notice>
      ) : rows.length === 0 ? (
        <div className="c-stack" style={{ gap: "0.75rem" }}>
          <ArtEmptyState art="empty-takes" title={seg === "yours" ? "No Takes yet" : "No Takes from friends yet"}
            body="After a night out, a Take takes 20 seconds and helps your crew pick next time." action="Leave a Take" onAction={() => onLeave?.()} />
          {more ? <div><Button kind="tinted" size="sm" loading={more.busy} disabled={more.busy || more.waiting} onClick={more.onMore}>More Takes</Button></div> : null}
        </div>
      ) : (
        <div className="c-stack" style={{ gap: "0.75rem" }}>
          {shown.map(({ take, where, naming }) => {
            const who = take.mine ? "You" : nameOf(take.author);
            return (
              <article key={take.id} className="c-panel-flat" data-testid={`takes-card-${take.id}`}>
                <div style={{ display: "flex", gap: "0.75rem", alignItems: "center" }}>
                  <Avatar name={who} size={36} decorative />
                  <div style={{ flex: 1 }}>
                    <Text variant="body"><strong>{who}</strong>{where ? <>{" at "}<Link href={targetHref(take.target)}><strong>{where}</strong></Link></> : naming ? <span aria-hidden data-testid="takes-naming">{" at "}<span style={{ display: "inline-block" }}><Skeleton width={96} height={12} radius={6} /></span></span> : null}</Text>
                    <Stars value={take.overall} />
                    <Text variant="caption" color="muted" as="p">{pastDay(take.createdAt)}</Text>
                    {take.status !== "live" ? <Text variant="caption" color="muted" as="p">{take.status === "removed" ? "Removed" : "Hidden while we check it"}</Text> : null}
                  </div>
                  {take.mine && remove ? <YourTakeMenu take={take} where={where} onDelete={remove} /> : null}
                </div>
                {take.text ? <Text variant="body" as="p" style={{ marginTop: "0.5rem" }}>{take.text}</Text> : null}
                {take.tags.length ? <Text variant="caption" color="muted" as="p" style={{ marginTop: "0.375rem" }}>{take.tags.map((t) => `#${vibeLabel(t).toLowerCase()}`).join(" ")}</Text> : null}
                {!take.mine && onReact ? (
                  <ChipRow label={`Reactions to ${who}'s Take`}>
                    {cardReactions(take).map((r) => (
                      <Chip key={r.kind} size="sm" selected={r.on} count={r.count || undefined} onPress={() => onReact(take, r.kind, !r.on)}>{r.label}</Chip>
                    ))}
                  </ChipRow>
                ) : null}
                {!take.mine && onReact ? <div role="status">{ignored === take.id ? <Text variant="caption" color="muted" as="p">That tap didn&#x27;t count: your last reaction was still sending.</Text> : null}</div> : null}
                {unreacted === take.id ? <Notice tone="error">That reaction didn't go through. Try again in a moment.</Notice> : null}
                <Link href={`/takes/${take.id}`} aria-label={`Open ${who === "You" ? "your" : `${who}'s`} Take${where ? ` at ${where}` : ""}`} className="tn-t-label" style={TAP}>Open</Link>
              </article>
            );
          })}
          {more ? <div><Button kind="tinted" size="sm" loading={more.busy} disabled={more.busy || more.waiting} onClick={more.onMore}>More Takes</Button></div> : null}
        </div>
      )}
      {error ? <Notice tone="error">{error}</Notice> : null}
    </div>
  );
}

type Loaded = FriendsState | "failed";
type Data = Partial<Record<Seg, Loaded>>;
/** What the way back needs: the tab, the vibe and the rows of each tab. A failed load is not kept. */
type Kept = { seg: Seg; vibe: string | null; data: Data };
const KEPT = "takes";
const withRows = (data: Data, s: Seg, f: (rows: readonly FeedRow[]) => FeedRow[]): Data => {
  const v = data[s];
  return v && v !== "failed" ? { ...data, [s]: { ...v, rows: f(v.rows) } } : data;
};

/** One feed per account: a browser tab that goes straight from one person to another starts the list again. */
export function TakesFeed() {
  const { state } = useSession();
  return <AccountFeed key={state.me?.id ?? "-"} />;
}

function AccountFeed() {
  const { api } = useSession();
  const router = useRouter();
  // Coming back, the page opens as it was left and reads again behind.
  const [before] = useState(() => kept<Kept>(KEPT));
  const [seg, setSeg] = useState<Seg>(before?.seg ?? "friends");
  const [vibe, setVibe] = useState<string | null>(before?.vibe ?? null);
  const [data, setData] = useState<Data>(before?.data ?? { near: { rows: [], next: null } });
  const [read, setRead] = useState<ReadonlySet<Seg>>(new Set());
  const [stale, setStale] = useState<ReadonlySet<Seg>>(new Set());
  const [moreBusy, setMoreBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unreacted, setUnreacted] = useState<string | null>(null);
  const [ignored, setIgnored] = useState<string | null>(null);
  const getToken = useMemo(() => tokenGetter(api), [api]);
  const seen = useMemo(() => makeSeenApi({ baseUrl: API_URL, deviceId: typeof window === "undefined" ? undefined : deviceId(), getToken }), [getToken]);
  const calls = useMemo(() => composeCalls(API_URL, getToken, deviceId()), [getToken]);
  const have = data[seg] !== undefined;
  const shownData = useRef(data);
  // What was tapped or deleted here since the list was last read.
  const tapped = useRef(new Set<string>()).current;
  const deleted = useRef(new Set<string>()).current;

  useEffect(() => {
    shownData.current = data;
    keep<Kept>(KEPT, { seg, vibe, data: Object.fromEntries(Object.entries(data).filter(([, v]) => v !== "failed")) });
  }, [seg, vibe, data]);
  useEffect(() => forgetIfSignedOut, []);

  const update = (s: Seg, f: (rows: readonly FeedRow[]) => FeedRow[]) => {
    setData((x) => withRows(x, s, f));
    changeKept<Kept>(KEPT, (k) => ({ ...k, data: withRows(k.data, s, f) }));
  };

  useEffect(() => {
    const v = shownData.current[seg];
    if (!needsRead(seg, v, read)) return undefined;
    let gone = false;
    const old = v && v !== "failed" ? v : null;
    const named = new Set(old?.rows.filter((r) => r.where).map((r) => r.take.id));
    const page = (p: number) => seen.feed(p) as Promise<SeenPage>;
    const load: Promise<FriendsState> = seg === "friends"
      ? (old ? readAgain(page, old.next) : readFriendsPages(page, 0))
      : calls.myTakes().then((r) => ({ rows: r.takes.map((take) => ({ take, naming: !named.has(take.id) })), next: null }));
    load.then(
      (r) => {
        if (gone) return;
        setData((x) => {
          const now = x[seg];
          return { ...x, [seg]: now && now !== "failed" ? { ...r, rows: refreshed(now.rows, r.rows, tapped, deleted) } : r };
        });
        setRead((s) => new Set(s).add(seg));
        setStale((s) => new Set([...s].filter((y) => y !== seg)));
        if (seg !== "yours") return;
        // Your Takes carry no place name: they show at once, then each place or event name fills in as it arrives.
        const targets = new Map(r.rows.filter((x) => !named.has(x.take.id)).map(({ take: t }) => [targetKey(t), t.target.kind === "place" ? { kind: "place" as const, id: t.target.placeId } : { kind: "event" as const, id: t.target.eventId }]));
        for (const [key, target] of targets) {
          // No "gone" check: this effect's cleanup runs as soon as the rows land. The update only touches Yours.
          void calls.name(target).then((name) => update("yours", (rows) => withName(rows, key, name)), () => update("yours", (rows) => withName(rows, key, null)));
        }
      },
      () => {
        if (gone) return;
        if (!old) return setData((x) => ({ ...x, [seg]: "failed" }));
        // What was kept stays on screen; say it could not be read again. No name is waited for any longer.
        update(seg, (rows) => rows.map((x) => ({ ...x, naming: false })));
        setRead((s) => new Set(s).add(seg));
        setStale((s) => new Set(s).add(seg));
      },
    );
    return () => { gone = true; };
  }, [have, read, seg, seen, calls]); // eslint-disable-line react-hooks/exhaustive-deps

  const cur = data[seg];
  const rows = cur && cur !== "failed" ? cur.rows : [];

  const loadMore = async () => {
    const v = data.friends;
    if (!v || v === "failed" || v.next === null || moreBusy) return;
    setMoreBusy(true);
    setError(null);
    const { state, error: err } = await moreFriends(v, (p) => seen.feed(p) as Promise<SeenPage>);
    if (err) setError(err);
    else setData((x) => (x.friends && x.friends !== "failed" ? { ...x, friends: appendOlder(x.friends, state) } : x));
    setMoreBusy(false);
  };

  // One reaction call per Take at a time: a tap while one is out does nothing, so answers never cross.
  const lock = useRef(idLock()).current;
  const react = async (take: Take, kind: string, on: boolean) => {
    if (lock.busy(take.id)) return setIgnored(take.id);
    setIgnored(null);
    setError(null);
    setUnreacted(null);
    tapped.add(take.id);
    const call = async () => {
      const r = await lock.run(take.id, () => calls.react(take.id, kind, on));
      return r.ran ? r.value : take.reactions;
    };
    if (!(await reactNow(call, take, kind, (f) => update("friends", f)))) setUnreacted(take.id);
  };

  const remove = (take: Take) => deleteThenDrop<FeedRow>(calls.deleteTake, take.id, (f) => { deleted.add(take.id); update("yours", (rows) => f([...rows])); });

  const friendsNext = seg === "friends" && cur && cur !== "failed" ? cur.next : null;
  return (
    <TakesFeedView seg={seg} vibe={vibe} rows={rows} loading={cur === undefined} failed={cur === "failed"} error={error} unreacted={unreacted} ignored={ignored} stale={stale.has(seg)}
      onSeg={(s) => { setSeg(s); setVibe(null); setError(null); setIgnored(null); }} onVibe={setVibe} onLeave={() => router.push(LEAVE)}
      onRetry={() => setData((x) => { const next = { ...x }; delete next[seg]; return next; })}
      more={friendsNext !== null ? { busy: moreBusy, waiting: !read.has("friends"), onMore: () => void loadMore() } : undefined}
      onReact={(t, k, on) => void react(t, k, on)} onDelete={remove} />
  );
}
