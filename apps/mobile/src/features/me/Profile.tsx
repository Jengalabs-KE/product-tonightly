/**
 * The Me tab (prototype v2 "me"; docs/product/11 F-9 and screens 40 to 42): a large title, a profile
 * card (who you are, your numbers), then grouped rows: Seen, Your Takes, Saved places, Lists, Crews
 * and About me. Takes, Saved places and Lists open inside Me. Settings and privacy sit behind the
 * top-right button. Stamps, badges and an area line wait for data the app does not hold yet.
 */
import { Avatar, Button, Card, Chip, EmptyState, Icon, IconButton, Notice, Sheet, space, Stars, TAP, Text, TextField, Thumb, useTheme } from "./kit";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, Share, View } from "react-native";
import { IconTile, ListGroup, ListRow } from "@/src/ui";
import { THEME_LABEL } from "../settings/AppearancePage";
import { useThemeChoice } from "../settings/appearance";
import { setLowData, useLowData } from "../settings/lowData";
import { sayError as messageFor } from "@/src/features/me/data/say";
import { Screen } from "@/src/shell/Screen";
import { useAnalytics, useApi, useSession } from "@/src/shell/Shell";
import { useB17 } from "./data/client";
import { useLoad } from "./data/load";
import { saveStore } from "../explore/hub/saves";
import { targetOf, useTargetNames, type TargetRef } from "./data/names";
import { NoAccountMe } from "@/src/features/onboarding/NoAccountMe";
import { nav } from "./nav";
import { plusNav } from "../plus";
import { ago, LoadError, Loading, OpensSoon, Row, Section } from "./ui";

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
  const [view, setView] = useState<"takes" | "spots" | "lists" | null>(null);

  // Real counts only: one that fails shows "–", never a made-up number (pb6). Each is read again every
  // time Me is shown, so a save, a Take or a Group made or removed elsewhere is counted.
  const saves = useLoad(() => api.call("listSaves", { query: { things: "1" } }), "saves", !!me, { onFocus: true });
  const crews = useLoad(() => api.call("listCrews"), "crews", !!me, { onFocus: true });
  const myTakes = useLoad(() => b17.call("listMyTakes", { query: { limit: 30 } }), "my-takes", !!me, { onFocus: true });
  const saveCount = countOf(saves, (d) => [d.saves.length, false]);
  const crewCount = countOf(crews, (d) => [d.crews.length, false]);
  const takeCount = countOf(myTakes, (d) => [d.takes.length, d.nextBefore !== null]);
  /** Takes, Saved places and Lists sit inside Me, so coming back from one does not show the screen again. */
  const back = () => {
    setView(null);
    void saves.reload();
    void crews.reload();
    void myTakes.reload();
  };

  // No-account mode (pb2, prototype v3 `no-account-me`): what is kept on this phone, and the way in.
  if (!me) return <NoAccountMe />;

  const name = me.firstName ?? (me.handle ? `@${me.handle}` : "You");
  const joined = new Date(me.createdAt).toLocaleDateString("en-KE", { month: "short", year: "numeric", timeZone: "Africa/Nairobi" });

  // Takes, Spots and Lists open inside Me (no new route): a back button returns to the grouped list.
  if (view) {
    return (
      <Screen testID={`me-${view}`}>
        <View style={{ marginTop: space[1], marginBottom: space[3] }}>
          <View style={{ flexDirection: "row", alignItems: "center", minHeight: TAP }}>
            <IconButton icon="caret-left" label="Back to Me" onPress={back} />
          </View>
          <Text variant="title-1" heading style={{ marginTop: space[1] }}>{VIEW_TITLE[view]}</Text>
        </View>
        {view === "takes" ? <MyTakes /> : null}
        {view === "spots" ? <Spots /> : null}
        {view === "lists" ? <Spots asLists /> : null}
      </Screen>
    );
  }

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
          <Pressable testID="me-card" role="button" aria-label={[name, takesLine, "Your Takes"].filter(Boolean).join(", ")} onPress={() => setView("takes")}
            style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: space[3], padding: space[4], minHeight: TAP }, pressed ? { opacity: 0.7 } : null]}>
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
          <ListRow testID="open-spots" title="Want to go" value={saveCount.value} lead={<IconTile icon="bookmark-simple" />} accessory="chevron" onPress={() => setView("spots")} />
          <ListRow testID="open-lists" title="Lists" lead={<IconTile icon="flag-banner" color="accent" />} accessory="chevron" onPress={() => setView("lists")} />
          <ListRow testID="open-takes" title="Your Takes" value={takeCount.value} lead={<IconTile icon="pencil-simple-line" color="warning" />} accessory="chevron" onPress={() => setView("takes")} />
          <ListRow testID="open-crews" title="Groups" value={crewCount.value} lead={<IconTile icon="users-three" color="switch-on" />} accessory="chevron" onPress={go(nav.crews())} />
          <ListRow testID="open-takes-feed" title="Takes" subtitle="From friends, near you and your own" lead={<IconTile icon="chat-circle-text" color="accent" />} accessory="chevron" onPress={go(nav.takesFeed())} />
          <ListRow testID="open-seen" title="Seen" subtitle="Your friends' Takes" lead={<IconTile icon="eyes" color="text-muted" />} accessory="chevron" onPress={go(nav.seen())} />
        </ListGroup>

        <ListGroup header="Settings" lead>
          <ListRow testID="me-appearance" title="Appearance" value={THEME_LABEL[theme]} lead={<IconTile icon="moon-stars" color="text-muted" />} accessory="chevron" onPress={go(nav.settings("appearance"))} />
          <ListRow testID="me-low-data" title="Low data" subtitle="No photos until you tap; art stays" lead={<IconTile icon="wifi-slash" color="switch-on" />} toggle={{ checked: lowData, onChange: (v) => void setLowData(v) }} />
          <ListRow testID="me-food" title="Taste and food needs" lead={<IconTile icon="fork-knife" color="warning" />} accessory="chevron" onPress={go(nav.settings("food"))} />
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

