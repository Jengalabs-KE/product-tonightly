/**
 * The Me tab (prototype v2 "me"; docs/product/11 F-9 and screens 40 to 42): a large title, a profile
 * card (who you are, your numbers), then grouped rows: Seen, Your Takes, Saved places, Lists, Crews
 * and About me. Takes, Saved places and Lists open as pages of their own, pushed over Me, so coming back finds Me where
 * it was. Settings and privacy sit behind the top-right button. Stamps, badges and an area line wait for data the app
 * does not hold yet.
 */
import { Avatar, Button, Chip, EmptyState, Icon, IconButton, Notice, radius, Sheet, space, Stars, TAP, Text, TextField, Thumb, useTheme } from "./kit";
import { Redirect, useRouter } from "expo-router";
import { useState, type ReactNode } from "react";
import { Share, View } from "react-native";
import { IconTile, List, ListGroup, ListRow, Pressable, SwipeRow } from "@/src/ui";
import { THEME_LABEL } from "../settings/AppearancePage";
import { useThemeChoice } from "../settings/appearance";
import { setLowData, useLowData } from "../settings/lowData";
import { notSaved, sayError as messageFor } from "@/src/features/me/data/say";
import { Screen } from "@/src/shell/Screen";
import { useAnalytics, useApi, useSession } from "@/src/shell/Shell";
import { useB17 } from "./data/client";
import { useLoad } from "./data/load";
import { timesRemoved } from "./data/memory";
import { addNew, readUpTo, useMore } from "./data/pages";
import { useSends } from "./data/sends";
import { tapTake } from "./data/tapped";
import type { Take, TakeList } from "./data/types";
import { saveStore } from "../explore/hub/saves";
import { targetOf, useTargetNames, type TargetRef } from "./data/names";
import { NoAccountMe } from "@/src/features/onboarding/NoAccountMe";
import { nav, type MineList } from "./nav";
import { plusNav } from "../plus";
import { ago, LoadError, Loading, OpensSoon, Row, STALE } from "./ui";

export const PERSONA_LABEL: Record<string, string> = {
  student: "Student", young_professional: "Professional", founder_exec: "Founder", family: "Family", visitor: "Visiting Nairobi",
};

/** "street-food" → "Street food". */
export function humanise(slug: string | null | undefined): string | null {
  if (!slug) return null;
  const t = slug.replace(/[-_]+/g, " ").trim();
  return t ? t[0]!.toUpperCase() + t.slice(1) : null;
}

