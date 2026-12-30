/**
 * Activity (docs/product/11 screen 43; prototype v3 `activity`, pb7): "Needs you" first (unread asks), then
 * "Earlier", each newest first, including what was held back from the lock screen (B24). Above it, anything our
 * team hid or removed of yours, with the reason and one appeal (docs/product/06 G13).
 */
import { Button, Card, EmptyState, IconButton, Notice, radius, Sheet, space, TAP, Text, TextField, useTheme, type IconName } from "../me/kit";
import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { notSaved, sayError as messageFor } from "@/src/features/me/data/say";
import { pathFromLink } from "@/src/shell/links";
import { contextFor } from "@/src/features/ask/anywhere";
import { Screen } from "@/src/shell/Screen";
import { useApi, useSession } from "@/src/shell/Shell";
import { useB17 } from "../me/data/client";
import { useLoad } from "../me/data/load";
import { timesRemoved } from "../me/data/memory";
import { useOnce } from "../me/data/once";
import { addNew, readUpTo, useMore } from "../me/data/pages";
import { useSends } from "../me/data/sends";
import type { ActivityItem, Notice as ModNotice } from "../me/data/types";
import { isUuid, nav } from "../me/nav";
import { ago, LoadError, Loading, OpensSoon, STALE } from "../me/ui";
import { IconTile, List, Pressable, SwipeRow } from "@/src/ui";
import { splitActivity, tileFor } from "./kinds";

const ICONS: Array<[RegExp, IconName]> = [
  [/^take_|^review/, "pencil-simple-line"],
  [/^moderation/, "warning-circle"],
  [/booking|waitlist/, "storefront"],
  [/squareup|payment|money/, "device-mobile"],
  [/reminder|leave_now|nudge/, "timer"],
  [/^plan_|vote|pitch|invite|party/, "users-three"],
  [/new_|opening|thursday|alert|idea|deal/, "sparkle"],
  [/home_safe/, "moon-stars"],
];
export function iconFor(type: string): IconName {
  for (const [re, ic] of ICONS) if (re.test(type)) return ic;
  return "bell";
}

/** Where a notification's link opens: the shell's allow-list, plus B17's own Take links. */
export function hrefFor(url: string): string | null {
  const take = /^(?:tonightly|plansy):\/\/take\/([0-9a-f-]{36})(?:\/comments)?$/i.exec(url);
  if (take && isUuid(take[1])) return nav.take(take[1]!.toLowerCase());
  return pathFromLink(url);
}

/** Today, This week, Earlier (Nairobi days). */
export function bucket(iso: string, now: Date = new Date()): "Today" | "This week" | "Earlier" {
  const day = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Africa/Nairobi" });
  const t = new Date(iso);
  if (day(t) === day(now)) return "Today";
  return now.getTime() - t.getTime() < 7 * 86400_000 ? "This week" : "Earlier";
}

type Feed = { items: ActivityItem[]; nextBefore: string | null };
const joinFeed = (so: Feed, next: Feed): Feed => ({ items: addNew(so.items, next.items), nextBefore: next.nextBefore });
const COULD_NOT_MARK = "Some couldn't be marked read. Try again in a moment.";

/** The list's rows: a group's name, then its items, drawn as one card. */
type Line = { id: string; header: string; group: "needs" | "earlier" } | { id: string; item: ActivityItem; group: "needs" | "earlier"; first: boolean; last: boolean };

const NOTICE_TITLE: Record<ModNotice["action"], string> = {
  hide: "We hid something you posted",
  remove: "We removed something you posted",
  warn: "A warning about your posts",
  suspend: "Your account is paused",
};

