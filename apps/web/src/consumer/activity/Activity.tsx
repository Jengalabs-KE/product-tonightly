"use client";
// Activity on the web (docs/product/11 screen 43; prototype v3 `activity`), with the phone's content and states:
// anything our team hid or removed of yours, with one appeal; "Needs you" then "Earlier", each newest first; mark
// one or all read; show more; loading, opens soon, failed with Try again, and nothing at all.
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { splitActivity, tileFor } from "@tonightly/contracts";
import { EmptyState, IconTile, ListGroup, LoadingState, Text } from "@tonightly/ui-web/v2";
import { API_URL } from "../lib/config";
import { deviceId, errorText, useSession } from "../session/SessionProvider";
import { ActionButton, Heading, Notice, Sheet } from "../plan/kit";
import {
  activityAgo, addPage, appealLine, markAllRead, noticeCalls, NOTICE_TITLE, notServed, openNotices, PAGE, setOpened, webHref,
  type ActivityItem, type Feed, type ModNotice,
} from "./model";

type Status = "loading" | "ready" | "not-served" | "failed";

/** `initial` draws the page without the API (tests and the screenshot script); pages never pass it. */
export function Activity({ initial }: { initial?: { status?: Status; feed?: Feed; notices?: ModNotice[]; error?: string } } = {}) {
  const { api, getToken } = useSession();
  const router = useRouter();
  const [status, setStatus] = useState<Status>(initial?.status ?? "loading");
  const [feed, setFeed] = useState<Feed | null>(initial?.feed ?? null);
  const [loadError, setLoadError] = useState<string | null>(initial?.error ?? null);
  const [notices, setNotices] = useState<ModNotice[]>(initial?.notices ?? []);
  const [noticesError, setNoticesError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const [appeal, setAppeal] = useState<ModNotice | null>(null);
  const [appealText, setAppealText] = useState("");
  const [sending, setSending] = useState(false);
  const [appealError, setAppealError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const calls = useMemo(() => noticeCalls(API_URL, getToken, typeof window === "undefined" ? undefined : deviceId()), [getToken]);

  useEffect(() => {
    let gone = false;
    api.call("listActivity", { query: { limit: PAGE } }).then(
      (r) => { if (!gone) { setFeed(r); setStatus("ready"); } },
      (e) => {
        if (gone) return;
        if (notServed(e)) return setStatus("not-served");
        setLoadError(errorText(e));
        setStatus("failed");
      },
    );
    calls.list().then(
      (r) => { if (!gone) { setNotices(r.notices); setNoticesError(null); } },
      (e) => { if (!gone && !notServed(e)) setNoticesError(errorText(e)); },
    );
    return () => { gone = true; };
  }, [api, calls, attempt]);

  const retry = () => {
    setStatus("loading");
    setLoadError(null);
    setAttempt((n) => n + 1);
  };

  const open = useCallback((item: ActivityItem) => {
    if (item.opened) return;
    const ids = new Set([item.id]);
    // Shown read at once; back to unread if the API did not take it.
    setFeed((f) => (f ? setOpened(f, ids, true) : f));
    void api.call("markNotificationOpened", { params: { notificationId: item.id } }).catch(() => setFeed((f) => (f ? setOpened(f, ids, false) : f)));
  }, [api]);

  const items = feed?.items ?? [];
  const unread = items.filter((i) => !i.opened);
  const markAll = async () => {
    const { done, failed } = await markAllRead(api, items);
    setFeed((f) => (f ? setOpened(f, done, true) : f));
    if (failed) setError("Some couldn't be marked read. Try again in a moment.");
  };

  const loadMore = async () => {
    const before = feed?.nextBefore;
    if (!before) return;
    setMore(true);
    try {
      const next = await api.call("listActivity", { query: { before, limit: PAGE } });
      setFeed((f) => (f ? addPage(f, next) : next));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setMore(false);
    }
  };

  const closeAppeal = () => { setAppeal(null); setAppealError(null); };
  const sendAppeal = async () => {
    if (!appeal || sending || appealText.trim().length < 3) return;
    setSending(true);
    try {
      const { notice } = await calls.appeal(appeal.id, appealText.trim());
      setNotices((l) => l.map((n) => (n.id === notice.id ? notice : n)));
      setAppealText("");
      closeAppeal();
    } catch (e) {
      // Keep the sheet and the words; say what went wrong where the person is looking.
      setAppealError(errorText(e));
    } finally {
      setSending(false);
    }
  };

  const { needs, earlier } = splitActivity(items);
  const groups = [
    { id: "needs", label: "Needs you", rows: needs },
    { id: "earlier", label: "Earlier", rows: earlier },
  ].filter((g) => g.rows.length > 0);
  const shownNotices = openNotices(notices);

  return (
    <div className="plw-page plw-narrow" data-testid="activity">
      <div className="plw-titlebar">
        <Heading level={1} variant="large-title">Activity</Heading>
        {unread.length ? <ActionButton kind="plain" size="sm" onClick={() => void markAll()}>Mark all read</ActionButton> : null}
      </div>

      {shownNotices.map((n) => (
        <article key={n.id} className="plw-card" data-testid={`notice-${n.id}`}>
          <Heading variant="headline">{NOTICE_TITLE[n.action]}</Heading>
          <Text variant="body" color="2" as="p">{n.message}</Text>
          <Text variant="footnote" color="muted" as="p">{activityAgo(n.createdAt)}</Text>
          {appealLine(n.appeal) ? <Text variant="footnote" color="2" as="p">{appealLine(n.appeal)}</Text> : null}
          {n.appeal.canAppeal ? <div className="plw-card-body"><ActionButton kind="tinted" size="sm" onClick={() => setAppeal(n)}>Appeal</ActionButton></div> : null}
        </article>
      ))}

      {status === "loading" ? (
        <LoadingState label="Loading" />
      ) : status === "not-served" ? (
        <Notice>Activity opens soon. Plan updates still reach you as notifications.</Notice>
      ) : status === "failed" ? (
        <>
          <Notice tone="error">{loadError}</Notice>
          <div className="plw-card-actions"><ActionButton kind="tinted" size="sm" onClick={retry}>Try again</ActionButton></div>
        </>
      ) : items.length === 0 ? (
        <EmptyState title="Nothing needs you" body="Invites, votes and plan updates show up here." action="Start a plan" onAction={() => router.push("/plans")} icon="calendar-check" />
      ) : (
        groups.map((g) => (
          <section key={g.id} data-testid={`activity-${g.id}`} aria-label={g.label}>
            <ListGroup header={g.label} lead>
              {g.rows.map((it) => <Row key={it.id} item={it} onOpen={open} />)}
            </ListGroup>
          </section>
        ))
      )}
      {feed?.nextBefore ? <div className="plw-card-actions"><ActionButton kind="tinted" loading={more} onClick={() => void loadMore()}>Show more</ActionButton></div> : null}
      {noticesError ? <Notice tone="error">{noticesError}</Notice> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}

      <Sheet open={!!appeal} title="Appeal this decision" onClose={closeAppeal}>
        <form className="plw-stack" onSubmit={(e) => { e.preventDefault(); void sendAppeal(); }}>
          {appealError ? <Notice tone="error">{appealError}</Notice> : null}
          <Text variant="body" color="2" as="p">Tell us why you think we got it wrong. You can appeal once; a different person decides.</Text>
          <label className="plw-label t-overline" htmlFor="appeal-text">Your appeal</label>
          <textarea id="appeal-text" className="plw-select t-body-lg" rows={4} maxLength={1000} value={appealText} onChange={(e) => setAppealText(e.target.value)} />
          <ActionButton type="submit" full loading={sending} disabled={appealText.trim().length < 3}>Send appeal</ActionButton>
        </form>
      </Sheet>
    </div>
  );
}

/** One item: a link when it opens a page here, else a button that only marks it read. */
function Row({ item, onOpen }: { item: ActivityItem; onOpen: (i: ActivityItem) => void }) {
  const tile = tileFor(item.type);
  const href = webHref(item.url);
  const label = `${item.opened ? "" : "New. "}${item.title}. ${item.body}`;
  const inner = (
    <>
      <IconTile icon={tile.icon} color={tile.color} />
      <span className="tt">
        <span className={item.opened ? "t-body-lg" : "t-body-lg plw-strong"}>{item.title}</span>
        <span className="t-footnote c-muted">{[item.body || null, activityAgo(item.at)].filter(Boolean).join(" · ")}</span>
      </span>
      {!item.opened ? <span className="plw-unread" aria-hidden /> : null}
    </>
  );
  return href
    ? <Link href={href} className="li3" aria-label={label} onClick={() => onOpen(item)}>{inner}</Link>
    : <button type="button" className="li3" aria-label={label} onClick={() => onOpen(item)}>{inner}</button>;
}