export function MeProfile() {
  const router = useRouter();
  const api = useApi();
  const session = useSession();
  const me = session.status === "signedIn" ? session.user : null;
  const member = me?.kind === "member";
  const b17 = useB17();
  const c = useTheme().colors;
  const theme = useThemeChoice();
  const lowData = useLowData();
  // Real counts only: one that fails shows "–", never a made-up number (pb6). Each is read again every
  // time Me is shown, so a save, a Take or a Group made or removed elsewhere is counted.
  const saves = useLoad(() => api.call("listSaves", { query: { things: "1" } }), "saves", !!me, { onFocus: true, remember: true });
  const crews = useLoad(() => api.call("listCrews"), "crews", !!me, { onFocus: true, remember: true });
  const myTakes = useLoad(() => b17.call("listMyTakes", { query: { limit: 30 } }), "my-takes", !!me, { onFocus: true, remember: true });
  const saveCount = countOf(saves, (d) => [d.saves.length, false]);
  const crewCount = countOf(crews, (d) => [d.crews.length, false]);
  const takeCount = countOf(myTakes, (d) => [d.takes.length, d.nextBefore !== null]);
  // No-account mode (pb2, prototype v3 `no-account-me`): what is kept on this phone, and the way in.
  if (!me) return <NoAccountMe />;

  const name = me.firstName ?? (me.handle ? `@${me.handle}` : "You");
  const joined = new Date(me.createdAt).toLocaleDateString("en-KE", { month: "short", year: "numeric", timeZone: "Africa/Nairobi" });

  const takesLine = takeCount.value === undefined || takeCount.value === "–" ? null : `${takeCount.value} ${takeCount.value === "1" ? "Take" : "Takes"}`;
  const go = (href: string) => () => router.push(href as never);

  return (
    <Screen testID="me" padded={false}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: space[1], paddingHorizontal: space.gutter }}>
        <Text variant="large-title" heading>Me</Text>
        <IconButton icon="export" label="Share Plansy" onPress={() => void Share.share({ message: SHARE_LINE }).catch(() => undefined)} />
      </View>

      <View style={{ gap: space.section, marginTop: space[3] }}>
        <ListGroup>
          <Pressable testID="me-card" role="button" aria-label={[name, takesLine, "Your Takes"].filter(Boolean).join(", ")} onPress={go(nav.mine("takes"))} feedback="row"
            style={{ flexDirection: "row", alignItems: "center", gap: space[3], padding: space[4], minHeight: TAP }}>
            <Avatar name={name} size={space[12]} decorative />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text variant="title-3" heading testID="me-name">{name}</Text>
              <Text variant="footnote" color="muted">{[takesLine, `Joined ${joined}`].filter(Boolean).join(" · ")}</Text>
            </View>
            <Icon name="caret-right" size={17} color={c["control-edge"]} />
          </Pressable>
        </ListGroup>
        {!me.firstName ? (
          <View style={{ paddingHorizontal: space.gutter }}>
            <Button variant="ghost" size="xs" icon="pencil-simple-line" onPress={go(nav.settings("account"))}>Add your name</Button>
          </View>
        ) : null}

        <ListGroup lead>
          <ListRow testID="open-spots" title="Want to go" value={saveCount.value} lead={<IconTile icon="bookmark-simple" />} accessory="chevron" onPress={go(nav.mine("spots"))} />
          <ListRow testID="open-lists" title="Lists" lead={<IconTile icon="flag-banner" color="accent" />} accessory="chevron" onPress={go(nav.mine("lists"))} />
          <ListRow testID="open-takes" title="Your Takes" value={takeCount.value} lead={<IconTile icon="pencil-simple-line" color="warning" />} accessory="chevron" onPress={go(nav.mine("takes"))} />
          <ListRow testID="open-crews" title="Groups" value={crewCount.value} lead={<IconTile icon="users-three" color="switch-on" />} accessory="chevron" onPress={go(nav.crews())} />
          <ListRow testID="open-takes-feed" title="Takes" subtitle="From friends, near you and your own" lead={<IconTile icon="chat-circle-text" color="accent" />} accessory="chevron" onPress={go(nav.takesFeed())} />
          <ListRow testID="open-seen" title="Seen" subtitle="Your friends' Takes" lead={<IconTile icon="eyes" color="text-muted" />} accessory="chevron" onPress={go(nav.seen())} />
        </ListGroup>

        <ListGroup header="Settings" lead>
          <ListRow testID="me-appearance" title="Appearance" value={THEME_LABEL[theme]} lead={<IconTile icon="moon-stars" color="text-muted" />} accessory="chevron" onPress={go(nav.settings("appearance"))} />
          <ListRow testID="me-low-data" title="Low data" subtitle="No photos until you tap; art stays" lead={<IconTile icon="wifi-slash" color="switch-on" />} toggle={{ checked: lowData, onChange: (v) => void setLowData(v) }} />
          <ListRow testID="me-interests" title="Interests" lead={<IconTile icon="sparkle" color="accent" />} accessory="chevron" onPress={go(nav.settings("interests"))} />
          <ListRow testID="me-food" title="Food needs" lead={<IconTile icon="fork-knife" color="warning" />} accessory="chevron" onPress={go(nav.settings("food"))} />
          <ListRow testID="me-limits" title="Spending and travel" lead={<IconTile icon="map-pin" color="accent" />} accessory="chevron" onPress={go(nav.settings("limits"))} />
          <ListRow testID="me-privacy" title="Privacy and consents" lead={<IconTile icon="lock-simple" />} accessory="chevron" onPress={go(nav.settings("consents"))} />
          <ListRow testID="me-notifications" title="Notifications" lead={<IconTile icon="bell" color="error" />} accessory="chevron" onPress={go(nav.settings("notifications"))} />
        </ListGroup>

        <ListGroup header="Account" lead>
          <ListRow testID="open-plansy-plan" title="Plansy plan" subtitle="Free" lead={<IconTile icon="crown-simple" color="accent" />} accessory="chevron" onPress={go(plusNav.plan())} />
          <ListRow testID="edit-profile" title="Name and profile" lead={<IconTile icon="user-circle" />} accessory="chevron" onPress={go(nav.settings("account"))} />
          {member ? [
              <ListRow key="following" testID="open-following" title="Following" lead={<IconTile icon="users-three" color="accent" />} accessory="chevron" onPress={go(nav.people("following"))} />,
              <ListRow key="followers" testID="open-followers" title="Followers" lead={<IconTile icon="users" color="accent" />} accessory="chevron" onPress={go(nav.people("followers"))} />,
            ] : null}
          <ListRow testID="open-settings" title="Your data, sign out and more" subtitle="Download or delete your data, signed-in phones" lead={<IconTile icon="seal-check" color="text-muted" />} accessory="chevron" onPress={go(nav.settings())} />
        </ListGroup>
      </View>
    </Screen>
  );
}