const VIEW_TITLE: Record<"takes" | "spots" | "lists", string> = { takes: "Your Takes", spots: "Saved places", lists: "Lists" };


/** Your Takes, newest first, hidden and removed ones included (only you see those). */
function MyTakes() {
  const router = useRouter();
  const b17 = useB17();
  const list = useLoad(() => b17.call("listMyTakes", { query: { limit: 30 } }), "my-takes", true, { onFocus: true });
  const takes = list.data?.takes ?? [];
  const names = useTargetNames(takes.map(targetOf));
  if (list.loading) return <Loading />;
  if (list.notServed) return <OpensSoon plural what="Takes" />;
  if (list.error) return <LoadError message={list.error} onRetry={() => void list.reload()} />;
  if (!takes.length) {
    return <EmptyState kind="quiet-feed" title="No Takes yet." body="After a night out, tell your friends how it was. It takes 20 seconds." action="Find a place" onAction={() => router.push("/explore")} />;
  }
  return (
    <Card flat style={{ paddingHorizontal: space[4] }}>
      {takes.map((t) => {
        const info = names.get(`${targetOf(t).kind}:${targetOf(t).id}`);
        return (
          <Pressable key={t.id} role="link" onPress={() => router.push(nav.take(t.id) as never)} aria-label={`${info?.name ?? "Your Take"}, ${t.overall} stars`} testID={`my-take-${t.id}`}
            style={{ flexDirection: "row", gap: space[3], alignItems: "center", paddingVertical: space[3], borderBottomWidth: 0 }}>
            <Thumb />
            <View style={{ flex: 1 }}>
              <Text variant="label" truncate>{info?.name ?? (t.target.kind === "place" ? "A place" : "An event")}</Text>
              <Text variant="caption" color="muted">{[ago(t.createdAt), t.status !== "live" ? (t.status === "removed" ? "Removed" : "Hidden while we check it") : null].filter(Boolean).join(" · ")}</Text>
            </View>
            <Stars value={t.overall} />
          </Pressable>
        );
      })}
    </Card>
  );
}

const SAVED_FALLBACK: Record<TargetRef["kind"], string> = { place: "A place", event: "An event", activity: "A thing to do" };
/** What a saved row points at. */
const savedRef = (s: { placeId: string | null; eventId: string | null; activityId?: string | null }): TargetRef =>
  s.placeId ? { kind: "place", id: s.placeId } : s.eventId ? { kind: "event", id: s.eventId } : { kind: "activity", id: s.activityId! };

