/**
 * The Me tab (prototype v2 "me"; docs/product/11 F-9 and screens 40 to 42): a large title, a profile
 * card (who you are, your numbers), then grouped rows: Seen, Your Takes, Saved places, Lists, Crews
 * and About me. Takes, Saved places and Lists open inside Me. Settings and privacy sit behind the
 * top-right button. Stamps, badges and an area line wait for data the app does not hold yet.
 */
import { Avatar, Button, Card, Chip, EmptyState, IconButton, Notice, Sheet, space, Stars, TAP, Text, TextField, Thumb } from "./kit";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { sayError as messageFor } from "@/src/features/me/data/say";
import { Screen } from "@/src/shell/Screen";
import { useAnalytics, useApi, useSession } from "@/src/shell/Shell";
import { useB17 } from "./data/client";
import { useLoad } from "./data/load";
import { targetOf, useTargetNames, type TargetRef } from "./data/names";
import { useFollows } from "./data/social";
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
  const [view, setView] = useState<"takes" | "spots" | "lists" | null>(null);

  const profile = useLoad(() => api.call("getMyProfile"), "my-profile", !!me);
  const follows = useFollows();
  const plans = useLoad(() => api.call("listPlans"), "my-plans", !!me);

  // No-account mode (pb2, prototype v3 `no-account-me`): what is kept on this phone, and the way in.
  if (!me) return <NoAccountMe />;

  const name = me.firstName ?? (me.handle ? `@${me.handle}` : "You");
  const persona = profile.data?.persona ? PERSONA_LABEL[profile.data.persona] : null;
  const joined = new Date(me.createdAt).toLocaleDateString("en-KE", { month: "short", year: "numeric", timeZone: "Africa/Nairobi" });
  const plansCount = plans.data?.plans.length;

  // Takes, Spots and Lists open inside Me (no new route): a back button returns to the grouped list.
  if (view) {
    return (
      <Screen testID={`me-${view}`}>
        <View style={{ marginTop: space[1], marginBottom: space[3] }}>
          <View style={{ flexDirection: "row", alignItems: "center", minHeight: TAP }}>
            <IconButton icon="caret-left" label="Back to Me" onPress={() => setView(null)} />
          </View>
          <Text variant="title-1" heading style={{ marginTop: space[1] }}>{VIEW_TITLE[view]}</Text>
        </View>
        {view === "takes" ? <MyTakes /> : null}
        {view === "spots" ? <Spots /> : null}
        {view === "lists" ? <Spots asLists /> : null}
      </Screen>
    );
  }

  return (
    <Screen testID="me">
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: space[1] }}>
        <Text variant="large-title" heading>Me</Text>
        <IconButton icon="sliders-horizontal" label="Settings and privacy" onPress={() => router.push(nav.settings())} />
      </View>

      <Card flat testID="me-card" style={{ marginTop: space[3], padding: space[4], gap: space[4] }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space[4] }}>
          <Avatar name={name} size={space[16]} decorative />
          <View style={{ flex: 1 }}>
            <Text variant="title-3" heading testID="me-name">{name}</Text>
            <Text variant="footnote" color="muted">{[me.handle ? `@${me.handle}` : null, persona, `Joined ${joined}`].filter(Boolean).join(" · ")}</Text>
            {!me.firstName ? <Button variant="ghost" size="xs" icon="pencil-simple-line" onPress={() => router.push(nav.settings("account") as never)}>Add your name</Button> : null}
          </View>
        </View>
        <View style={{ flexDirection: "row", justifyContent: "space-around" }}>
          <Stat n={follows.lists.followers.data ? String(follows.followers.size) : "–"} label="Followers" onPress={member ? () => router.push(nav.people("followers") as never) : undefined} />
          <Stat n={follows.lists.following.data ? String(follows.following.size) : "–"} label="Following" onPress={member ? () => router.push(nav.people("following") as never) : undefined} />
          <Stat n={plansCount === undefined ? "–" : String(plansCount)} label="Plans" onPress={() => router.push("/plans")} />
        </View>
      </Card>

      <Section>
        <Row icon="eyes" label="Seen" detail="Friends' visits and Takes" onPress={() => router.push(nav.seen())} testID="open-seen" />
        <Row icon="pencil-simple-line" label="Your Takes" onPress={() => setView("takes")} testID="open-takes" last />
      </Section>

      <Section title="Saved and crews">
        <Row icon="bookmark-simple" label="Saved places" onPress={() => setView("spots")} testID="open-spots" />
        <Row icon="list-bullets" label="Lists" onPress={() => setView("lists")} testID="open-lists" />
        <Row icon="users-three" label="Crews" onPress={() => router.push(nav.crews() as never)} testID="open-crews" last />
      </Section>

      {/* pb2b: the plan row. Plus is offered here, at a limit and on the comparison only. */}
      <Section>
        <Row icon="crown-simple" label="Plansy plan" detail="Free" onPress={() => router.push(plusNav.plan() as never)} testID="open-plansy-plan" last />
      </Section>

      <Section title="About me">
        {profile.loading ? <Loading /> : profile.error ? <LoadError message={profile.error} onRetry={() => void profile.reload()} /> : (
          <>
            <Row label="About me" detail={profile.data?.bio ?? "Nothing yet"} />
            <Row label="Favourite food" detail={profile.data?.favouriteCuisine ?? "Not set"} />
            <Row label="I'm mostly" detail={persona ?? "Not set"} />
            <Row icon="pencil-simple-line" label="Edit profile" onPress={() => router.push(nav.settings("account") as never)} testID="edit-profile" last />
          </>
        )}
      </Section>
    </Screen>
  );
}