const SHARE_LINE = "I plan nights out with friends on Plansy.";

/** A count for a row: the number (with "+" when there are more pages), "–" when it failed, nothing while loading. */
export function countOf<T>(l: { data: T | null | undefined; error: string | null; notServed: boolean; loading: boolean }, n: (d: T) => [number, boolean]): { value: string | undefined } {
  // A read that failed shows "–", not the number from before it.
  if (l.data && !l.error) {
    const [count, more] = n(l.data);
    return { value: more ? `${count}+` : String(count) };
  }
  if (l.error || l.notServed) return { value: "–" };
  return { value: undefined };
}

const VIEW_TITLE: Record<MineList, string> = { takes: "Your Takes", spots: "Saved places", lists: "Lists" };

/** One of your three lists, on a page of its own over Me. */
export function Mine({ list }: { list: MineList }) {
  const session = useSession();
  if (session.status !== "signedIn") return <Redirect href="/me" />;
  return list === "takes" ? <MyTakes /> : <Spots asLists={list === "lists"} />;
}

function MineHeader({ list }: { list: MineList }) {
  const router = useRouter();
  return (
    <View style={{ marginTop: space[1], marginBottom: space[3] }}>
      <View style={{ flexDirection: "row", alignItems: "center", minHeight: TAP }}>
        <IconButton icon="caret-left" label="Back to Me" onPress={() => (router.canGoBack() ? router.back() : router.replace("/me"))} />
      </View>
      <Text variant="title-1" heading style={{ marginTop: space[1] }}>{VIEW_TITLE[list]}</Text>
    </View>
  );
}

/** One card drawn as rows of a list: round corners at its two ends, a hairline between rows. */
function Piece({ first, last, children }: { first: boolean; last: boolean; children: ReactNode }) {
  const c = useTheme().colors;
  return (
    <View style={{ backgroundColor: c.card, overflow: "hidden", borderTopLeftRadius: first ? radius.lg : 0, borderTopRightRadius: first ? radius.lg : 0, borderBottomLeftRadius: last ? radius.lg : 0, borderBottomRightRadius: last ? radius.lg : 0 }}>
      {first ? null : <View aria-hidden style={{ height: 0.5, marginLeft: space[4], backgroundColor: c.hair }} />}
      {children}
    </View>
  );
}

const joinTakes = (so: TakeList, next: TakeList): TakeList => ({ takes: addNew(so.takes, next.takes), nextBefore: next.nextBefore });

