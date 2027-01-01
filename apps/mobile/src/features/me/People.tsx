/**
 * Someone else's profile (docs/product/11 F-9: header, Follow, their Takes, About), the lists of
 * people you follow and who follow you, and your Crews (screen 42). Report and block live on a
 * person's profile (docs/product/12 L4). A follow shows at once and is saved behind it; a face grows from the row into
 * the profile.
 */
import { Avatar, Button, Card, EmptyState, IconButton, Notice, Sheet, space, Text } from "./kit";
import { Redirect, useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { SAVING } from "@/src/features/me/data/choices";
import { SharedPhoto } from "@/src/ui";
import { Screen } from "@/src/shell/Screen";
import { useApi, useSession } from "@/src/shell/Shell";
import { ReportSheet } from "../takes/Report";
import { TakeBlock } from "../takes/TakeBlock";
import { useB17 } from "./data/client";
import { BLOCKED_WORDS, BlockSheet } from "./BlockSheet";
import { useLoad } from "./data/load";
import { tappedPerson, tapPerson } from "./data/tapped";
import { targetOf, useTargetNames } from "./data/names";
import { useFollow, useFollows } from "./data/social";
import { nav } from "./nav";
import { PERSONA_LABEL } from "./Profile";
import { LoadError, Loading, nameOf, OpensSoon, PageHeader, Row, Section, STALE } from "./ui";

/**
 * Whether you follow someone is known once the list is in. Until then there is no button: it would offer to follow somebody
 * you follow already. An account without a list (not a member yet) keeps the button: the server answers its tap.
 */
function useKnown(follows: ReturnType<typeof useFollows>): boolean {
  const session = useSession();
  return session.status !== "signedIn" || session.user.kind !== "member" || !!follows.lists.following.data;
}

/** The list of who you follow was refused: said in place of the button, with a way to ask again. */
function FollowsUnread({ follows, words }: { follows: ReturnType<typeof useFollows>; words: string }) {
  const { error, data, reload } = follows.lists.following;
  if (!error || data) return null;
  return (
    <View style={{ gap: space[2], alignItems: "center", alignSelf: "stretch", marginTop: space[3] }} testID="follows-unread">
      <Notice tone="error">{words}</Notice>
      <Button size="sm" variant="secondary" onPress={() => void reload()} testID="follows-again">Try again</Button>
    </View>
  );
}

export function UserProfile({ userId }: { userId: string }) {
  const router = useRouter();
  const api = useApi();
  const b17 = useB17();
  const session = useSession();
  const me = session.status === "signedIn" ? session.user : null;
  const follows = useFollows();
  const known = useKnown(follows);
  const sendFollow = useFollow();
  const user = useLoad(() => api.call("getUser", { params: { userId } }), `user:${userId}`, !!me, { remember: true });
  const takes = useLoad(() => b17.call("listUserTakes", { params: { userId }, query: { limit: 20 } }), `user-takes:${userId}`, true, { remember: true });
  const names = useTargetNames((takes.data?.takes ?? []).map(targetOf));
  const [menu, setMenu] = useState(false);
  const [report, setReport] = useState(false);
  const [blockAsk, setBlockAsk] = useState(false);
  const [note, setNote] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [blocked, setBlocked] = useState(false);

  if (me && me.id === userId) return <Redirect href="/me" />;
  const following = follows.follows(userId);
  const followsYou = follows.followers.has(userId);

  const toggleFollow = () => {
    if (!me) return router.push("/welcome");
    setNote(null);
    void sendFollow({ userId, name, user: user.data ? { ...user.data, id: userId } : undefined }, !following);
  };

  const u = user.data;
  const name = nameOf(u ?? { firstName: null, handle: null });
  return (
    <Screen testID="user-profile">
      <PageHeader title="" right={me ? <IconButton icon="list-bullets" label="More" onPress={() => setMenu(true)} /> : undefined} />
      {!me ? <EmptyState kind="quiet-feed" title="Sign in to see people." body="Profiles are for people with a Plansy account." action="Sign in" onAction={() => router.push("/welcome")} /> :
        user.loading ? <PersonComing userId={userId} /> : (user.error && !u) || !u ? <LoadError message={user.error ?? "We couldn't find this person."} onRetry={() => void user.reload()} /> : (
          <View>
            <View style={{ alignItems: "center", gap: space[1] }}>
              <SharedPhoto kind="thing" id={`person-${userId}`}><Avatar name={name} size={space[16] + space[4]} decorative /></SharedPhoto>
              <Text variant="title-1" heading style={{ marginTop: space[2] }}>{name}</Text>
              <Text variant="caption" color="muted">{[u.handle ? `@${u.handle}` : null, u.persona ? PERSONA_LABEL[u.persona] : null, followsYou ? "Follows you" : null].filter(Boolean).join(" · ")}</Text>
              {blocked || !known ? null : <Button size="sm" variant={following ? "secondary" : "primary"} haptic="light" onPress={toggleFollow} style={{ marginTop: space[3] }} testID="follow">
                {following ? "Following" : followsYou ? "Follow back" : "Follow"}
              </Button>}
              {blocked ? null : <FollowsUnread follows={follows} words={`We couldn't check if you follow ${name} already.`} />}
              {!blocked && follows.saving(userId) ? <Text variant="footnote" color="muted" testID="follow-saving">{SAVING}</Text> : null}
            </View>
            {user.error && !blocked ? <View style={{ marginTop: space[3] }}><Notice tone="dusk">{STALE}</Notice></View> : null}
            {note ? <View style={{ marginTop: space[3] }}><Notice tone={note.tone}>{note.text}</Notice></View> : null}
            {blocked ? null : <>
            {u.bio || u.favouriteCuisine ? (
              <Section title="About">
                {u.bio ? <Row label={u.bio} last={!u.favouriteCuisine} /> : null}
                {u.favouriteCuisine ? <Row label="Favourite food" detail={u.favouriteCuisine} last /> : null}
              </Section>
            ) : null}
            <Text variant="title-3" heading style={{ marginTop: space[5], marginBottom: space[3] }}>Takes</Text>
            {takes.error && takes.data && !user.error ? <Notice tone="dusk">{STALE}</Notice> : null}
            {takes.loading ? <Loading /> : takes.notServed ? <OpensSoon plural what="Takes" /> : takes.error && !takes.data ? <LoadError message={takes.error} onRetry={() => void takes.reload()} /> :
              (takes.data?.takes ?? []).length === 0 ? <Text variant="body" color="text-2">{`No Takes you can see. ${name} may share them with friends only.`}</Text> : (
                <View style={{ gap: space[4] }}>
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
        <Row icon="x" label="Block" danger haptic="warning" last onPress={() => { setMenu(false); setBlockAsk(true); }} testID="user-block" />
      </Sheet>
      {blockAsk ? <BlockSheet userId={userId} name={name} onClose={() => setBlockAsk(false)} onBlocked={() => {
        setBlockAsk(false);
        setBlocked(true);
        setNote({ tone: "success", text: BLOCKED_WORDS });
        void follows.reload();
      }} /> : null}
      {report ? <ReportSheet open targetType="user" targetId={userId} onClose={() => setReport(false)} /> : null}
    </Screen>
  );
}

/** The wait for a profile: the face and name from the row that was tapped, or rows when opened by a link. */
function PersonComing({ userId }: { userId: string }) {
  const who = tappedPerson(userId);
  if (!who) return <Loading />;
  return (
    <View style={{ alignItems: "center", gap: space[1] }}>
      <SharedPhoto kind="thing" id={`person-${userId}`}><Avatar name={who.name} size={space[16] + space[4]} decorative /></SharedPhoto>
      <Text variant="title-1" heading style={{ marginTop: space[2] }}>{who.name}</Text>
      <View style={{ alignSelf: "stretch" }}><Loading rows={2} /></View>
    </View>
  );
}

/** People you follow, or who follow you, with Follow back. */
export function PeopleList({ list }: { list: "followers" | "following" }) {
  const router = useRouter();
  const follows = useFollows();
  const known = useKnown(follows);
  const sendFollow = useFollow();
  const data = list === "followers" ? follows.lists.followers : follows.lists.following;
  const people = data.data?.users ?? [];
  return (
    <Screen testID={`people-${list}`}>
      <PageHeader title={list === "followers" ? "Followers" : "Following"} />
      {data.error && data.data ? <Notice tone="dusk">{STALE}</Notice> : null}
      {data.loading ? <Loading /> : data.error && !data.data ? <LoadError message={data.error} onRetry={() => void follows.reload()} /> : people.length === 0 ? (
        <EmptyState kind="quiet-feed" title={list === "followers" ? "No followers yet." : "You don't follow anyone yet."} body="Plan a night with friends: the people in your plans are the easiest to follow." action="Start a plan" onAction={() => router.push("/plans")} />
      ) : (
        <View style={{ gap: space[3] }}>
        {list === "followers" ? <FollowsUnread follows={follows} words="We couldn't check who you follow already." /> : null}
        <Card flat style={{ paddingHorizontal: space[4] }}>
          {people.map((p, i) => (
            <Row key={p.id} label={nameOf(p)} detail={p.handle ? `@${p.handle}` : null} last={i === people.length - 1} testID={`person-${p.id}`}
              lead={<SharedPhoto kind="thing" id={`person-${p.id}`}><Avatar name={nameOf(p)} size={space[10]} decorative /></SharedPhoto>}
              onPress={() => { tapPerson({ id: p.id, name: nameOf(p) }); router.push(nav.user(p.id) as never); }}
              right={follows.saving(p.id) ? <Text variant="caption" color="muted">{SAVING}</Text> : list === "followers" && known && !follows.follows(p.id) ? <Button size="xs" variant="secondary" haptic="light" onPress={() => void sendFollow({ userId: p.id, name: nameOf(p), user: p }, true)}>Follow back</Button> : undefined} />
          ))}
        </Card>
        </View>
      )}
    </Screen>
  );
}

/** Your Crews: tap one for its members and a quick "Start a plan" (B14's screen). */
export function CrewsList() {
  const router = useRouter();
  const api = useApi();
  const session = useSession();
  const myId = session.status === "signedIn" ? session.user.id : null;
  const crews = useLoad(() => api.call("listCrews"), "crews", true, { remember: true });
  const [open, setOpen] = useState<string | null>(null);
  const crew = useLoad(() => api.call("getCrew", { params: { crewId: open! } }), `crew:${open}`, !!open);
  const list = crews.data?.crews ?? [];
  return (
    <Screen testID="crews">
      <PageHeader title="Crews" sub="The groups you go out with" />
      {crews.error && crews.data ? <Notice tone="dusk">{STALE}</Notice> : null}
      {crews.loading ? <Loading /> : crews.error && !crews.data ? <LoadError message={crews.error} onRetry={() => void crews.reload()} /> : list.length === 0 ? (
        <EmptyState kind="no-plans" title="No crews yet." body="You can start a plan without one and invite your friends." onAction={() => router.push("/plans")} />
      ) : (
        <Card flat style={{ paddingHorizontal: space[4] }}>
          {list.map((cr, i) => (
            <Row key={cr.id} icon="users-three" label={cr.name} detail={`${cr.memberCount} ${cr.memberCount === 1 ? "person" : "people"}${cr.myRole === "owner" ? " · you started it" : ""}`}
              last={i === list.length - 1} onPress={() => setOpen(cr.id)} testID={`crew-${cr.id}`} />
          ))}
        </Card>
      )}
      <Sheet open={!!open} title={crew.data?.crew.name ?? "Crew"} onClose={() => setOpen(null)}>
        {crew.loading ? <Loading /> : crew.error ? <Notice tone="error">{crew.error}</Notice> : crew.data ? (
          <View style={{ gap: space[3] }}>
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