/** Saved places, events and things to do; as Lists, grouped by folder, with "Move to a list". */
function Spots({ asLists }: { asLists?: boolean }) {
  const router = useRouter();
  const api = useApi();
  const analytics = useAnalytics();
  const saves = useLoad(() => api.call("listSaves", { query: { things: "1" } }), "saves", true, { onFocus: true });
  const all = saves.data?.saves ?? [];
  const refs: TargetRef[] = all.map(savedRef);
  const names = useTargetNames(refs);
  const [moving, setMoving] = useState<(typeof all)[number] | null>(null);
  const [folder, setFolder] = useState("");
  const [error, setError] = useState<string | null>(null);

  const unsave = async (id: string, ref: TargetRef) => {
    try {
      await api.call("deleteSave", { params: { saveId: id } });
      saveStore.forget(ref.kind === "place" ? { placeId: ref.id } : ref.kind === "event" ? { eventId: ref.id } : { activityId: ref.id });
      saves.setData((d) => (d ? { saves: d.saves.filter((s) => s.id !== id) } : d));
    } catch (e) {
      setError(messageFor(e));
    }
  };
  const move = async () => {
    const f = folder.replace(/\s+/g, " ").trim();
    if (!moving || !f) return;
    try {
      const { kind, id } = savedRef(moving);
      const { save } = await api.call("createSave", { body: { ...(kind === "place" ? { placeId: id } : kind === "event" ? { eventId: id } : { activityId: id }), folder: f } });
      saves.setData((d) => (d ? { saves: d.saves.map((s) => (s.id === save.id ? save : s)) } : d));
      if (!all.some((s) => s.folder === f)) analytics.track("list_created", { is_public: false });
      setMoving(null);
      setFolder("");
    } catch (e) {
      setError(messageFor(e));
    }
  };

  if (saves.loading) return <Loading />;
  if (saves.error) return <LoadError message={saves.error} onRetry={() => void saves.reload()} />;
  if (!all.length) {
    return <EmptyState kind="no-results" title="Nothing saved yet." body="Tap Save on any place, event or thing to do to keep it here." action="Explore" onAction={() => router.push("/explore")} />;
  }
  const groups = new Map<string, typeof all>();
  for (const s of all) {
    const k = asLists ? s.folder ?? "" : "";
    groups.set(k, [...(groups.get(k) ?? []), s]);
  }
  const ordered = [...groups.entries()].sort(([a], [b]) => (a === "" ? 1 : b === "" ? -1 : a.localeCompare(b)));
  const folders = [...new Set(all.map((s) => s.folder).filter((f): f is string => !!f))];
  return (
    <View style={{ gap: space[1] }}>
      {asLists && !folders.length ? <Notice tone="plain" icon="list-bullets">Make a list: tap a saved spot and give its list a name, like “Date night” or “Sunday brunch”.</Notice> : null}
      {ordered.map(([f, rows]) => (
        <Section key={f || "none"} title={asLists ? (f || "Not in a list") : undefined}>
          {rows.map((s, i) => {
            const ref = refs[all.indexOf(s)]!;
            const info = names.get(`${ref.kind}:${ref.id}`);
            return (
              <Row key={s.id} label={info?.name ?? SAVED_FALLBACK[ref.kind]} detail={[humanise(info?.meta), s.folder && !asLists ? s.folder : null].filter(Boolean).join(" · ") || null}
                last={i === rows.length - 1} testID={`save-${s.id}`}
                onPress={() => router.push((ref.kind === "place" ? nav.place(ref.id) : ref.kind === "event" ? nav.event(ref.id) : nav.thing(ref.id)) as never)}
                right={
                  <View style={{ flexDirection: "row", gap: space[2] }}>
                    <IconButton icon="list-bullets" size={36} label="Move to a list" onPress={() => { setMoving(s); setFolder(s.folder ?? ""); }} />
                    <IconButton icon="bookmark-simple" iconWeight="fill" size={36} label="Remove from saved" onPress={() => void unsave(s.id, ref)} />
                  </View>
                } />
            );
          })}
        </Section>
      ))}
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Sheet open={!!moving} title="Move to a list" onClose={() => setMoving(null)}>
        <View style={{ gap: space[3] }}>
          {folders.length ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}>
              {folders.map((f) => <Chip key={f} size="sm" selected={folder === f} onPress={() => setFolder(f)}>{f}</Chip>)}
            </View>
          ) : null}
          <TextField label="List name" value={folder} onChangeText={setFolder} maxLength={40} placeholder="Date night" testID="list-name" />
          <Button full disabled={!folder.trim()} onPress={() => void move()} testID="list-save">Save to list</Button>
        </View>
      </Sheet>
    </View>
  );
}
