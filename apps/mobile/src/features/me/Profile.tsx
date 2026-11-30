/**
 * The Me tab (prototype "Profile with Stamps"; docs/product/11 F-9 and screens 40 to 42): who you
 * are, your numbers, Seen and Crews, then tabs for your Takes, Spots (saves), Lists (saves in
 * folders) and About. Settings and privacy sit behind the top-right button.
 */
import { Avatar, Button, Card, Chip, EmptyState, IconButton, Illustration, Notice, SegmentedControl, Sheet, Stars, Text, TextField, useTheme } from "@tonightly/ui-native";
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
import { nav } from "./nav";
import { ago, LoadError, Loading, OpensSoon, Row, Section, variantFor } from "./ui";

export const PERSONA_LABEL: Record<string, string> = {
  student: "Student", young_professional: "Professional", founder_exec: "Founder", family: "Family", visitor: "Visiting Nairobi",
};

type Tab = "takes" | "spots" | "lists" | "about";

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
  const c = useTheme().colors;
  const me = session.status === "signedIn" ? session.user : null;
  const member = me?.kind === "member";
  const [tab, setTab] = useState<Tab>("takes");

  const profile = useLoad(() => api.call("getMyProfile"), "my-profile", !!me);
  const follows = useFollows();
  const plans = useLoad(() => api.call("listPlans"), "my-plans", !!me);

  if (!me) {
    return (
      <Screen testID="me">
        <Text variant="title-1" heading style={{ marginTop: 10 }}>Me</Text>
        <EmptyState kind="quiet-feed" title="Your nights, in one place." body="Sign in to keep your Takes, saved spots, crews and settings." action="Sign in" onAction={() => router.push("/welcome")} />
        <Button variant="ghost" onPress={() => router.push(nav.settings())} style={{ alignSelf: "center" }}>Settings</Button>
      </Screen>
    );
  }

  const name = me.firstName ?? (me.handle ? `@${me.handle}` : "You");
  const persona = profile.data?.persona ? PERSONA_LABEL[profile.data.persona] : null;
  const joined = new Date(me.createdAt).toLocaleDateString("en-KE", { month: "short", year: "numeric", timeZone: "Africa/Nairobi" });
  const plansCount = plans.data?.plans.length;

  return (
    <Screen testID="me">
      <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8, marginTop: 4 }}>
        <IconButton icon="sliders-horizontal" label="Settings and privacy" onPress={() => router.push(nav.settings())} />
      </View>
      <View style={{ alignItems: "center", marginTop: -6 }}>
        <View style={{ padding: 4, borderRadius: 60, backgroundColor: c["glow-soft"] }}>
          <Avatar name={name} size={88} decorative />
        </View>
        <Text variant="title-1" heading style={{ marginTop: 10 }} testID="me-name">{name}</Text>
        {!me.firstName ? <Button variant="ghost" size="xs" icon="pencil-simple-line" onPress={() => router.push(nav.settings("account") as never)}>Add your name</Button> : null}
        <Text variant="caption" color="muted">{[me.handle ? `@${me.handle}` : null, persona, `Joined ${joined}`].filter(Boolean).join(" · ")}</Text>
        <View style={{ flexDirection: "row", gap: 28, marginTop: 14 }}>
          <Stat n={follows.lists.followers.data ? String(follows.followers.size) : "–"} label="Followers" onPress={member ? () => router.push(nav.people("followers") as never) : undefined} />
          <Stat n={follows.lists.following.data ? String(follows.following.size) : "–"} label="Following" onPress={member ? () => router.push(nav.people("following") as never) : undefined} />
          <Stat n={plansCount === undefined ? "–" : String(plansCount)} label="Plans" onPress={() => router.push("/plans")} />
        </View>
      </View>

      <View style={{ flexDirection: "row", gap: 10, marginTop: 18 }}>
        <View style={{ flex: 1 }}>
          <Button variant="secondary" size="sm" full icon="eyes" onPress={() => router.push(nav.seen())} testID="open-seen">Seen</Button>
        </View>
        <View style={{ flex: 1 }}>
          <Button variant="secondary" size="sm" full icon="users-three" onPress={() => router.push(nav.crews() as never)} testID="open-crews">Crews</Button>
        </View>
      </View>

      <View style={{ marginTop: 20 }}>
        <SegmentedControl label="Your profile" value={tab} onChange={(v) => setTab(v as Tab)}
          options={[{ value: "takes", label: "Takes" }, { value: "spots", label: "Spots" }, { value: "lists", label: "Lists" }, { value: "about", label: "About" }]} />
      </View>
      <View style={{ marginTop: 12 }}>
        {tab === "takes" ? <MyTakes /> : null}
        {tab === "spots" ? <Spots /> : null}
        {tab === "lists" ? <Spots asLists /> : null}
        {tab === "about" ? (
          profile.loading ? <Loading /> : profile.error ? <LoadError message={profile.error} onRetry={() => void profile.reload()} /> : (
            <View>
              <Section>
                <Row label="About me" detail={profile.data?.bio ?? "Nothing yet"} />
                <Row label="Favourite food" detail={profile.data?.favouriteCuisine ?? "Not set"} />
                <Row label="I'm mostly" detail={persona ?? "Not set"} last />
              </Section>
              <Button variant="ghost" size="sm" icon="pencil-simple-line" style={{ marginTop: 10, alignSelf: "flex-start" }} onPress={() => router.push(nav.settings("account") as never)}>Edit profile</Button>
              <Text variant="caption" color="muted" style={{ marginTop: 6 }}>Stamps and your year in nights out come later.</Text>
            </View>
          )
        ) : null}
      </View>
    </Screen>
  );
}

function Stat({ n, label, onPress }: { n: string; label: string; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} role={onPress ? "link" : undefined} aria-label={`${n} ${label}`} style={{ alignItems: "center", minWidth: 64, minHeight: 44 }}>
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
    <Card flat style={{ paddingHorizontal: 14 }}>
      {takes.map((t, i) => {
        const info = names.get(`${targetOf(t).kind}:${targetOf(t).id}`);
        return (
          <Pressable key={t.id} role="link" onPress={() => router.push(nav.take(t.id) as never)} aria-label={`${info?.name ?? "Your Take"}, ${t.overall} stars`} testID={`my-take-${t.id}`}
            style={{ flexDirection: "row", gap: 12, alignItems: "center", paddingVertical: 12, borderBottomWidth: i === takes.length - 1 ? 0 : 1, borderBottomColor: "transparent" }}>
            <Illustration kind={info?.art ?? "dinner"} variant={variantFor(t.id)} style={{ width: 48, height: 48, borderRadius: 12 }} />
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
    <View style={{ gap: 4 }}>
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
                  <View style={{ flexDirection: "row", gap: 6 }}>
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
        <View style={{ gap: 12 }}>
          {folders.length ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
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
