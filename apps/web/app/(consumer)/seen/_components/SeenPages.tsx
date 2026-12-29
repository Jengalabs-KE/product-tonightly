"use client";
// Seen on the web (plan/13 V13): the feed of your people's Takes, Find friends from
// your crews and plans, your invite link, and the page a friend's invite link opens.
// Only people you follow or share a crew with show. No contacts are read here.
import { pastDay } from "@/src/consumer/lib/format";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Avatar, Button, EmptyState, Notice, Stars, Text } from "@tonightly/ui-web";
import { ButtonLink } from "@/src/consumer/components/links";
import { API_URL } from "@/src/consumer/lib/config";
import { checkTerms } from "@/src/consumer/session/termsCheck";
import { hasTerms, mustAskTerms } from "@/src/consumer/session/termsNote";
import { deviceId, errorText, useSession } from "@/src/consumer/session/SessionProvider";
import { feedState, inviteState, listState } from "../_lib/states";
import { makeSeenApi, mergePage, nameOf, readFeedAgain, sharedLine, targetHref, tokenFrom, visitLine, type InviteLink, type InvitePreview, type SeenApi, type SeenFeed, type SeenItem } from "../_lib/seen-api";
import { STALE } from "../../takes/_lib/feed";
import { forgetIfSignedOut, keep, kept } from "../../takes/_lib/kept";
import { InviteSkeleton, PeopleSkeleton, TakeListSkeleton } from "../../takes/_components/Skeletons";

const SESSION_KEY = "tn.session.v1";

function storedSession(): { accessToken: string; expiresAt: string } | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as { accessToken: string; expiresAt: string }) : null;
  } catch {
    return null;
  }
}

/** Reads the session's access token; one contract call first makes the provider refresh a nearly spent one, or look
 * again at one the API has just refused. */
export function tokenGetter(api: ReturnType<typeof useSession>["api"]): (refused?: string) => Promise<string | null> {
  return async (refused) => {
    let s = storedSession();
    if (s && (refused || Date.parse(s.expiresAt) - Date.now() < 30_000)) {
      await api.call("getMe").catch(() => undefined);
      s = storedSession();
    }
    return s?.accessToken ?? null;
  };
}

/**
 * The Seen caller, with the signed-in session's token. The session provider keeps the token fresh;
 * when it is about to run out, one contract call (`getMe`) makes the provider refresh it first.
 */
function useSeenApi(): SeenApi {
  const { api } = useSession();
  return useMemo(
    () =>
      makeSeenApi({
        baseUrl: API_URL,
        deviceId: typeof window === "undefined" ? undefined : deviceId(),
        getToken: tokenGetter(api),
      }),
    [api],
  );
}

function Failed({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="c-stack" style={{ gap: "0.625rem" }}>
      <Notice tone="error">{message}</Notice>
      <div><Button variant="secondary" size="sm" onClick={onRetry}>Try again</Button></div>
    </div>
  );
}

function Item({ i }: { i: SeenItem }) {
  if (i.kind === "take") {
    const who = nameOf(i.take.author);
    return (
      <article className="c-panel-flat" data-testid={`seen-${i.id}`}>
        <div style={{ display: "flex", gap: "0.75rem", alignItems: "center" }}>
          <Avatar name={who} size={36} decorative />
          <div style={{ flex: 1 }}>
            <Text variant="body"><strong>{who}</strong>{" on "}<Link href={targetHref(i.take.target)}><strong>{i.name}</strong></Link></Text>
            <Stars value={i.take.overall} />
            <Text variant="caption" color="muted" as="p">{pastDay(i.take.createdAt)}</Text>
          </div>
        </div>
        {i.take.text ? <Text variant="body" as="p" style={{ marginTop: "0.5rem" }}>{i.take.text}</Text> : null}
        {i.why ? <Text variant="caption" color="muted" as="p" style={{ marginTop: "0.375rem" }}>{i.why}</Text> : null}
      </article>
    );
  }
  return (
    <article className="c-panel-flat" data-testid={`seen-${i.id}`} style={{ display: "flex", gap: "0.75rem", alignItems: "center" }}>
      <Avatar name={nameOf(i.who)} size={36} decorative />
      <div style={{ flex: 1 }}>
        <Text variant="body"><Link href={targetHref(i.target)}>{visitLine(i)}</Link></Text>
        <Text variant="caption" color="muted">{[i.visitDate, i.meta, i.why].filter(Boolean).join(" · ")}</Text>
      </div>
    </article>
  );
}