export function ActivityScreen() {
  const router = useRouter();
  const b17 = useB17();
  const api = useApi();
  const c = useTheme().colors;
  const session = useSession();
  const signedIn = session.status === "signedIn";
  const page = (before?: string) => api.call("listActivity", { query: { limit: 30, before } });
  // Coming back reads as far as the list had been, so the person keeps their place.
  const feed = useLoad<Feed>((shown) => readUpTo(page, (p) => p.nextBefore, (p) => p.items.length, joinFeed, shown?.items.length ?? 0), "activity", signedIn, { onFocus: true, remember: true });
  const notices = useLoad(() => b17.call("listMyNotices"), "notices", signedIn, { onFocus: true, remember: true });
  const [error, setError] = useState<string | null>(null);
  const [moreError, setMoreError] = useState<string | null>(null);
  const [appeal, setAppeal] = useState<ModNotice | null>(null);
  const [appealText, setAppealText] = useState("");
  const [sending, setSending] = useState(false);
  const [appealError, setAppealError] = useState<string | null>(null);
  const once = useOnce();
  /** Marked read here, on the way to the server: shown read at once, back to unread if the API does not take it. */
  const reads = useSends("activity");

  const markRead = (item: ActivityItem, onFail: (e: unknown) => void) => {
    void reads.send(item.id, true, () => api.call("markNotificationOpened", { params: { notificationId: item.id } }), {
      ok: () => feed.write((d) => ({ ...d, items: d.items.map((x) => (x.id === item.id ? { ...x, opened: true } : x)) })),
      fail: onFail,
    });
  };
  const open = (item: ActivityItem) => {
    const href = hrefFor(item.url);
    if (!item.opened) {
      setError(null);
      markRead(item, (e) => setError(notSaved(e)));
    }
    if (href) router.push(href as never);
  };

  const cursor = feed.data?.nextBefore;
  const { more, loadMore, nearEnd } = useMore(cursor, async (before) => {
    setMoreError(null);
    const removed = timesRemoved();
    const next = await page(before);
    // A block or a deleted Take since this page was asked for: it may hold what was just taken away.
    if (timesRemoved() !== removed) return;
    // Only under the list it was read for: a refresh meanwhile may have moved the end, and the rows between would be missing.
    feed.setData((d) => (d?.nextBefore === before ? joinFeed(d, next) : d));
  }, (e) => setMoreError(messageFor(e)));

  const sendAppeal = () => once(async () => {
    if (!appeal || appealText.trim().length < 3) return;
    setSending(true);
    try {
      const { notice } = await b17.call("appealNotice", { params: { noticeId: appeal.id }, body: { text: appealText.trim() } });
      notices.setData((d) => (d ? { notices: d.notices.map((n) => (n.id === notice.id ? notice : n)) } : d));
      setAppeal(null);
      setAppealText("");
      setAppealError(null);
    } catch (e) {
      // Keep the sheet and the words; say what went wrong where the person is looking.
      setAppealError(messageFor(e));
    } finally {
      setSending(false);
    }
  });

  if (!signedIn) {
    return (
      <Screen testID="activity" tilly={contextFor("activity")}>
        <Text variant="title-1" heading style={{ marginTop: space[3] }}>Activity</Text>
        <EmptyState kind="no-plans" title="Nothing here yet." body="Sign in to see votes, plan updates and replies to your Takes." action="Sign in" onAction={() => router.push("/welcome")} />
      </Screen>
    );
  }

  const items = (feed.data?.items ?? []).map((i) => (reads.wanted.has(i.id) ? { ...i, opened: true } : i));
  // v3: what asks for an answer first, then everything else (pb7).
  const { needs, earlier } = splitActivity(items);
  const lines: Line[] = ([
    { group: "needs" as const, label: "Needs you", rows: needs },
    { group: "earlier" as const, label: "Earlier", rows: earlier },
  ]).flatMap((g) => (g.rows.length === 0 ? [] : [
    { id: `head-${g.group}`, header: g.label, group: g.group },
    ...g.rows.map((item, i) => ({ id: item.id, item, group: g.group, first: i === 0, last: i === g.rows.length - 1 })),
  ]));
  const unread = items.filter((i) => !i.opened);
  const markAll = () => {
    setError(null);
    for (const item of unread) markRead(item, () => setError(COULD_NOT_MARK));
  };
  const openNotices = (notices.data?.notices ?? []).filter((n) => n.appeal.state !== "overturned");

  const row = (line: Line) => {
    if ("header" in line) {
      return (
        <View testID={`activity-${line.group}`} style={{ paddingTop: line.group === "earlier" && needs.length ? space.section : space[0], paddingHorizontal: space[4], paddingBottom: space[2] }}>
          <Text variant="footnote" color="muted" heading>{line.header}</Text>
        </View>
      );
    }
    const it = line.item;
    const tile = tileFor(it.type);
    return (
      <View style={{ backgroundColor: c.card, overflow: "hidden", borderTopLeftRadius: line.first ? radius.md : 0, borderTopRightRadius: line.first ? radius.md : 0, borderBottomLeftRadius: line.last ? radius.md : 0, borderBottomRightRadius: line.last ? radius.md : 0 }}>
        {line.first ? null : <View aria-hidden style={{ height: 0.5, marginLeft: space[4] + 30 + space[3], backgroundColor: c.hair }} />}
        {/* A row is reused for other items: the key shuts a swipe that was left open. */}
        <SwipeRow key={it.id} actions={it.opened ? [] : [{ key: "read", label: "Read", icon: "check", tone: "primary", onPress: () => markRead(it, (e) => setError(notSaved(e))) }]}>
          <Pressable role={hrefFor(it.url) ? "link" : "button"} onPress={() => open(it)} testID={`activity-${it.id}`} feedback="row"
            aria-label={`${it.opened ? "" : "New. "}${it.title}. ${it.body}`}
            style={{ flexDirection: "row", gap: space[3], paddingVertical: space[3], paddingHorizontal: space[4], alignItems: "center", minHeight: TAP }}>
            <IconTile icon={tile.icon} color={tile.color} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text variant="body-lg" weight={it.opened ? 400 : 600}>{it.title}</Text>
              <Text variant="footnote" color="muted">{[it.body || null, ago(it.at)].filter(Boolean).join(" · ")}</Text>
            </View>
            {!it.opened ? <View aria-hidden style={{ width: space[2], height: space[2], borderRadius: radius.pill, backgroundColor: c.primary }} /> : null}
          </Pressable>
        </SwipeRow>
      </View>
    );
  };

  return (
    <Screen testID="activity" tilly={contextFor("activity")} bottom={error ? <Notice tone="error">{error}</Notice> : undefined} list={(scroller) => (
      <List {...scroller} testID="activity-list" data={lines} keyOf={(l) => l.id} renderItem={row} getItemType={(l) => ("header" in l ? "header" : "row")}
        onEndReached={nearEnd}
        ListFooterComponent={
          <View>
            {cursor ? <Button variant="secondary" loading={more} onPress={() => void loadMore()} style={{ marginTop: space[2] }}>Show more</Button> : null}
            {moreError ? <View style={{ marginTop: space[3] }}><Notice tone="error">{moreError}</Notice></View> : null}
          </View>
        } />
    )}>
      <View style={{ flexDirection: "row", alignItems: "center", marginTop: space[3] }}>
        <Text variant="title-1" heading style={{ flex: 1 }}>Activity</Text>
        {unread.length ? <Button variant="ghost" size="sm" onPress={markAll} testID="mark-read">Mark all read</Button> : null}
        <IconButton icon="sliders-horizontal" label="Notification settings" onPress={() => router.push(nav.settings("notifications") as never)} />
      </View>

      {openNotices.length ? (
        <View style={{ gap: space[3], marginTop: space[4] }} testID="notices">
          {openNotices.map((n) => (
            <Card key={n.id} flat style={{ padding: space[4], gap: space[1] }} testID={`notice-${n.id}`}>
              <Text variant="label">{NOTICE_TITLE[n.action]}</Text>
              <Text variant="body" color="text-2">{n.message}</Text>
              <Text variant="caption" color="muted">{ago(n.createdAt)}</Text>
              {n.appeal.state === "requested" ? <Text variant="caption" color="text-2">You appealed. A different person on our team will look again.</Text> : null}
              {n.appeal.state === "upheld" ? <Text variant="caption" color="text-2">We looked again and kept our decision.</Text> : null}
              {n.appeal.state === "closed" ? <Text variant="caption" color="text-2">This appeal is closed: a later decision replaced this one.</Text> : null}
              {n.appeal.state === "none" && !n.appeal.canAppeal ? <Text variant="caption" color="text-2">The time to appeal this has passed.</Text> : null}
              {n.appeal.canAppeal ? (
                <Button variant="secondary" size="sm" style={{ alignSelf: "flex-start" }} onPress={() => setAppeal(n)} testID={`appeal-${n.id}`}>Appeal</Button>
              ) : null}
            </Card>
          ))}
        </View>
      ) : null}
      {notices.error && !notices.data ? (
        <View style={{ marginTop: space[3], gap: space[2] }}>
          <Notice tone="error">{notices.error}</Notice>
          {/* When the list failed too, its own "Try again" below reads both. */}
          {feed.error && !feed.data ? null : <Button variant="secondary" size="sm" style={{ alignSelf: "flex-start" }} onPress={() => void notices.reload()} testID="notices-retry">Try again</Button>}
        </View>
      ) : null}

      <View style={{ marginTop: space[4] }}>
        {feed.error && feed.data ? <Notice tone="dusk">{STALE}</Notice> : null}
        {feed.loading ? <Loading /> : feed.notServed ? <OpensSoon what="Activity" still="Plan updates still reach you as notifications." /> : feed.error && !feed.data ? <LoadError message={feed.error} onRetry={() => { void feed.reload(); void notices.reload(); }} /> :
          items.length === 0 ? (
            <EmptyState kind="no-plans" title="Nothing needs you" body="Invites, votes and plan updates show up here." action="Start a plan" onAction={() => router.push("/plans")} />
          ) : null}
      </View>

      <Sheet open={!!appeal} title="Appeal this decision" onClose={() => { setAppeal(null); setAppealError(null); }}>
        <View style={{ gap: space[3] }}>
          {appealError ? <Notice tone="error">{appealError}</Notice> : null}
          <Text variant="body" color="text-2">Tell us why you think we got it wrong. You can appeal once; a different person decides.</Text>
          <TextField label="Your appeal" value={appealText} onChangeText={setAppealText} multiline maxLength={1000} testID="appeal-text" />
          <Button full disabled={appealText.trim().length < 3} loading={sending} onPress={() => void sendAppeal()} testID="appeal-send">Send appeal</Button>
        </View>
      </Sheet>
    </Screen>
  );
}