const VIEW_TITLE: Record<"takes" | "spots" | "lists", string> = { takes: "Your Takes", spots: "Saved places", lists: "Lists" };

function Stat({ n, label, onPress }: { n: string; label: string; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} role={onPress ? "link" : undefined} aria-label={`${n} ${label}`} style={{ alignItems: "center", minWidth: space[16], minHeight: TAP }}>
      <Text variant="title-2" heading>{n}</Text>
      <Text variant="caption" color="muted">{label}</Text>
    </Pressable>
  );
}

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

/** Saved places and events; as Lists, grouped by folder, with "Move to a list". */
function Spots({ asLists }: { asLists?: boolean }) {
  const router = useRouter();
  const api = useApi();
  const analytics = useAnalytics();
  const saves = useLoad(() => api.call("listSaves"), "saves", true, { onFocus: true });
  const all = saves.data?.saves ?? [];
  const refs: TargetRef[] = all.map((s) => (s.placeId ? { kind: "place", id: s.placeId } : { kind: "event", id: s.eventId! }));
  const names = useTargetNames(refs);
  const [moving, setMoving] = useState<(typeof all)[number] | null>(null);
  const [folder, setFolder] = useState("");
  const [error, setError] = useState<string | null>(null);

  const unsave = async (id: string) => {
    try {
      await api.call("deleteSave", { params: { saveId: id } });
      saves.setData((d) => (d ? { saves: d.saves.filter((s) => s.id !== id) } : d));
    } catch (e) {
      setError(messageFor(e));
    }
  };
  const move = async () => {
    const f = folder.replace(/\s+/g, " ").trim();
    if (!moving || !f) return;
    try {
      const { save } = await api.call("createSave", { body: { ...(moving.placeId ? { placeId: moving.placeId } : { eventId: moving.eventId! }), folder: f } });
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
    return <EmptyState kind="no-results" title="Nothing saved yet." body="Tap Save on any place or event to keep it here." action="Explore" onAction={() => router.push("/explore")} />;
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
              <Row key={s.id} label={info?.name ?? (ref.kind === "place" ? "A place" : "An event")} detail={[humanise(info?.meta), s.folder && !asLists ? s.folder : null].filter(Boolean).join(" · ") || null}
                last={i === rows.length - 1} testID={`save-${s.id}`}
                onPress={() => router.push((ref.kind === "place" ? nav.place(ref.id) : nav.event(ref.id)) as never)}
                right={
                  <View style={{ flexDirection: "row", gap: space[2] }}>
                    <IconButton icon="list-bullets" size={36} label="Move to a list" onPress={() => { setMoving(s); setFolder(s.folder ?? ""); }} />
                    <IconButton icon="bookmark-simple" iconWeight="fill" size={36} label="Remove from saved" onPress={() => void unsave(s.id)} />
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