/** The Seen feed. */
export function SeenFeedPage() {
  const seen = useSeenApi();
  // Coming back, the feed shows as it was left and is read again behind.
  const [before] = useState(() => kept<SeenFeed>("seen") ?? null);
  const [feed, setFeed] = useState<SeenFeed | null>(before);
  const [reading, setReading] = useState(before !== null);
  const [stale, setStale] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let gone = false;
    (before ? readFeedAgain((p) => seen.feed(p), before.nextPage) : seen.feed(0)).then(
      (f) => { if (!gone) { setFeed(f); setError(null); setStale(false); setReading(false); } },
      (e) => {
        if (gone) return;
        setReading(false);
        if (before) setStale(true);
        else setError(errorText(e));
      },
    );
    return () => { gone = true; };
  }, [seen, attempt, before]);
  useEffect(() => {
    if (feed) keep("seen", feed);
  }, [feed]);
  useEffect(() => forgetIfSignedOut, []);

  const loadMore = useCallback(async () => {
    if (feed?.nextPage == null) return;
    setMore(true);
    try {
      const next = await seen.feed(feed.nextPage);
      setFeed((f) => mergePage(f, next));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setMore(false);
    }
  }, [feed, seen]);

  const view = feedState(feed, error);
  return (
    <div className="c-wrap c-narrow c-stack" style={{ paddingTop: "1.5rem", gap: "1rem" }}>
      <header style={{ display: "flex", alignItems: "flex-end", gap: "1rem", justifyContent: "space-between" }}>
        <div>
          <Text variant="title-1" as="h1">Seen</Text>
          <Text variant="body" color="text-2" as="p">Takes from your people</Text>
        </div>
        <ButtonLink href="/seen/find" variant="secondary" size="sm" icon="users">Find friends</ButtonLink>
      </header>
      {stale ? <Notice tone="warning">{STALE}</Notice> : null}
      {view.kind === "loading" ? <TakeListSkeleton label="Loading Seen" actions={false} /> : view.kind === "error" ? <Failed message={view.message} onRetry={() => { setError(null); setAttempt((n) => n + 1); }} /> : view.kind === "cold" ? (
        <>
          <EmptyState kind="quiet-feed" title="Seen starts with your people." body="Follow friends from your crews, or send them your invite link. Plansy never reads your contacts." />
          <div><ButtonLink href="/seen/find">Find friends</ButtonLink></div>
        </>
      ) : view.kind === "empty" ? (
        <EmptyState kind="quiet-feed" title="Nothing new from your people yet." body="When friends post a Take, it shows here." />
      ) : (
        <>
          {view.feed.items.map((i) => <Item key={i.id} i={i} />)}
          {view.more ? <div><Button variant="secondary" loading={more} disabled={reading} onClick={() => void loadMore()}>Show more</Button></div> : null}
          {error ? <Notice tone="error">{error}</Notice> : null}
        </>
      )}
    </div>
  );
}

type Planned = { userId: string; handle: string | null; firstName: string | null; photoPath: string | null; sharedCrews: number; sharedPlans: number; following: boolean };

type Person = Pick<Planned, "userId" | "handle" | "firstName" | "following">;

/** One person, with Follow or Unfollow. */
function PersonRow({ p, note, busy, onFollow }: { p: Person; note?: string; busy: boolean; onFollow: (userId: string, on: boolean) => void }) {
  return (
    <li data-testid={`friend-${p.userId}`} style={{ display: "flex", gap: "0.75rem", alignItems: "center", padding: "0.5rem 0" }}>
      <Avatar name={nameOf(p)} size={32} decorative />
      <div style={{ flex: 1 }}>
        <Text variant="body">{nameOf(p)}</Text>
        <Text variant="caption" color="muted">{note || (p.handle ? `@${p.handle}` : "")}</Text>
      </div>
      <Button size="xs" variant={p.following ? "secondary" : "primary"} loading={busy} aria-label={`${p.following ? "Unfollow" : "Follow"} ${nameOf(p)}`} onClick={() => onFollow(p.userId, !p.following)}>{p.following ? "Unfollow" : "Follow"}</Button>
    </li>
  );
}
const PEOPLE = { listStyle: "none", padding: 0, margin: "0.75rem 0 0" } as const;