/** Your Takes, newest first, hidden and removed ones included (only you see those). */
function MyTakes() {
  const router = useRouter();
  const b17 = useB17();
  const page = (before?: string) => b17.call("listMyTakes", { query: { limit: 30, before } });
  // Coming back reads as far as the list had been, so the person keeps their place.
  const list = useLoad<TakeList>((shown) => readUpTo(page, (p) => p.nextBefore, (p) => p.takes.length, joinTakes, shown?.takes.length ?? 0), "my-takes-all", true, { onFocus: true, remember: true });
  const takes = list.data?.takes ?? [];
  const names = useTargetNames(takes.map(targetOf));
  const [error, setError] = useState<string | null>(null);
  const cursor = list.data?.nextBefore;
  const { more, loadMore, nearEnd } = useMore(cursor, async (before) => {
    setError(null);
    const removed = timesRemoved();
    const next = await page(before);
    // A block or a deleted Take since this page was asked for: it may hold what was just taken away.
    if (timesRemoved() !== removed) return;
    // Only under the list it was read for: a refresh meanwhile may have moved the end, and the rows between would be missing.
    list.setData((d) => (d?.nextBefore === before ? joinTakes(d, next) : d));
  }, (e) => setError(messageFor(e)));

  const row = (t: Take, i: number) => {
    const info = names.get(`${targetOf(t).kind}:${targetOf(t).id}`);
    return (
      <Piece first={i === 0} last={i === takes.length - 1}>
        <Pressable role="link" feedback="row" onPress={() => { tapTake(t); router.push(nav.take(t.id) as never); }} aria-label={`${info?.name ?? "Your Take"}, ${t.overall} stars`} testID={`my-take-${t.id}`}
          style={{ flexDirection: "row", gap: space[3], alignItems: "center", paddingVertical: space[3], paddingHorizontal: space[4] }}>
          <Thumb />
          <View style={{ flex: 1 }}>
            <Text variant="label" truncate>{info?.name ?? (t.target.kind === "place" ? "A place" : "An event")}</Text>
            <Text variant="caption" color="muted">{[ago(t.createdAt), t.status !== "live" ? (t.status === "removed" ? "Removed" : "Hidden while we check it") : null].filter(Boolean).join(" · ")}</Text>
          </View>
          <Stars value={t.overall} />
        </Pressable>
      </Piece>
    );
  };

  return (
    <Screen testID="me-takes" list={(scroller) => (
      <List {...scroller} testID="my-takes-list" data={list.notServed ? [] : takes} keyOf={(t) => t.id} renderItem={row} onEndReached={nearEnd}
        ListFooterComponent={
          <View style={{ gap: space[3], marginTop: space[3] }}>
            {cursor ? <Button variant="secondary" size="sm" loading={more} onPress={() => void loadMore()}>Show more</Button> : null}
            {error ? <Notice tone="error">{error}</Notice> : null}
          </View>
        } />
    )}>
      <MineHeader list="takes" />
      {list.error && list.data ? <Notice tone="dusk">{STALE}</Notice> : null}
      {list.loading ? <Loading /> : list.notServed ? <OpensSoon plural what="Takes" /> : list.error && !list.data ? <LoadError message={list.error} onRetry={() => void list.reload()} /> :
        list.data && !takes.length ? (
          <EmptyState kind="quiet-feed" title="No Takes yet." body="After a night out, tell your friends how it was. It takes 20 seconds." action="Find a place" onAction={() => router.push("/explore")} />
        ) : null}
    </Screen>
  );
}

const SAVED_FALLBACK: Record<TargetRef["kind"], string> = { place: "A place", event: "An event", activity: "A thing to do" };
/** What a saved row points at. */
const savedRef = (s: { placeId: string | null; eventId: string | null; activityId?: string | null }): TargetRef =>
  s.placeId ? { kind: "place", id: s.placeId } : s.eventId ? { kind: "event", id: s.eventId } : { kind: "activity", id: s.activityId! };
const savedTarget = (ref: TargetRef) => (ref.kind === "place" ? { placeId: ref.id } : ref.kind === "event" ? { eventId: ref.id } : { activityId: ref.id });

