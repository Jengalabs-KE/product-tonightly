/**
 * Activity (docs/product/11 screen 43; prototype "Notifications"): everything Plansy told you,
 * newest first, including what was held back from the lock screen (B24). Above it, anything our
 * team hid or removed of yours, with the reason and one appeal (docs/product/06 G13).
 */
import { Button, Card, EmptyState, Icon, IconButton, Notice, radius, Sheet, space, TAP, Text, TextField, useTheme, type IconName } from "../me/kit";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { sayError as messageFor } from "@/src/features/me/data/say";
import { pathFromLink } from "@/src/shell/links";
import { contextFor } from "@/src/features/ask/anywhere";
import { Screen } from "@/src/shell/Screen";
import { useApi, useSession } from "@/src/shell/Shell";
import { useB17 } from "../me/data/client";
import { useLoad } from "../me/data/load";
import { useOnce } from "../me/data/once";
import type { ActivityItem, Notice as ModNotice } from "../me/data/types";
import { isUuid, nav } from "../me/nav";
import { ago, OpensSoon } from "../me/ui";
import { TabEmpty, TabError, TabLoading, TabStale, tabState } from "../states";
import { useOffline } from "@/src/shell/OfflineBanner";
import { useSavedAt } from "@/src/shell/savedAt";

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
  const feed = useLoad(() => api.call("listActivity", { query: { limit: 30 } }), "activity", signedIn, { onFocus: true });
  const notices = useLoad(() => b17.call("listMyNotices"), "notices", signedIn, { onFocus: true });
  const [more, setMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [appeal, setAppeal] = useState<ModNotice | null>(null);
  const [appealText, setAppealText] = useState("");
  const [sending, setSending] = useState(false);
  const [appealError, setAppealError] = useState<string | null>(null);
  const once = useOnce();
  const offline = useOffline();
  const savedAt = useSavedAt();

  const open = async (item: ActivityItem) => {
    const href = hrefFor(item.url);
    if (!item.opened) {
      const mark = (opened: boolean) => feed.setData((d) => (d ? { ...d, items: d.items.map((x) => (x.id === item.id ? { ...x, opened } : x)) } : d));
      mark(true);
      // Shown read at once; back to unread if the API did not take it.
      void api.call("markNotificationOpened", { params: { notificationId: item.id } }).catch(() => mark(false));
    }
    if (href) router.push(href as never);
  };

  const loadMore = async () => {
    const before = feed.data?.nextBefore;
    if (!before) return;
    setMore(true);
    try {
      const next = await api.call("listActivity", { query: { before, limit: 30 } });
      feed.setData((d) => (d ? { items: [...d.items, ...next.items.filter((x) => !d.items.some((y) => y.id === x.id))], nextBefore: next.nextBefore } : next));
    } catch (e) {
      setError(messageFor(e));
    } finally {
      setMore(false);
    }
  };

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

  const items = feed.data?.items ?? [];
  const groups: Array<[string, ActivityItem[]]> = [];
  for (const it of items) {
    const b = bucket(it.at);
    const last = groups[groups.length - 1];
    if (last && last[0] === b) last[1].push(it);
    else groups.push([b, [it]]);
  }
  const unread = items.filter((i) => !i.opened);
  const state = tabState({ loading: feed.loading, hasData: !!feed.data, empty: items.length === 0, error: !!feed.error, offline });
  const markAll = async () => {
    const done = new Set<string>();
    await Promise.all(unread.map((i) => api.call("markNotificationOpened", { params: { notificationId: i.id } }).then(() => done.add(i.id), () => undefined)));
    // Only what the API took is shown as read; anything that failed stays unread.
    feed.setData((d) => (d ? { ...d, items: d.items.map((x) => (done.has(x.id) ? { ...x, opened: true } : x)) } : d));
    if (done.size < unread.length) setError("Some couldn't be marked read. Try again in a moment.");
  };
  const openNotices = (notices.data?.notices ?? []).filter((n) => n.appeal.state !== "overturned");

  return (
    <Screen testID="activity" tilly={contextFor("activity")}>
      <View style={{ flexDirection: "row", alignItems: "center", marginTop: space[3] }}>
        <Text variant="title-1" heading style={{ flex: 1 }}>Activity</Text>
        {unread.length ? <Button variant="ghost" size="sm" onPress={() => void markAll()} testID="mark-read">Mark all read</Button> : null}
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

      <View style={{ marginTop: space[4] }}>
        {/* The shared tab states (features/states): a list on screen stays, with one line when it is old. */}
        {feed.notServed ? <OpensSoon what="Activity" still="Plan updates still reach you as notifications." /> :
          state === "loading" ? <TabLoading tab="activity" /> :
          state === "offline" || state === "error" ? <TabError tab="activity" offline={offline} message={feed.error} onRetry={() => void feed.reload()} /> :
          state === "empty" || (state === "stale" && items.length === 0) ? (
            <>
              {state === "stale" ? <TabStale tab="activity" offline={offline} savedAt={offline ? savedAt : null} onRetry={() => void feed.reload()} /> : null}
              <TabEmpty tab="activity" onAction={() => router.push("/plans")} />
            </>
          ) : [state === "stale" ? <View key="stale" style={{ marginBottom: space[2] }}><TabStale tab="activity" offline={offline} savedAt={offline ? savedAt : null} onRetry={() => void feed.reload()} /></View> : null, ...groups.map(([label, rows]) => (
            <View key={label} style={{ marginBottom: space[2] }}>
              <Text variant="footnote" color="muted" weight={600} heading style={{ marginTop: space[3], marginBottom: space[2], marginHorizontal: space[1] }}>{label}</Text>
              <Card flat style={{ paddingHorizontal: space[4] }}>
              {rows.map((it, i) => (
                <Pressable key={it.id} role={hrefFor(it.url) ? "link" : undefined} onPress={() => void open(it)} testID={`activity-${it.id}`}
                  aria-label={`${it.opened ? "" : "New. "}${it.title}. ${it.body}`}
                  style={({ pressed }) => [{ flexDirection: "row", gap: space[3], paddingVertical: space[3], alignItems: "flex-start", minHeight: TAP, borderBottomWidth: i === rows.length - 1 ? 0 : 0.5, borderBottomColor: c.hair }, pressed && { opacity: 0.7 }]}>
                  <View style={{ width: space[10], height: space[10], borderRadius: radius.pill, backgroundColor: c["primary-soft"], alignItems: "center", justifyContent: "center" }}>
                    <Icon name={iconFor(it.type)} size={20} color={c["primary-text"]} weight="fill" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text variant="body-lg"><Text variant="body-lg" weight={600}>{it.title}</Text>{it.body ? ` ${it.body}` : ""}</Text>
                    <Text variant="caption" color="muted" style={{ marginTop: space[1] }}>{ago(it.at)}</Text>
                  </View>
                  {!it.opened ? <View aria-hidden style={{ width: space[2], height: space[2], borderRadius: radius.pill, backgroundColor: c.primary, marginTop: space[2] }} /> : null}
                </Pressable>
              ))}
              </Card>
            </View>
          ))]}
        {feed.data?.nextBefore ? <Button variant="secondary" loading={more} onPress={() => void loadMore()} style={{ marginTop: space[2] }}>Show more</Button> : null}
        {notices.error ? <View style={{ marginTop: space[3] }}><Notice tone="error">{notices.error}</Notice></View> : null}
        {error ? <View style={{ marginTop: space[3] }}><Notice tone="error">{error}</Notice></View> : null}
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