/** Find friends: people from your crews and plans, everyone else you follow, and your invite link. */
export function FindFriendsPage() {
  const { api } = useSession();
  const seen = useSeenApi();
  const [people, setPeople] = useState<Planned[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  // People you follow, by an invite link for one. Someone unfollowed here stays, with Follow, until the page is left.
  const [followed, setFollowed] = useState<Person[] | null>(null);
  const [followedError, setFollowedError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [link, setLink] = useState<InviteLink | null>(null);
  const [linkBusy, setLinkBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let gone = false;
    api.call("plannedWith").then((r) => { if (!gone) { setPeople(r.people); setLoadError(null); } }, (e) => !gone && setLoadError(errorText(e)));
    api.call("listFollowing").then((r) => { if (!gone) { setFollowed(r.users.map((u) => ({ userId: u.id, handle: u.handle, firstName: u.firstName, following: true }))); setFollowedError(null); } }, (e) => !gone && setFollowedError(errorText(e)));
    return () => { gone = true; };
  }, [api, attempt]);

  const setFollow = async (userId: string, on: boolean) => {
    setBusy(userId);
    setError(null);
    try {
      const { following } = await api.call(on ? "follow" : "unfollow", { params: { userId } });
      setPeople((ps) => ps?.map((p) => (p.userId === userId ? { ...p, following } : p)) ?? ps);
      setFollowed((ps) => ps?.map((p) => (p.userId === userId ? { ...p, following } : p)) ?? ps);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  };

  const getLink = async () => {
    setLinkBusy(true);
    setError(null);
    try {
      setLink(await seen.createInviteLink());
    } catch (e) {
      setError(errorText(e));
    } finally {
      setLinkBusy(false);
    }
  };

  const list = listState(people, loadError);
  // Each person shows once: those you plan with are in the list above.
  const others = listState(followed && (people || loadError) ? followed.filter((f) => !people?.some((p) => p.userId === f.userId)) : null, followedError);
  const url = link ? `${typeof window === "undefined" ? "" : window.location.origin}${link.path}` : "";
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setError("Copy didn't work here. Select the link and copy it yourself.");
    }
  };

  return (
    <div className="c-wrap c-narrow c-stack" style={{ paddingTop: "1.5rem", gap: "1.25rem" }}>
      <div>
        <Text variant="title-1" as="h1">Find friends</Text>
        <Text variant="body" color="text-2" as="p">From your crews and plans, or by link</Text>
      </div>
      <section className="c-panel-flat" aria-labelledby="ff-people">
        <Text variant="title-3" as="h2" id="ff-people">People you plan with</Text>
        {list.kind === "loading" ? <PeopleSkeleton /> : list.kind === "error" ? <Failed message={list.message} onRetry={() => { setLoadError(null); setAttempt((n) => n + 1); }} /> : list.kind === "empty" ? (
          <EmptyState kind="quiet-feed" title="No crew-mates yet." body="Start a plan or a crew: the people in it show up here to follow." />
        ) : (
          <ul style={PEOPLE}>
            {list.items.map((p) => <PersonRow key={p.userId} p={p} note={sharedLine(p)} busy={busy === p.userId} onFollow={(id, on) => void setFollow(id, on)} />)}
          </ul>
        )}
      </section>
      {others.kind === "empty" ? null : (
        <section className="c-panel-flat" aria-labelledby="ff-following" data-testid="following-list">
          <Text variant="title-3" as="h2" id="ff-following">Others you follow</Text>
          {others.kind === "loading" ? <PeopleSkeleton /> : others.kind === "error" ? <Failed message={others.message} onRetry={() => { setFollowedError(null); setAttempt((n) => n + 1); }} /> : (
            <ul style={PEOPLE}>
              {others.items.map((p) => <PersonRow key={p.userId} p={p} busy={busy === p.userId} onFollow={(id, on) => void setFollow(id, on)} />)}
            </ul>
          )}
        </section>
      )}
      <section className="c-panel-flat" aria-labelledby="ff-link">
        <Text variant="title-3" as="h2" id="ff-link">Your invite link</Text>
        <Text variant="caption" color="muted" as="p">Anyone with the link can follow you for 30 days. Plansy never reads your contacts.</Text>
        <div className="c-stack" style={{ marginTop: "0.75rem", gap: "0.5rem" }}>
          {link ? (
            <>
              <input readOnly value={url} aria-label="Your invite link" className="tn-field-input" onFocus={(e) => e.currentTarget.select()} />
              <div><Button onClick={() => void copy()}>{copied ? "Copied" : "Copy link"}</Button></div>
            </>
          ) : (
            <div><Button variant="secondary" loading={linkBusy} onClick={() => void getLink()}>Get my invite link</Button></div>
          )}
        </div>
      </section>
      {error ? <Notice tone="error">{error}</Notice> : null}
    </div>
  );
}

