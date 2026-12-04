/**
 * Someone else's profile (docs/product/11 F-9: header, Follow, their Takes, About), the lists of
 * people you follow and who follow you, and your Crews (screen 42). Report and block live on a
 * person's profile (docs/product/12 L4).
 */
import { Avatar, Button, Card, EmptyState, IconButton, Notice, Sheet, Text } from "@tonightly/ui-native";
import { Redirect, useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { sayError as messageFor } from "@/src/features/me/data/say";
import { Screen } from "@/src/shell/Screen";
import { useAnalytics, useApi, useSession } from "@/src/shell/Shell";
import { ReportSheet } from "../takes/Report";
import { TakeBlock } from "../takes/TakeBlock";
import { useB17 } from "./data/client";
import { useLoad } from "./data/load";
import { targetOf, useTargetNames } from "./data/names";
import { useFollows } from "./data/social";
import { nav } from "./nav";
import { PERSONA_LABEL } from "./Profile";
import { LoadError, Loading, nameOf, OpensSoon, PageHeader, Row, Section } from "./ui";

export function UserProfile({ userId }: { userId: string }) {
  const router = useRouter();
  const api = useApi();
  const b17 = useB17();
  const analytics = useAnalytics();
  const session = useSession();
  const me = session.status === "signedIn" ? session.user : null;
  const follows = useFollows();
  const user = useLoad(() => api.call("getUser", { params: { userId } }), `user:${userId}`, !!me);
  const takes = useLoad(() => b17.call("listUserTakes", { params: { userId }, query: { limit: 20 } }), `user-takes:${userId}`);
  const names = useTargetNames((takes.data?.takes ?? []).map(targetOf));
  const [menu, setMenu] = useState(false);
  const [report, setReport] = useState(false);
  const [blockAsk, setBlockAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ tone: "error" | "success" | "plain"; text: string } | null>(null);
  const [blocked, setBlocked] = useState(false);

  if (me && me.id === userId) return <Redirect href="/me" />;
  const following = follows.following.has(userId);
  const followsYou = follows.followers.has(userId);

  const toggleFollow = async () => {
    if (!me) return router.push("/welcome");
    setBusy(true);
    setNote(null);
    try {
      await api.call(following ? "unfollow" : "follow", { params: { userId } });
      if (!following) analytics.track("follow", { target: "user" });
      await follows.reload();
    } catch (e) {
      setNote({ tone: "error", text: messageFor(e) });
    } finally {
      setBusy(false);
    }
  };

  const block = async () => {
    setBusy(true);
    try {
      await b17.call("blockUser", { params: { userId } });
      setBlockAsk(false);
      setBlocked(true);
      setNote({ tone: "success", text: "Blocked. You won't see each other's Takes, comments or profile, and you can't add each other to plans. They're out of plans and Crews you run. Undo it in Settings › Privacy › Blocked people." });
      await follows.reload();
    } catch (e) {
      setBlockAsk(false);
      setNote({ tone: "error", text: messageFor(e) });
    } finally {
      setBusy(false);
    }
  };

  const u = user.data;
  const name = nameOf(u ?? { firstName: null, handle: null });
  return (
    <Screen testID="user-profile">
      <PageHeader title="" right={me ? <IconButton icon="list-bullets" label="More" onPress={() => setMenu(true)} /> : undefined} />
      {!me ? <EmptyState kind="quiet-feed" title="Sign in to see people." body="Profiles are for people with a Plansy account." action="Sign in" onAction={() => router.push("/welcome")} /> :
        user.loading ? <Loading /> : user.error || !u ? <LoadError message={user.error ?? "We couldn't find this person."} onRetry={() => void user.reload()} /> : (
          <View>
            <View style={{ alignItems: "center", gap: 4 }}>
              <Avatar name={name} size={80} decorative />
              <Text variant="title-1" heading style={{ marginTop: 6 }}>{name}</Text>
              <Text variant="caption" color="muted">{[u.handle ? `@${u.handle}` : null, u.persona ? PERSONA_LABEL[u.persona] : null, followsYou ? "Follows you" : null].filter(Boolean).join(" · ")}</Text>
              {blocked ? null : <Button size="sm" variant={following ? "secondary" : "primary"} loading={busy} onPress={() => void toggleFollow()} style={{ marginTop: 10 }} testID="follow">
                {following ? "Following" : followsYou ? "Follow back" : "Follow"}
              </Button>}
            </View>
            {note ? <View style={{ marginTop: 12 }}><Notice tone={note.tone}>{note.text}</Notice></View> : null}
            {blocked ? null : <>
            {u.bio || u.favouriteCuisine ? (
              <Section title="About">
                {u.bio ? <Row label={u.bio} last={!u.favouriteCuisine} /> : null}
                {u.favouriteCuisine ? <Row label="Favourite food" detail={u.favouriteCuisine} last /> : null}
              </Section>
            ) : null}
            <Text variant="title-3" heading style={{ marginTop: 20, marginBottom: 10 }}>Takes</Text>
            {takes.loading ? <Loading /> : takes.notServed ? <OpensSoon plural what="Takes" /> : takes.error ? <LoadError message={takes.error} onRetry={() => void takes.reload()} /> :
              (takes.data?.takes ?? []).length === 0 ? <Text variant="body" color="text-2">{`No Takes you can see. ${name} may share them with friends only.`}</Text> : (
                <View style={{ gap: 14 }}>
                  {takes.data!.takes.map((t) => {
                    const r = targetOf(t);
                    return <TakeBlock key={t.id} take={t} where={names.get(`${r.kind}:${r.id}`)?.name} showReactions={false} onOpen={() => router.push(nav.take(t.id) as never)} />;
                  })}
                </View>
              )}
            </>}
          </View>
        )}
      <Sheet open={menu} title={name} onClose={() => setMenu(false)}>
        <Row icon="warning-circle" label="Report" onPress={() => { setMenu(false); setReport(true); }} testID="user-report" />
        <Row icon="x" label="Block" danger last onPress={() => { setMenu(false); setBlockAsk(true); }} testID="user-block" />
      </Sheet>
      <Sheet open={blockAsk} title={`Block ${name}?`} onClose={() => setBlockAsk(false)}>
        <View style={{ gap: 12 }}>
          <Text variant="body" color="text-2">You won't see each other's Takes, comments or profile, and you can't add each other to plans. We take them out of plans and Crews you run, and you won't see each other's messages in plans you share. We don't send them a message, but they may notice.</Text>
          <Button variant="danger" full loading={busy} onPress={() => void block()} testID="block-confirm">Block</Button>
          <Button variant="ghost" full onPress={() => setBlockAsk(false)}>Cancel</Button>
        </View>
      </Sheet>
      {report ? <ReportSheet open targetType="user" targetId={userId} onClose={() => setReport(false)} /> : null}
    </Screen>
  );
}

/** People you follow, or who follow you, with Follow back. */
export function PeopleList({ list }: { list: "followers" | "following" }) {
  const router = useRouter();
  const api = useApi();
  const analytics = useAnalytics();
  const follows = useFollows();
  const [error, setError] = useState<string | null>(null);
  const data = list === "followers" ? follows.lists.followers : follows.lists.following;
  const people = data.data?.users ?? [];
  const follow = async (id: string) => {
    try {
      await api.call("follow", { params: { userId: id } });
      analytics.track("follow", { target: "user" });
      await follows.reload();
    } catch (e) {
      setError(messageFor(e));
    }
  };
  return (
    <Screen testID={`people-${list}`}>
      <PageHeader title={list === "followers" ? "Followers" : "Following"} />
      {data.loading ? <Loading /> : data.error ? <LoadError message={data.error} onRetry={() => void follows.reload()} /> : people.length === 0 ? (
        <EmptyState kind="quiet-feed" title={list === "followers" ? "No followers yet." : "You don't follow anyone yet."} body="Plan a night with friends: the people in your plans are the easiest to follow." action="Start a plan" onAction={() => router.push("/plans")} />
      ) : (
        <Card flat style={{ paddingHorizontal: 14 }}>
          {people.map((p, i) => (
            <Row key={p.id} label={nameOf(p)} detail={p.handle ? `@${p.handle}` : null} last={i === people.length - 1} testID={`person-${p.id}`}
              onPress={() => router.push(nav.user(p.id) as never)}
              right={list === "followers" && !follows.following.has(p.id) ? <Button size="xs" onPress={() => void follow(p.id)}>Follow back</Button> : undefined} />
          ))}
        </Card>
      )}
      {error ? <View style={{ marginTop: 12 }}><Notice tone="error">{error}</Notice></View> : null}
    </Screen>
  );
}

/** Your Crews: tap one for its members and a quick "Start a plan" (B14's screen). */
export function CrewsList() {
  const router = useRouter();
  const api = useApi();
  const session = useSession();
  const myId = session.status === "signedIn" ? session.user.id : null;
  const crews = useLoad(() => api.call("listCrews"), "crews");
  const [open, setOpen] = useState<string | null>(null);
  const crew = useLoad(() => api.call("getCrew", { params: { crewId: open! } }), `crew:${open}`, !!open);
  const list = crews.data?.crews ?? [];
  return (
    <Screen testID="crews">
      <PageHeader title="Crews" sub="The groups you go out with" />
      {crews.loading ? <Loading /> : crews.error ? <LoadError message={crews.error} onRetry={() => void crews.reload()} /> : list.length === 0 ? (
        <EmptyState kind="no-plans" title="No crews yet." body="A crew forms when you plan with the same friends. Start a plan and invite them." onAction={() => router.push("/plans")} />
      ) : (
        <Card flat style={{ paddingHorizontal: 14 }}>
          {list.map((cr, i) => (
            <Row key={cr.id} icon="users-three" label={cr.name} detail={`${cr.memberCount} ${cr.memberCount === 1 ? "person" : "people"}${cr.myRole === "owner" ? " · you started it" : ""}`}
              last={i === list.length - 1} onPress={() => setOpen(cr.id)} testID={`crew-${cr.id}`} />
          ))}
        </Card>
      )}
      <Sheet open={!!open} title={crew.data?.crew.name ?? "Crew"} onClose={() => setOpen(null)}>
        {crew.loading ? <Loading /> : crew.error ? <Notice tone="error">{crew.error}</Notice> : crew.data ? (
          <View style={{ gap: 12 }}>
            <View>
              {crew.data.crew.members.map((m, i) => (
                <Row key={m.userId} label={m.userId === myId ? "You" : m.firstName ?? "Someone"} detail={m.role === "owner" ? "Started the crew" : null} last={i === crew.data!.crew.members.length - 1}
                  onPress={m.userId === myId ? undefined : () => { setOpen(null); router.push(nav.user(m.userId) as never); }} />
              ))}
            </View>
            <Button full icon="users-three" onPress={() => { setOpen(null); router.push(nav.crewPlan(crew.data!.crew.id) as never); }}>Start a plan with this crew</Button>
          </View>
        ) : null}
      </Sheet>
    </Screen>
  );
}