/** Saved places, events and things to do; as Lists, grouped by folder, with "Move to a list". */
function Spots({ asLists }: { asLists?: boolean }) {
  const router = useRouter();
  const api = useApi();
  const session = useSession();
  const analytics = useAnalytics();
  const saves = useLoad(() => api.call("listSaves", { query: { things: "1" } }), "saves", true, { onFocus: true, remember: true });
  /** Removals on their way: gone from the page at once, back with a line if the server says no. */
  const removing = useSends("saves");
  const all = (saves.data?.saves ?? []).filter((s) => !removing.wanted.has(s.id));
  const names = useTargetNames(all.map(savedRef));
  const [moving, setMoving] = useState<(typeof all)[number] | null>(null);
  const [folder, setFolder] = useState("");
  const [error, setError] = useState<string | null>(null);

  const unsave = (id: string, ref: TargetRef) => {
    setError(null);
    // The heart goes off with the row, on every screen.
    saveStore.forget(savedTarget(ref));
    void removing.send(id, true, () => api.call("deleteSave", { params: { saveId: id } }), {
      ok: () => saves.write((d) => ({ saves: d.saves.filter((s) => s.id !== id) })),
      fail: (e) => {
        setError(notSaved(e));
        // It is still saved: read the hearts again.
        if (session.status === "signedIn") void saveStore.reload(api, session.user.id);
      },
    });
  };
  const move = async () => {
    const f = folder.replace(/\s+/g, " ").trim();
    if (!moving || !f) return;
    setError(null);
    try {
      const { save } = await api.call("createSave", { body: { ...savedTarget(savedRef(moving)), folder: f } });
      saves.setData((d) => (d ? { saves: d.saves.map((s) => (s.id === save.id ? save : s)) } : d));
      if (!all.some((s) => s.folder === f)) analytics.track("list_created", { is_public: false });
      setMoving(null);
      setFolder("");
    } catch (e) {
      setError(notSaved(e));
    }
  };

  const groups = new Map<string, typeof all>();
  for (const s of all) {
    const k = asLists ? s.folder ?? "" : "";
    groups.set(k, [...(groups.get(k) ?? []), s]);
  }
  const ordered = [...groups.entries()].sort(([a], [b]) => (a === "" ? 1 : b === "" ? -1 : a.localeCompare(b)));
  const folders = [...new Set(all.map((s) => s.folder).filter((f): f is string => !!f))];
  type Line = { id: string; title: string } | { id: string; s: (typeof all)[number]; first: boolean; last: boolean };
  const lines: Line[] = ordered.flatMap(([f, rows]) => [
    ...(asLists ? [{ id: `list-${f}`, title: f || "Not in a list" }] : []),
    ...rows.map((s, i) => ({ id: s.id, s, first: i === 0, last: i === rows.length - 1 })),
  ]);

  const row = (line: Line) => {
    if ("title" in line) {
      return <Text variant="footnote" color="muted" weight={600} heading style={{ marginTop: space.section, marginBottom: space[2], marginHorizontal: space[1] }}>{line.title}</Text>;
    }
    const { s } = line;
    const ref = savedRef(s);
    const info = names.get(`${ref.kind}:${ref.id}`);
    return (
      <Piece first={line.first} last={line.last}>
        {/* A row is reused for other items: the key shuts a swipe that was left open. No full swipe: the list's name would be lost by accident. */}
        <SwipeRow key={s.id} fullSwipe={false} actions={[{ key: "remove", label: "Remove", icon: "x", tone: "danger", onPress: () => unsave(s.id, ref) }]}>
          <View style={{ paddingHorizontal: space[4] }}>
            <Row label={info?.name ?? SAVED_FALLBACK[ref.kind]} detail={[humanise(info?.meta), s.folder && !asLists ? s.folder : null].filter(Boolean).join(" · ") || null}
              last testID={`save-${s.id}`}
              onPress={() => router.push((ref.kind === "place" ? nav.place(ref.id) : ref.kind === "event" ? nav.event(ref.id) : nav.thing(ref.id)) as never)}
              right={
                <View style={{ flexDirection: "row", gap: space[2] }}>
                  <IconButton icon="list-bullets" size={36} label="Move to a list" onPress={() => { setMoving(s); setFolder(s.folder ?? ""); }} />
                  <IconButton icon="bookmark-simple" iconWeight="fill" size={36} label="Remove from saved" haptic="warning" onPress={() => unsave(s.id, ref)} />
                </View>
              } />
          </View>
        </SwipeRow>
      </Piece>
    );
  };

  return (
    <Screen testID={asLists ? "me-lists" : "me-spots"} bottom={error ? <Notice tone="error">{error}</Notice> : undefined} list={(scroller) => (
      <List {...scroller} testID="saves-list" data={lines} keyOf={(l) => l.id} renderItem={row} getItemType={(l) => ("title" in l ? "title" : "row")} />
    )}>
      <MineHeader list={asLists ? "lists" : "spots"} />
      {saves.error && saves.data ? <Notice tone="dusk">{STALE}</Notice> : null}
      {saves.loading ? <Loading /> : saves.error && !saves.data ? <LoadError message={saves.error} onRetry={() => void saves.reload()} /> :
        saves.data && !all.length ? (
          <EmptyState kind="no-results" title="Nothing saved yet." body="Tap Save on any place, event or thing to do to keep it here." action="Explore" onAction={() => router.push("/explore")} />
        ) : asLists && all.length && !folders.length ? <Notice tone="plain" icon="list-bullets">Make a list: tap a saved spot and give its list a name, like “Date night” or “Sunday brunch”.</Notice> : null}
      <Sheet open={!!moving} title="Move to a list" onClose={() => setMoving(null)}>
        <View style={{ gap: space[3] }}>
          {error ? <Notice tone="error">{error}</Notice> : null}
          {folders.length ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}>
              {folders.map((f) => <Chip key={f} size="sm" selected={folder === f} onPress={() => setFolder(f)}>{f}</Chip>)}
            </View>
          ) : null}
          <TextField label="List name" value={folder} onChangeText={setFolder} maxLength={40} placeholder="Date night" testID="list-name" />
          <Button full disabled={!folder.trim()} onPress={() => void move()} testID="list-save">Save to list</Button>
        </View>
      </Sheet>
    </Screen>
  );
}