/** The page a friend's invite link opens: who sent it, and Follow. Readable signed out. */
export function InvitePage({ token: raw }: { token: string }) {
  const { state, api, accountId } = useSession();
  const seen = useSeenApi();
  const token = tokenFrom(raw);
  const [invite, setInvite] = useState<InvitePreview | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const who = state.status === "signed-in" ? state.me.id : state.status;

  useEffect(() => {
    if (!token || who === "loading") return;
    let gone = false;
    seen.getInvite(token).then((r) => { if (!gone) { setInvite(r); setLoadError(null); } }, (e) => !gone && setLoadError(errorText(e)));
    return () => { gone = true; };
  }, [seen, token, who, attempt]);

  // With nothing noted about the terms the API is asked first, as on the pages that need an account: Follow waits for it.
  const asks = state.status === "signed-in" && state.me.firstName && !state.me.deleteAt ? state.me.id : null;
  const [checked, setChecked] = useState<string | null>(null);
  useEffect(() => {
    if (!asks) return;
    let gone = false;
    void checkTerms(api, asks, () => accountId() === asks).then(() => !gone && setChecked(asks));
    return () => { gone = true; };
  }, [asks, api, accountId]);
  const asking = !!asks && checked !== asks && !hasTerms(asks);

  // No name yet, or the terms still to accept (left half-way through sign-up): not offered Follow until it is finished.
  // Not for an account that waits to be deleted: the sign-in page does not ask it, and would send it straight back.
  const viewer = state.status !== "signed-in" ? { status: state.status } : !state.me.deleteAt && (!state.me.firstName || mustAskTerms(state.me.id)) ? { status: "signed-out" as const } : { status: state.status, member: state.me.kind === "member" };
  const view = inviteState(token, asking ? null : invite, loadError, viewer);
  if (view.kind === "bad-link" || !token) {
    return (
      <div className="c-wrap c-narrow" style={{ paddingTop: "2rem" }}>
        <EmptyState kind="quiet-feed" title="That link isn't complete." body="Ask your friend to send it again, or copy all of it." />
      </div>
    );
  }

  const setFollow = async (on: boolean) => {
    if (!invite) return;
    setBusy(true);
    setError(null);
    try {
      if (on) await seen.acceptInvite(token);
      else await api.call("unfollow", { params: { userId: invite.inviter.id } });
      setInvite((d) => (d ? { ...d, following: on } : d));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const name = invite ? nameOf(invite.inviter) : "";
  const here = `/seen/invite/${token}`;
  return (
    <div className="c-wrap c-narrow c-center c-stack" style={{ paddingTop: "2rem", alignItems: "center", maxWidth: 480, gap: "0.875rem" }}>
      {view.kind === "loading" ? <InviteSkeleton /> : view.kind === "error" ? <Failed message={view.message} onRetry={() => { setLoadError(null); setAttempt((n) => n + 1); }} /> : (
        <>
          <Avatar name={name} size={64} decorative />
          <Text variant="title-2" as="h1">{view.kind === "mine" ? "This is your invite link" : `${name} invited you to Plansy`}</Text>
          {view.kind === "mine" ? (
            <Text variant="body" color="text-2" as="p">Send it to a friend. When they open it, they can follow you.</Text>
          ) : view.kind === "following" ? (
            <>
              <Text variant="body" color="text-2" as="p">{`You follow ${name}. Their Takes show in Seen.`}</Text>
              <ButtonLink href="/seen">Open Seen</ButtonLink>
              <Button variant="ghost" size="sm" loading={busy} onClick={() => void setFollow(false)}>Unfollow</Button>
            </>
          ) : view.kind === "sign-in" ? (
            <ButtonLink href={`/sign-in?next=${encodeURIComponent(here)}`}>Sign in to follow</ButtonLink>
          ) : view.kind === "get-app" ? (
            <ButtonLink href="/get-the-app">Get the app to follow friends</ButtonLink>
          ) : (
            <>
              <Text variant="body" color="text-2" as="p">{`Follow ${name} to see their Takes in Seen.`}</Text>
              <Button loading={busy} onClick={() => void setFollow(true)}>{`Follow ${name}`}</Button>
            </>
          )}
        </>
      )}
      {error ? <Notice tone="error">{error}</Notice> : null}
    </div>
  );
}
